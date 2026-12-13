import React, { useEffect, useRef, useState } from 'react';
import { TestComponentProps } from '../types';
import { scoreReaction } from '../engine/scoring';
import { sound } from '../engine/sound';
import { Zap, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';

type Phase = 'idle' | 'waiting' | 'ready' | 'early' | 'anomaly' | 'round_done' | 'finished';

export const ReactionTest: React.FC<TestComponentProps> = ({
  mode,
  device,
  onComplete,
  onExit,
}) => {
  const [totalRounds, setTotalRounds] = useState(5);
  const [phase, setPhase] = useState<Phase>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [falseStarts, setFalseStarts] = useState(0);
  const [anomalies, setAnomalies] = useState(0);

  const timerRef = useRef<number | null>(null);
  const goTimeRef = useRef<number>(0);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimer();
  }, []);

  const startRound = () => {
    clearTimer();
    setPhase('waiting');
    const delay = 1500 + Math.random() * 2500; // 1.5s ~ 4.0s
    timerRef.current = window.setTimeout(() => {
      goTimeRef.current = performance.now();
      setPhase('ready');
      sound.playGo();
    }, delay);
  };

  const resetAll = () => {
    clearTimer();
    setTimes([]);
    setLastMs(null);
    setFalseStarts(0);
    setAnomalies(0);
    setPhase('idle');
  };

  const finishTest = (finalTimes: number[], totalFalse: number, totalAnom: number) => {
    const sorted = [...finalTimes].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 0
        ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
        : Math.round(sorted[mid]);
    const avg = Math.round(
      finalTimes.reduce((a, b) => a + b, 0) / finalTimes.length
    );
    const best = Math.round(sorted[0]);
    const score = scoreReaction(median, device);

    sound.playComplete();
    setPhase('finished');

    onComplete({
      dimension: 'reaction',
      score,
      rawSummary: `${median} ms`,
      metrics: {
        '中位數反應': `${median} ms`,
        '平均反應': `${avg} ms`,
        '最快單次': `${best} ms`,
        '搶跑/異常次數': totalFalse + totalAnom,
      },
      antiCheat:
        totalAnom >= 3
          ? {
              flagged: true,
              severity: 'warning',
              reason: `多次出現低於 100ms 異常反應 (${totalAnom} 次)，已全部重測過濾`,
            }
          : { flagged: false },
      mode,
      device,
      timestamp: Date.now(),
    });
  };

  const handleArenaPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    if (phase === 'idle') {
      startRound();
      return;
    }
    if (phase === 'waiting') {
      clearTimer();
      sound.playMiss();
      setFalseStarts((f) => f + 1);
      setPhase('early');
      return;
    }
    if (phase === 'ready') {
      const rt = Math.round(performance.now() - goTimeRef.current);
      // Human visual reaction physiological limit ~100ms
      if (rt < 100) {
        sound.playMiss();
        setLastMs(rt);
        setAnomalies((a) => a + 1);
        setPhase('anomaly');
        return;
      }
      sound.playHit(1.1);
      setLastMs(rt);
      const nextTimes = [...times, rt];
      setTimes(nextTimes);
      if (nextTimes.length >= totalRounds) {
        finishTest(nextTimes, falseStarts, anomalies);
      } else {
        setPhase('round_done');
      }
      return;
    }
    if (phase === 'early' || phase === 'anomaly' || phase === 'round_done') {
      startRound();
    }
  };

  const currentRound = Math.min(times.length + 1, totalRounds);

  let arenaBg = 'var(--surface-2)';
  let arenaBorder = 'var(--border)';
  if (phase === 'waiting') {
    arenaBg = 'rgba(255, 42, 95, 0.22)';
    arenaBorder = 'var(--danger)';
  } else if (phase === 'ready') {
    arenaBg = 'rgba(57, 255, 20, 0.28)';
    arenaBorder = 'var(--neon-green)';
  } else if (phase === 'early' || phase === 'anomaly') {
    arenaBg = 'rgba(255, 184, 0, 0.18)';
    arenaBorder = 'var(--amber)';
  }

  return (
    <div className="test-shell">
      <div className="test-header">
        <div className="test-title-group">
          <span className="badge badge-green">
            <Zap size={14} /> 瞬時反應 REACTION
          </span>
          <span className="mode-pill">
            {mode === 'official' ? '正式測評' : '自由練習'}
          </span>
        </div>
        <div className="test-controls">
          {mode === 'practice' && phase === 'idle' && (
            <div className="seg-control">
              {[3, 5, 10].map((r) => (
                <button
                  key={r}
                  className={totalRounds === r ? 'active' : ''}
                  onClick={() => setTotalRounds(r)}
                >
                  {r} 輪
                </button>
              ))}
            </div>
          )}
          <div className="telemetry-chip">
            進度 <strong className="mono">{times.length}/{totalRounds}</strong>
          </div>
          {mode === 'practice' && (
            <button className="btn-ghost btn-sm" onClick={resetAll}>
              <RotateCcw size={14} /> 重置
            </button>
          )}
          <button className="btn-ghost btn-sm" onClick={onExit}>
            返回
          </button>
        </div>
      </div>

      <div
        className="reaction-arena"
        onPointerDown={handleArenaPointerDown}
        style={{ background: arenaBg, borderColor: arenaBorder }}
      >
        {phase === 'idle' && (
          <div className="arena-center">
            <Zap size={48} className="text-green" />
            <h2>準備測試你的神經反射</h2>
            <p className="muted">
              畫面會先變為<strong className="text-danger">紅色</strong>，隨機等待 1.5～4 秒後轉為
              <strong className="text-green">綠色</strong>。看到變綠瞬間立刻點擊！
            </p>
            <div className="hint-strip">
              防作弊機制：提早點擊或反應 &lt; 100ms 將判定為搶跑/異常並重測
            </div>
            <div className="cta-prompt">點擊此處開始第 1 輪</div>
          </div>
        )}

        {phase === 'waiting' && (
          <div className="arena-center">
            <div className="pulse-dot danger" />
            <h1 className="big-status text-danger">等待變綠...</h1>
            <p className="muted">第 {currentRound} / {totalRounds} 輪 — 千萬別提前點擊</p>
          </div>
        )}

        {phase === 'ready' && (
          <div className="arena-center">
            <h1 className="big-status text-green">立刻點擊！CLICK!</h1>
          </div>
        )}

        {phase === 'early' && (
          <div className="arena-center">
            <AlertTriangle size={48} className="text-amber" />
            <h2 className="text-amber">搶跑了！(Too Early)</h2>
            <p className="muted">畫面還沒變綠就點擊了，本輪不計分。</p>
            <div className="cta-prompt">點擊重新開始本輪</div>
          </div>
        )}

        {phase === 'anomaly' && (
          <div className="arena-center">
            <AlertTriangle size={48} className="text-amber" />
            <h2 className="text-amber">偵測到異常反應 ({lastMs} ms)</h2>
            <p className="muted">
              人類視覺反應生理極限約 100ms，系統判定為盲猜或異常輸入，需重測本輪。
            </p>
            <div className="cta-prompt">點擊重新測試本輪</div>
          </div>
        )}

        {phase === 'round_done' && (
          <div className="arena-center">
            <CheckCircle2 size={44} className="text-cyan" />
            <div className="mono big-metric">{lastMs} ms</div>
            <p className="muted">
              第 {times.length} / {totalRounds} 輪完成
              {lastMs !== null && lastMs <= 180
                ? ' — 職業級爆發！'
                : lastMs !== null && lastMs <= 230
                ? ' — 相當敏銳！'
                : ' — 繼續保持專注'}
            </p>
            <div className="cta-prompt">點擊進行下一輪</div>
          </div>
        )}
      </div>

      {times.length > 0 && (
        <div className="round-pills">
          {times.map((t, i) => (
            <div key={i} className="round-pill mono">
              <span>R{i + 1}</span>
              <strong>{t} ms</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
