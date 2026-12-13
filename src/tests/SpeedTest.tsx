import React, { useEffect, useRef, useState } from 'react';
import { TestComponentProps } from '../types';
import { analyzeSpeedAntiCheat, scoreSpeed } from '../engine/scoring';
import { sound } from '../engine/sound';
import { Flame, MousePointerClick, Keyboard, RotateCcw, ShieldAlert } from 'lucide-react';

type InputMode = 'mouse' | 'keyboard';
type Phase = 'idle' | 'running' | 'finished';

export const SpeedTest: React.FC<TestComponentProps> = ({
  mode,
  device,
  onComplete,
  onExit,
}) => {
  const [durationSec, setDurationSec] = useState(10);
  const [inputMode, setInputMode] = useState<InputMode>('mouse');
  const [phase, setPhase] = useState<Phase>('idle');
  const [timeLeft, setTimeLeft] = useState(10);
  const [count, setCount] = useState(0);
  const [currentCps, setCurrentCps] = useState(0);
  const [repeatBlocked, setRepeatBlocked] = useState(0);
  const [lastKey, setLastKey] = useState<'Z' | 'X' | 'SPACE' | null>(null);

  const timestampsRef = useRef<number[]>([]);
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const phaseRef = useRef<Phase>('idle');
  const durationRef = useRef<number>(10);
  const inputModeRef = useRef<InputMode>('mouse');

  const effDuration = mode === 'official' ? 10 : durationSec;

  useEffect(() => {
    durationRef.current = effDuration;
    if (phase === 'idle') setTimeLeft(effDuration);
  }, [effDuration, phase]);

  useEffect(() => {
    inputModeRef.current = inputMode;
  }, [inputMode]);

  useEffect(() => {
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const finishTest = () => {
    cancelAnimationFrame(rafRef.current);
    phaseRef.current = 'finished';
    setPhase('finished');

    const ts = timestampsRef.current;
    const dur = durationRef.current;
    const avgCps = Number((ts.length / dur).toFixed(2));
    const antiCheat = analyzeSpeedAntiCheat(ts, dur);

    // Compute peak 1s CPS & SD for display
    let peak = 0;
    for (let i = 0; i < ts.length; i++) {
      let c = 0;
      for (let j = i; j < ts.length && ts[j] - ts[i] < 1000; j++) c++;
      if (c > peak) peak = c;
    }
    const intervals: number[] = [];
    for (let i = 1; i < ts.length; i++) intervals.push(ts[i] - ts[i - 1]);
    const mean =
      intervals.length > 0
        ? intervals.reduce((a, b) => a + b, 0) / intervals.length
        : 0;
    const sd =
      intervals.length > 1
        ? Math.sqrt(
            intervals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) /
              intervals.length
          )
        : 0;

    const score = antiCheat.flagged
      ? 0
      : scoreSpeed(avgCps, inputModeRef.current, device);

    if (antiCheat.flagged) {
      sound.playMiss();
    } else {
      sound.playComplete();
    }

    onComplete({
      dimension: 'speed',
      score,
      rawSummary: `${avgCps} ${inputModeRef.current === 'mouse' ? 'CPS' : 'KPS'}`,
      metrics: {
        '平均手速': `${avgCps} ${inputModeRef.current === 'mouse' ? 'CPS' : 'KPS'}`,
        '峰值單秒': `${peak} 次/秒`,
        '總點擊數': ts.length,
        '間隔標準差 (SD)': `${sd.toFixed(1)} ms`,
        '輸入模式': inputModeRef.current === 'mouse' ? '滑鼠連點' : '鍵盤連打',
      },
      antiCheat,
      mode,
      device,
      timestamp: Date.now(),
    });
  };

  const registerHit = () => {
    const now = performance.now();
    if (phaseRef.current === 'idle') {
      phaseRef.current = 'running';
      setPhase('running');
      startTimeRef.current = now;
      timestampsRef.current = [now];
      setCount(1);
      sound.playClick();

      const loop = (t: number) => {
        const elapsed = (t - startTimeRef.current) / 1000;
        const remain = Math.max(0, durationRef.current - elapsed);
        setTimeLeft(Number(remain.toFixed(1)));
        const recent = timestampsRef.current.filter((x) => t - x <= 1000).length;
        setCurrentCps(recent);

        if (elapsed >= durationRef.current) {
          finishTest();
          return;
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
      return;
    }

    if (phaseRef.current === 'running') {
      timestampsRef.current.push(now);
      setCount(timestampsRef.current.length);
      sound.playClick();
    }
  };

  // Keyboard listener for KPS mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (inputModeRef.current !== 'keyboard') return;
      if (phaseRef.current === 'finished') return;

      const k = e.key.toUpperCase();
      if (k !== 'Z' && k !== 'X' && e.code !== 'Space') return;
      e.preventDefault();

      // Filter OS auto-repeat on key hold!
      if (e.repeat) {
        setRepeatBlocked((r) => r + 1);
        return;
      }

      setLastKey(e.code === 'Space' ? 'SPACE' : (k as 'Z' | 'X'));
      registerHit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const resetTest = () => {
    cancelAnimationFrame(rafRef.current);
    phaseRef.current = 'idle';
    timestampsRef.current = [];
    setPhase('idle');
    setCount(0);
    setCurrentCps(0);
    setRepeatBlocked(0);
    setTimeLeft(effDuration);
  };

  return (
    <div className="test-shell">
      <div className="test-header">
        <div className="test-title-group">
          <span className="badge badge-amber">
            <Flame size={14} /> 手速爆發 CPS / KPS
          </span>
          <span className="mode-pill">
            {mode === 'official' ? '正式測評 (10秒)' : '自由練習'}
          </span>
        </div>

        <div className="test-controls">
          {phase === 'idle' && (
            <>
              <div className="seg-control">
                <button
                  className={inputMode === 'mouse' ? 'active' : ''}
                  onClick={() => setInputMode('mouse')}
                >
                  <MousePointerClick size={13} /> 滑鼠點擊
                </button>
                {device === 'pc' && (
                  <button
                    className={inputMode === 'keyboard' ? 'active' : ''}
                    onClick={() => setInputMode('keyboard')}
                  >
                    <Keyboard size={13} /> 鍵盤 (Z+X / Space)
                  </button>
                )}
              </div>
              {mode === 'practice' && (
                <div className="seg-control">
                  {[5, 10].map((d) => (
                    <button
                      key={d}
                      className={durationSec === d ? 'active' : ''}
                      onClick={() => setDurationSec(d)}
                    >
                      {d}秒
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="telemetry-chip">
            剩餘 <strong className="mono text-amber">{timeLeft.toFixed(1)}s</strong>
          </div>
          {mode === 'practice' && (
            <button className="btn-ghost btn-sm" onClick={resetTest}>
              <RotateCcw size={14} /> 重置
            </button>
          )}
          <button className="btn-ghost btn-sm" onClick={onExit}>
            返回
          </button>
        </div>
      </div>

      <div
        className={`speed-pad ${phase === 'running' ? 'active' : ''}`}
        onPointerDown={(e) => {
          if (inputMode !== 'mouse') return;
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault();
          registerHit();
        }}
      >
        <div className="speed-metrics-row">
          <div className="speed-stat">
            <span className="muted">總次數</span>
            <strong className="mono">{count}</strong>
          </div>
          <div className="speed-stat highlight">
            <span className="muted">即時 {inputMode === 'mouse' ? 'CPS' : 'KPS'}</span>
            <strong className="mono text-amber">{currentCps}</strong>
          </div>
          <div className="speed-stat">
            <span className="muted">倒數計時</span>
            <strong className="mono">{timeLeft.toFixed(1)}s</strong>
          </div>
        </div>

        <div className="speed-center-cta">
          {phase === 'idle' ? (
            <>
              <h2>
                {inputMode === 'mouse'
                  ? '點擊此區域立即開始計時！'
                  : '按下 Z / X 交替或空白鍵立即開始！'}
              </h2>
              <p className="muted">
                系統會自動過濾長按連發 (key-repeat)，並偵測連點器標準差與異常超高 CPS。
              </p>
            </>
          ) : (
            <>
              <div className="speed-burst-text">
                {inputMode === 'mouse'
                  ? '狂點！CLICK FAST!'
                  : `狂按！${lastKey ? `[ ${lastKey} ]` : 'Z / X / SPACE'}`}
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill amber"
                  style={{ width: `${(timeLeft / effDuration) * 100}%` }}
                />
              </div>
            </>
          )}
        </div>

        {repeatBlocked > 0 && (
          <div className="hint-strip warning">
            <ShieldAlert size={14} /> 已自動過濾長按系統連發輸入：{repeatBlocked} 次
          </div>
        )}
      </div>
    </div>
  );
};
