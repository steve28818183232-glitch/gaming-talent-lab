import {
  AntiCheatFlag,
  DeviceType,
  DimensionId,
  DimensionMeta,
  DimensionResult,
  PlayerArchetype,
  QuestionnaireAnswers,
} from '../types';

export const DIMENSIONS: DimensionMeta[] = [
  {
    id: 'reaction',
    name: '瞬時反應',
    enName: 'REACTION',
    category: 'basic',
    weight: 0.18,
    shortDesc: '紅轉綠瞬間點擊，5 輪取中位數，低於 100ms 判定搶跑',
    officialDuration: '5 輪 (~20秒)',
    color: '#39FF14',
  },
  {
    id: 'aim',
    name: '瞄準與準度',
    enName: 'AIM PRECISION',
    category: 'basic',
    weight: 0.18,
    shortDesc: '甩槍打靶（縮小圓靶）+ 移動圓圈跟槍追蹤綜合評分',
    officialDuration: '32 秒',
    color: '#00F0FF',
  },
  {
    id: 'speed',
    name: '手速爆發',
    enName: 'CPS / KPS',
    category: 'basic',
    weight: 0.08,
    shortDesc: '10 秒極限點擊或 Z+X 交替連打，含連點器與長按偵測',
    officialDuration: '10 秒',
    color: '#FFB800',
  },
  {
    id: 'combo',
    name: '鍵盤連招',
    enName: 'COMBO EXEC',
    category: 'basic',
    weight: 0.13,
    shortDesc: '依序快速輸入 Q-W-E-R / 方向鍵連招組合，測肌肉記憶',
    officialDuration: '25 秒',
    color: '#A855F7',
  },
  {
    id: 'multitasking',
    name: '多線視野',
    enName: 'MULTITASKING',
    category: 'advanced',
    weight: 0.18,
    shortDesc: '主畫面持續跟槍，同時偵測角落小地圖紅點並按空白鍵',
    officialDuration: '25 秒',
    color: '#38BDF8',
  },
  {
    id: 'clutch',
    name: '殘局抗壓',
    enName: 'CLUTCH',
    category: 'advanced',
    weight: 0.15,
    shortDesc: '平靜基準局 vs 心跳紅屏壓力局，計算高壓表現留存率',
    officialDuration: '2 輪 (~30秒)',
    color: '#FF2A5F',
  },
  {
    id: 'cognition',
    name: '選擇與記憶',
    enName: 'COGNITION',
    category: 'advanced',
    weight: 0.1,
    shortDesc: '四選一顏色按鍵反應 + 黑猩猩空間數字瞬間記憶',
    officialDuration: '~35 秒',
    color: '#F472B6',
  },
];

export const DIMENSION_MAP: Record<DimensionId, DimensionMeta> = DIMENSIONS.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<DimensionId, DimensionMeta>
);

export function detectDevice(): DeviceType {
  if (typeof window === 'undefined') return 'pc';
  const hasCoarse = window.matchMedia?.('(pointer: coarse)').matches;
  const isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return hasCoarse || isMobileUA ? 'mobile' : 'pc';
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

/**
 * Piecewise linear mapping where `avgVal` maps to 50, `proVal` maps to 95, `lowVal` maps to 10.
 * Works for both higher-is-better and lower-is-better metrics.
 */
export function normalizeMetric(
  value: number,
  lowVal: number,
  avgVal: number,
  proVal: number
): number {
  const higherBetter = proVal > lowVal;
  if (higherBetter) {
    if (value <= lowVal) {
      return clamp(10 * (value / Math.max(lowVal, 0.001)), 0, 10);
    }
    if (value <= avgVal) {
      const t = (value - lowVal) / (avgVal - lowVal);
      return clamp(10 + t * 40);
    }
    if (value <= proVal) {
      const t = (value - avgVal) / (proVal - avgVal);
      return clamp(50 + t * 45);
    }
    const extra = ((value - proVal) / Math.max(proVal - avgVal, 1)) * 10;
    return clamp(95 + extra, 95, 100);
  } else {
    // Lower is better (e.g. reaction ms)
    if (value >= lowVal) {
      const over = (value - lowVal) / Math.max(lowVal - avgVal, 1);
      return clamp(10 - over * 10, 0, 10);
    }
    if (value >= avgVal) {
      const t = (lowVal - value) / (lowVal - avgVal);
      return clamp(10 + t * 40);
    }
    if (value >= proVal) {
      const t = (avgVal - value) / (avgVal - proVal);
      return clamp(50 + t * 45);
    }
    const extra = ((proVal - value) / Math.max(avgVal - proVal, 1)) * 10;
    return clamp(95 + extra, 95, 100);
  }
}

// 1. Reaction Scoring (normal: 250ms PC / 290ms Mobile -> 50; pro: 165ms PC / 205ms Mobile -> 95)
export function scoreReaction(medianMs: number, device: DeviceType): number {
  if (device === 'mobile') {
    return normalizeMetric(medianMs, 420, 290, 200);
  }
  return normalizeMetric(medianMs, 380, 250, 165);
}

// 2. Aim Scoring (weighted: flick accuracy + flick avg time + tracking %)
export function scoreAim(
  flickAccuracyPct: number,
  flickAvgMs: number,
  flickHits: number,
  trackingPct: number,
  device: DeviceType
): number {
  const accScore = normalizeMetric(flickAccuracyPct, 40, 75, 96);
  const speedScore =
    device === 'mobile'
      ? normalizeMetric(flickAvgMs, 1100, 680, 380)
      : normalizeMetric(flickAvgMs, 950, 560, 310);
  const volumeScore =
    device === 'mobile'
      ? normalizeMetric(flickHits, 8, 18, 32)
      : normalizeMetric(flickHits, 10, 24, 42);
  const trackScore =
    device === 'mobile'
      ? normalizeMetric(trackingPct, 25, 58, 88)
      : normalizeMetric(trackingPct, 30, 65, 92);

  return clamp(
    accScore * 0.3 + speedScore * 0.25 + volumeScore * 0.15 + trackScore * 0.3
  );
}

// 3. Speed (CPS/KPS) Scoring + Autoclicker Anti-cheat
export function analyzeSpeedAntiCheat(
  timestamps: number[],
  durationSec: number
): AntiCheatFlag {
  if (timestamps.length < 10) {
    return { flagged: false };
  }

  // Peak single-second CPS check
  let peakCps = 0;
  for (let i = 0; i < timestamps.length; i++) {
    const t0 = timestamps[i];
    let count = 0;
    for (let j = i; j < timestamps.length && timestamps[j] - t0 < 1000; j++) {
      count++;
    }
    if (count > peakCps) peakCps = count;
  }

  if (peakCps > 24) {
    return {
      flagged: true,
      severity: 'disqualified',
      reason: `偵測到異常峰值手速 (${peakCps} CPS > 24)，疑似使用連點器或巨集腳本`,
    };
  }

  // Inter-click interval standard deviation check
  const intervals: number[] = [];
  for (let i = 1; i < timestamps.length; i++) {
    intervals.push(timestamps[i] - timestamps[i - 1]);
  }
  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const variance =
    intervals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / intervals.length;
  const sd = Math.sqrt(variance);

  // Robotic consistency: fast clicking (>8 CPS) with super tiny SD (<3.5ms)
  const avgCps = timestamps.length / Math.max(durationSec, 1);
  if (avgCps >= 7 && sd < 3.5) {
    return {
      flagged: true,
      severity: 'disqualified',
      reason: `點擊間隔標準差過低 (SD = ${sd.toFixed(2)}ms)，判定為機械規律腳本輸入`,
    };
  }

  return { flagged: false };
}

export function scoreSpeed(
  cps: number,
  inputMode: 'mouse' | 'keyboard',
  device: DeviceType
): number {
  if (inputMode === 'keyboard') {
    // Alternating Z+X allows slightly higher KPS
    return normalizeMetric(cps, 4, 9.5, 16);
  }
  if (device === 'mobile') {
    return normalizeMetric(cps, 3.5, 7.2, 13);
  }
  return normalizeMetric(cps, 3.5, 6.8, 12.5);
}

// 4. Combo Execution Scoring
export function scoreCombo(
  completedCombos: number,
  accuracyPct: number,
  device: DeviceType
): number {
  const countScore =
    device === 'mobile'
      ? normalizeMetric(completedCombos, 4, 11, 21)
      : normalizeMetric(completedCombos, 5, 14, 26);
  const accScore = normalizeMetric(accuracyPct, 55, 85, 99);
  return clamp(countScore * 0.7 + accScore * 0.3);
}

// 5. Multitasking Scoring
export function scoreMultitasking(
  trackingPct: number,
  mapDetectionPct: number,
  avgMapRtMs: number,
  device: DeviceType
): number {
  const trackScore =
    device === 'mobile'
      ? normalizeMetric(trackingPct, 20, 52, 85)
      : normalizeMetric(trackingPct, 25, 60, 90);
  const detectScore = normalizeMetric(mapDetectionPct, 30, 75, 100);
  const rtScore = normalizeMetric(avgMapRtMs || 1400, 1200, 680, 340);
  return clamp(trackScore * 0.45 + detectScore * 0.35 + rtScore * 0.2);
}

// 6. Clutch / Pressure Scoring
export function scoreClutch(
  retentionPct: number,
  pressureAccuracyPct: number,
  pressureHits: number
): number {
  // Retention > 100% means stronger under pressure!
  const retentionScore = normalizeMetric(retentionPct, 65, 92, 112);
  const accScore = normalizeMetric(pressureAccuracyPct, 50, 82, 98);
  const hitScore = normalizeMetric(pressureHits, 5, 13, 22);
  return clamp(retentionScore * 0.5 + accScore * 0.3 + hitScore * 0.2);
}

// 7. Cognition (Choice Reaction + Visual Memory) Scoring
export function scoreCognition(
  choiceAvgMs: number,
  choiceAccPct: number,
  memoryMaxLevel: number
): number {
  const choiceSpeedScore = normalizeMetric(choiceAvgMs || 900, 850, 520, 320);
  const choiceAccScore = normalizeMetric(choiceAccPct, 50, 85, 100);
  const memScore = normalizeMetric(memoryMaxLevel, 3, 6, 9);
  return clamp(choiceSpeedScore * 0.35 + choiceAccScore * 0.2 + memScore * 0.45);
}

export function computeWeightedTotal(
  results: Partial<Record<DimensionId, DimensionResult>>
): number {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const dim of DIMENSIONS) {
    const res = results[dim.id];
    if (res && res.antiCheat.severity !== 'disqualified') {
      weightedSum += res.score * dim.weight;
      totalWeight += dim.weight;
    }
  }
  if (totalWeight === 0) return 0;
  return clamp(weightedSum / totalWeight);
}

export function getRank(score: number): 'S+' | 'S' | 'A' | 'B' | 'C' | 'D' {
  if (score >= 92) return 'S+';
  if (score >= 82) return 'S';
  if (score >= 70) return 'A';
  if (score >= 55) return 'B';
  if (score >= 40) return 'C';
  return 'D';
}

export function getRankLabel(rank: SessionRecordRank): string {
  switch (rank) {
    case 'S+':
      return '職業電競潛力 (Pro Tier)';
    case 'S':
      return '頂尖菁英玩家 (Elite)';
    case 'A':
      return '高階競技選手 (Competitive)';
    case 'B':
      return '進階熟練玩家 (Skilled)';
    case 'C':
      return '一般休閒水平 (Casual)';
    default:
      return '潛力待開發 (Rookie)';
  }
}

type SessionRecordRank = 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';

const ARCHETYPES: Record<string, PlayerArchetype> = {
  sniper: {
    id: 'sniper',
    title: '絕對狙擊手',
    enTitle: 'APEX SNIPER',
    badge: '🎯',
    description:
      '你擁有頂尖的準星控制與微調能力，在關鍵對槍中能精準鎖定目標。只要給你一條架槍線，敵人幾乎沒有走位空間。',
    strengths: ['高命中率甩槍', '穩定跟槍追蹤', '冷靜點射節奏'],
    recommendedGames: ['Valorant', 'CS2', 'Apex Legends', 'Overwatch 2'],
    color: '#00F0FF',
  },
  entry: {
    id: 'entry',
    title: '極速突破手',
    enTitle: 'LIGHTNING ENTRY',
    badge: '⚡',
    description:
      '你的神經反射與爆發手速遠超常人，總能搶先半拍開火或搶占先手。你天生適合撕裂防線、為隊伍打開破口。',
    strengths: ['超快視覺反射', '高爆發操作頻率', '先手開團壓制'],
    recommendedGames: ['CS2', 'Valorant', 'osu!', 'Apex Legends'],
    color: '#39FF14',
  },
  commander: {
    id: 'commander',
    title: '戰術指揮官',
    enTitle: 'TACTICAL IGL',
    badge: '🧭',
    description:
      '你在高強度操作下依然能同步關注小地圖與全局資訊，是多線處理與大局觀的核心大腦，最適合擔任隊伍指揮。',
    strengths: ['小地圖高度警覺', '多線資訊分流', '高壓戰局判讀'],
    recommendedGames: ['League of Legends', 'Dota 2', 'StarCraft II', 'Valorant (IGL)'],
    color: '#38BDF8',
  },
  clutch: {
    id: 'clutch',
    title: '殘局大師',
    enTitle: 'CLUTCH MASTER',
    badge: '🔥',
    description:
      '越到倒數時刻、氣氛越窒息，你的大腦反而越清醒。當隊友緊張手抖時，你是唯一能穩住 1vN 殘局的定海神針。',
    strengths: ['高壓表現留存率極高', '敵我辨識冷靜', '關鍵局大心臟'],
    recommendedGames: ['CS2', 'Valorant', 'Rainbow Six Siege', 'PUBG'],
    color: '#FF2A5F',
  },
  artisan: {
    id: 'artisan',
    title: '連招藝術家',
    enTitle: 'COMBO ARTISAN',
    badge: '🎹',
    description:
      '你的手指獨立性、鍵盤肌肉記憶與節奏感極為出色，面對複雜指令鏈與高操作上限角色能行雲流水地打出極限連段。',
    strengths: ['高精準鍵盤指令', '極速肌肉記憶', '低失誤連段輸出'],
    recommendedGames: ['Street Fighter 6', 'Tekken 8', 'League of Legends', 'DJMAX / osu!'],
    color: '#A855F7',
  },
  strategist: {
    id: 'strategist',
    title: '閃電智腦',
    enTitle: 'NEURAL TACTICIAN',
    badge: '🧠',
    description:
      '你的瞬間空間記憶與多選一決策速度極強，能快速記住敵方技能冷卻、站位變化並在毫秒間做出最優解。',
    strengths: ['瞬間空間記憶', '高速選擇反應', '複雜局勢決策'],
    recommendedGames: ['TFT', 'Dota 2', 'StarCraft II', 'Apex Legends'],
    color: '#F472B6',
  },
  allrounder: {
    id: 'allrounder',
    title: '全能電競王牌',
    enTitle: 'OMNI ACE',
    badge: '👑',
    description:
      '你的七項基礎與進階指標極為均衡且全面維持高水準，沒有明顯短板。無論補位任何角色都能發揮頂尖戰力。',
    strengths: ['六邊形無短板', '跨類型遊戲適應力', '穩定高上限發揮'],
    recommendedGames: ['Valorant', 'League of Legends', 'Apex Legends', 'Overwatch 2'],
    color: '#FFB800',
  },
};

export function classifyArchetype(
  results: Partial<Record<DimensionId, DimensionResult>>,
  questionnaire?: QuestionnaireAnswers
): PlayerArchetype {
  const scores: Record<DimensionId, number> = {
    reaction: results.reaction?.score ?? 50,
    aim: results.aim?.score ?? 50,
    speed: results.speed?.score ?? 50,
    combo: results.combo?.score ?? 50,
    multitasking: results.multitasking?.score ?? 50,
    clutch: results.clutch?.score ?? 50,
    cognition: results.cognition?.score ?? 50,
  };

  const vals = Object.values(scores);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const max = Math.max(...vals);
  const min = Math.min(...vals);

  // If high and very balanced -> Omni Ace
  if (avg >= 74 && max - min <= 16) {
    return ARCHETYPES.allrounder;
  }

  // Weighted affinity scores blending radar + pre-test questionnaire
  const affinity: Record<string, number> = {
    sniper: scores.aim * 1.15 + scores.reaction * 0.25,
    entry: scores.reaction * 0.75 + scores.speed * 0.65,
    commander: scores.multitasking * 1.15 + scores.cognition * 0.25,
    clutch: scores.clutch * 1.2 + scores.aim * 0.15,
    artisan: scores.combo * 1.15 + scores.speed * 0.25,
    strategist: scores.cognition * 1.15 + scores.multitasking * 0.2,
  };

  if (questionnaire) {
    if (questionnaire.preferredGenre === 'fps') {
      affinity.sniper += 6;
      affinity.entry += 4;
    } else if (questionnaire.preferredGenre === 'moba') {
      affinity.commander += 6;
      affinity.artisan += 4;
    } else if (questionnaire.preferredGenre === 'fighting') {
      affinity.artisan += 8;
      affinity.entry += 4;
    } else if (questionnaire.preferredGenre === 'strategy') {
      affinity.commander += 5;
      affinity.strategist += 7;
    }

    if (questionnaire.teamRole === 'entry') affinity.entry += 7;
    if (questionnaire.teamRole === 'carry') affinity.sniper += 6;
    if (questionnaire.teamRole === 'igl') affinity.commander += 8;
    if (questionnaire.teamRole === 'clutch') affinity.clutch += 8;

    if (questionnaire.pressureStyle === 'calm') affinity.clutch += 5;
    if (questionnaire.pressureStyle === 'aggressive') affinity.entry += 5;
    if (questionnaire.pressureStyle === 'adaptive') affinity.strategist += 5;
  }

  let bestKey = 'allrounder';
  let bestVal = -1;
  for (const [key, val] of Object.entries(affinity)) {
    if (val > bestVal) {
      bestVal = val;
      bestKey = key;
    }
  }

  return ARCHETYPES[bestKey] || ARCHETYPES.allrounder;
}
