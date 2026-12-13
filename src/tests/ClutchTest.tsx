import React, { useEffect, useRef, useState } from 'react';
import { TestComponentProps } from '../types';
import { scoreClutch } from '../engine/scoring';
import { sound } from '../engine/sound';
import {
  drawTacticalCrosshair,
  getCrosshairHex,
  getSavedCrosshairColor,
} from '../engine/crosshair';
import { HeartPulse, RotateCcw, Shield } from 'lucide-react';

type Phase = 'idle' | 'calm' | 'intermission' | 'pressure' | 'finished';

interface DiscTarget {
  id: number;
  x: number;
  y: number;
  r: number;
  isEnemy: boolean; // Red = enemy (hit!), Blue = teammate (avoid!)
  bornAt: number;
  lifeMs: number;
}

interface RoundMetrics {
  enemyHits: number;
  teammateHits: number;
  misses: number;
  avgHitMs: number;
  efficiency: number;
}

export const ClutchTest: React.FC<TestComponentProps> = ({
  mode,
  device,
  onComplete,
  onExit,
}) => {
  const [phase, setPhase] = useState<Phase>('idle');
  const [timeLeft, setTimeLeft] = useState(15);
  const [live, setLive] = useState({ enemy: 0, friendly: 0 });
  const [calmSummary, setCalmSummary] = useState<RoundMetrics | null>(null);
  const [heartbeatFlash, setHeartbeatFlash] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);

  const simRef = useRef({
    phase: 'idle' as Phase,
    roundStart: 0,
    roundMs: 15000,
    targets: [] as DiscTarget[],
    nextId: 1,
    enemyHits: 0,
    teammateHits: 0,
    misses: 0,
    hitRts: [] as number[],
    calmMetrics: null as RoundMetrics | null,
    lastBeatAt: 0,
    cursorX: -999,
    cursorY: -999,
  });

  useEffect(() => {
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const spawnTarget = (w: number, h: number, now: number) => {
    const pad = 54;
    const r = device === 'mobile' ? 35 : 29;
    // Avoid overlapping existing targets
    let x = pad + Math.random() * Math.max(40, w - pad * 2);
    let y = pad + Math.random() * Math.max(40, h - pad * 2);
    for (let attempt = 0; attempt < 6; attempt++) {
      const overlap = simRef.current.targets.some(
        (tg) => Math.hypot(tg.x - x, tg.y - y) < r * 2.5
      );
      if (!overlap) break;
      x = pad + Math.random() * Math.max(40, w - pad * 2);
      y = pad + Math.random() * Math.max(40, h - pad * 2);
    }

    // Ensure at least one enemy exists on screen
    const hasEnemy = simRef.current.targets.some((t) => t.isEnemy);
    const isEnemy = !hasEnemy ? true : Math.random() < 0.62;

    simRef.current.targets.push({
      id: simRef.current.nextId++,
      x,
      y,
      r,
      isEnemy,
      bornAt: now,
      lifeMs: 1850,
    });
  };

  const computeRoundMetrics = (): RoundMetrics => {
    const s = simRef.current;
    const avgHitMs =
      s.hitRts.length > 0
        ? Math.round(s.hitRts.reduce((a, b) => a + b, 0) / s.hitRts.length)
        : 1200;
    // Net effective hits penalize friendly fire heavily
    const effectiveHits = Math.max(1, s.enemyHits - s.teammateHits * 1.5);
    // Higher efficiency = faster avgHitMs & more clean kills
    const efficiency = (effectiveHits * 1000) / Math.max(250, avgHitMs);
    return {
      enemyHits: s.enemyHits,
      teammateHits: s.teammateHits,
      misses: s.misses,
      avgHitMs,
      efficiency,
    };
  };

  const finishAll = (pressureMetrics: RoundMetrics) => {
    cancelAnimationFrame(rafRef.current);
    const calm = simRef.current.calmMetrics!;
    simRef.current.phase = 'finished';
    setPhase('finished');
    setHeartbeatFlash(false);

    // Performance Retention Rate: >100% = stronger under pressure!
    const retentionPct = Math.round(
      (pressureMetrics.efficiency / Math.max(0.1, calm.efficiency)) * 100
    );
    const clampedRetention = Math.min(145, Math.max(30, retentionPct));

    const totalPressClicks =
      pressureMetrics.enemyHits +
      pressureMetrics.teammateHits +
      pressureMetrics.misses;
    const pressureAcc =
      totalPressClicks > 0
        ? Math.round((pressureMetrics.enemyHits / totalPressClicks) * 100)
        : 0;

    const score = scoreClutch(
      clampedRetention,
      pressureAcc,
      pressureMetrics.enemyHits
    );
    sound.playComplete();

    onComplete({
      dimension: 'clutch',
      score,
      rawSummary: `抗壓留存率 ${clampedRetention}%`,
      metrics: {
        '高壓表現留存率': `${clampedRetention}%`,
        '平靜局 (命中/誤傷)': `${calm.enemyHits} 殺 / ${calm.teammateHits} 誤傷 (${calm.avgHitMs}ms)`,
        '壓力局 (命中/誤傷)': `${pressureMetrics.enemyHits} 殺 / ${pressureMetrics.teammateHits} 誤傷 (${pressureMetrics.avgHitMs}ms)`,
        '抗壓評價':
          clampedRetention >= 100 ? '遇強則強 (Clutch)' : '高壓略有波動',
      },
      antiCheat: { flagged: false },
      mode,
      device,
      timestamp: Date.now(),
    });
  };

  const startRound = (roundType: 'calm' | 'pressure') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width));
    canvas.height = Math.max(320, Math.floor(rect.height));

    const s = simRef.current;
    const now = performance.now();
    s.phase = roundType;
    s.roundStart = now;
    s.roundMs = 15000;
    s.targets = [];
    s.enemyHits = 0;
    s.teammateHits = 0;
    s.misses = 0;
    s.hitRts = [];
    s.lastBeatAt = now;

    spawnTarget(canvas.width, canvas.height, now);
    spawnTarget(canvas.width, canvas.height, now);
    spawnTarget(canvas.width, canvas.height, now);

    setLive({ enemy: 0, friendly: 0 });
    setPhase(roundType);

    const tick = (t: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const elapsed = t - s.roundStart;
      const remain = Math.max(0, (s.roundMs - elapsed) / 1000);
      setTimeLeft(Number(remain.toFixed(1)));

      // Heartbeat audio + visual pulse in Pressure round
      if (s.phase === 'pressure') {
        const urgency = 1 - remain / (s.roundMs / 1000); // 0 -> 1
        const beatInterval = 820 - urgency * 360; // speeds up from 820ms -> 460ms
        if (t - s.lastBeatAt >= beatInterval) {
          s.lastBeatAt = t;
          sound.playHeartbeat(0.75 + urgency * 0.5);
          setHeartbeatFlash(true);
          window.setTimeout(() => setHeartbeatFlash(false), 180);
        }
      }

      // Background
      ctx.fillStyle = s.phase === 'pressure' ? '#12080E' : '#090D16';
      ctx.fillRect(0, 0, w, h);

      // Subtle grid
      ctx.strokeStyle =
        s.phase === 'pressure'
          ? 'rgba(255, 42, 95, 0.08)'
          : 'rgba(148, 163, 184, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Expire old targets
      s.targets = s.targets.filter((tg) => t - tg.bornAt < tg.lifeMs);
      while (s.targets.length < 3) {
        spawnTarget(w, h, t);
      }

      // Draw targets
      for (const tg of s.targets) {
        const ratio = 1 - (t - tg.bornAt) / tg.lifeMs;
        ctx.beginPath();
        ctx.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2);
        if (tg.isEnemy) {
          ctx.fillStyle = 'rgba(255, 42, 95, 0.28)';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#FF2A5F';
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 13px "Noto Sans TC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('敵', tg.x, tg.y);
        } else {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#38BDF8';
          ctx.stroke();

          ctx.fillStyle = '#E0F2FE';
          ctx.font = '700 13px "Noto Sans TC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('友', tg.x, tg.y);
        }

        // Lifetime ring
        ctx.beginPath();
        ctx.arc(
          tg.x,
          tg.y,
          tg.r + 4,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ratio
        );
        ctx.strokeStyle = tg.isEnemy
          ? 'rgba(255, 42, 95, 0.7)'
          : 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (elapsed >= s.roundMs) {
        const roundRes = computeRoundMetrics();
        if (s.phase === 'calm') {
          cancelAnimationFrame(rafRef.current);
          s.calmMetrics = roundRes;
          setCalmSummary(roundRes);
          s.phase = 'intermission';
          setPhase('intermission');
          return;
        } else {
          finishAll(roundRes);
          return;
        }
      }

      drawTacticalCrosshair(
        ctx,
        s.cursorX,
        s.cursorY,
        getCrosshairHex(getSavedCrosshairColor()),
        false
      );

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    simRef.current.cursorX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    simRef.current.cursorY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const s = simRef.current;
    if (s.phase !== 'calm' && s.phase !== 'pressure') return;
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;

    let hitIdx = -1;
    for (let i = s.targets.length - 1; i >= 0; i--) {
      if (Math.hypot(x - s.targets[i].x, y - s.targets[i].y) <= s.targets[i].r + 4) {
        hitIdx = i;
        break;
      }
    }

    const now = performance.now();
    if (hitIdx >= 0) {
      const tg = s.targets[hitIdx];
      s.targets.splice(hitIdx, 1);
      if (tg.isEnemy) {
        s.enemyHits++;
        s.hitRts.push(now - tg.bornAt);
        sound.playHit(1.1);
      } else {
        s.teammateHits++;
        sound.playMiss();
      }
    } else {
      s.misses++;
      sound.playClick();
    }

    setLive({ enemy: s.enemyHits, friendly: s.teammateHits });
  };

  const resetTest = () => {
    cancelAnimationFrame(rafRef.current);
    simRef.current.phase = 'idle';
    simRef.current.calmMetrics = null;
    setCalmSummary(null);
    setHeartbeatFlash(false);
    setPhase('idle');
    setTimeLeft(15);
  };

  return (
    <div className="test-shell">
      <div className="test-header">
        <div className="test-title-group">
          <span className="badge badge-danger">
            <HeartPulse size={14} /> 殘局抗壓 CLUTCH
          </span>
          <span className="mode-pill">
            {phase === 'calm'
              ? '第 1 輪：平靜基準局'
              : phase === 'pressure'
              ? '第 2 輪：高壓殘局！'
              : mode === 'official'
              ? '正式測評 (2輪)'
              : '自由練習'}
          </span>
        </div>

        <div className="test-controls">
          {(phase === 'calm' || phase === 'pressure') && (
            <>
              <div className="telemetry-chip">
                剩餘{' '}
                <strong
                  className={`mono ${
                    phase === 'pressure' ? 'text-danger' : 'text-cyan'
                  }`}
                >
                  {timeLeft.toFixed(1)}s
                </strong>
              </div>
              <div className="telemetry-chip">
                擊殺 <strong className="mono text-green">{live.enemy}</strong> · 誤傷{' '}
                <strong className="mono text-danger">{live.friendly}</strong>
              </div>
            </>
          )}
          {mode === 'practice' && phase !== 'idle' && (
            <button className="btn-ghost btn-sm" onClick={resetTest}>
              <RotateCcw size={14} /> 重置
            </button>
          )}
          <button className="btn-ghost btn-sm" onClick={onExit}>
            返回
          </button>
        </div>
      </div>

      {phase === 'pressure' && (
        <div className="pressure-bar-wrap">
          <div
            className="pressure-bar-fill"
            style={{ width: `${(timeLeft / 15) * 100}%` }}
          />
        </div>
      )}

      <div
        className={`canvas-stage ${
          phase === 'pressure' ? 'pressure-vignette' : ''
        } ${heartbeatFlash ? 'heartbeat-flash' : ''}`}
      >
        <canvas
          ref={canvasRef}
          className={`aim-canvas ${
            phase === 'calm' || phase === 'pressure' ? 'hide-os-cursor' : ''
          }`}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={() => {
            simRef.current.cursorX = -999;
            simRef.current.cursorY = -999;
          }}
        />

        {phase === 'idle' && (
          <div className="stage-overlay">
            <Shield size={48} className="text-danger" />
            <h2>殘局抗壓與敵我辨識</h2>
            <p className="muted">
              共進行兩輪完全相同節奏的 15 秒測試：只擊殺<strong className="text-danger">紅色敵人 (敵)</strong>，
              千萬別誤傷<strong className="text-sky">藍色隊友 (友)</strong>！
              <br />
              第一輪為「平靜局」建立基準，第二輪將開啟倒數壓力條、紅屏壓迫與加速心跳音效。
            </p>
            <button className="btn-primary" onClick={() => startRound('calm')}>
              開始第 1 輪：平靜基準局
            </button>
          </div>
        )}

        {phase === 'intermission' && calmSummary && (
          <div className="stage-overlay">
            <HeartPulse size={48} className="text-danger pulse-icon" />
            <h2>平靜基準已建立！準備進入殘局壓力模式</h2>
            <div className="intermission-stats mono">
              <span>平靜擊殺：{calmSummary.enemyHits}</span>
              <span>誤傷隊友：{calmSummary.teammateHits}</span>
              <span>平均反應：{calmSummary.avgHitMs} ms</span>
            </div>
            <p className="muted">
              接下來將模擬 1v3 殘局壓迫感（建議開啟音效感受心跳）。
              系統將計算你的「高壓表現留存率」，超過 100% 代表你是遇強則強的殘局大師！
            </p>
            <button
              className="btn-danger"
              onClick={() => startRound('pressure')}
            >
              進入第 2 輪：高壓殘局！
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
