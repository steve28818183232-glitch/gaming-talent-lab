import React, { useEffect, useRef, useState } from 'react';
import { TestComponentProps } from '../types';
import { scoreCombo } from '../engine/scoring';
import { sound } from '../engine/sound';
import { Keyboard, RotateCcw } from 'lucide-react';

type KeySetMode = 'mixed' | 'qwer' | 'arrows';
type Phase = 'idle' | 'running' | 'finished';

const QWER_KEYS = ['Q', 'W', 'E', 'R'];
const ARROW_KEYS = ['↑', '↓', '←', '→'];

function mapEventToSymbol(e: KeyboardEvent): string | null {
  const k = e.key.toUpperCase();
  if (QWER_KEYS.includes(k)) return k;
  if (e.key === 'ArrowUp') return '↑';
  if (e.key === 'ArrowDown') return '↓';
  if (e.key === 'ArrowLeft') return '←';
  if (e.key === 'ArrowRight') return '→';
  return null;
}

function generateSequence(setMode: KeySetMode, length: number): string[] {
  const pool =
    setMode === 'qwer'
      ? QWER_KEYS
      : setMode === 'arrows'
      ? ARROW_KEYS
      : Math.random() < 0.55
      ? QWER_KEYS
      : ARROW_KEYS;
  const seq: string[] = [];
  for (let i = 0; i < length; i++) {
    seq.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  return seq;
}

export const ComboTest: React.FC<TestComponentProps> = ({
  mode,
  device,
  onComplete,
  onExit,
}) => {
  const [keySet, setKeySet] = useState<KeySetMode>('mixed');
  const [durationSec, setDurationSec] = useState(25);
  const [phase, setPhase] = useState<Phase>('idle');
  const [timeLeft, setTimeLeft] = useState(25);
  const [sequence, setSequence] = useState<string[]>(['Q', 'W', 'E', 'R']);
  const [cursorIdx, setCursorIdx] = useState(0);
  const [completed, setCompleted] = useState(0);
  const [correctKeys, setCorrectKeys] = useState(0);
  const [wrongKeys, setWrongKeys] = useState(0);
  const [shakeError, setShakeError] = useState(false);

  const effDuration = mode === 'official' ? 25 : durationSec;
  const effKeySet: KeySetMode = mode === 'official' ? 'mixed' : keySet;

  const stateRef = useRef({
    phase: 'idle' as Phase,
    seq: ['Q', 'W', 'E', 'R'],
    idx: 0,
    completed: 0,
    correct: 0,
    wrong: 0,
    startTime: 0,
    duration: 25,
  });
  const rafRef = useRef<number>(0);

  useEffect(() => {
    stateRef.current.duration = effDuration;
    if (phase === 'idle') setTimeLeft(effDuration);
  }, [effDuration, phase]);

  useEffect(() => {
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const finishTest = () => {
    cancelAnimationFrame(rafRef.current);
    const s = stateRef.current;
    s.phase = 'finished';
    setPhase('finished');

    const totalPresses = s.correct + s.wrong;
    const acc =
      totalPresses > 0 ? Math.round((s.correct / totalPresses) * 100) : 0;
    const score = scoreCombo(s.completed, acc, device);
    sound.playComplete();

    onComplete({
      dimension: 'combo',
      score,
      rawSummary: `${s.completed} 組 · ${acc}%`,
      metrics: {
        '完成連招組數': `${s.completed} 組`,
        '按鍵準確率': `${acc}%`,
        '正確按鍵': s.correct,
        '失誤次數': s.wrong,
      },
      antiCheat: { flagged: false },
      mode,
      device,
      timestamp: Date.now(),
    });
  };

  const startTest = () => {
    const s = stateRef.current;
    const firstSeq = generateSequence(effKeySet, 4);
    s.phase = 'running';
    s.seq = firstSeq;
    s.idx = 0;
    s.completed = 0;
    s.correct = 0;
    s.wrong = 0;
    s.startTime = performance.now();
    s.duration = effDuration;

    setSequence(firstSeq);
    setCursorIdx(0);
    setCompleted(0);
    setCorrectKeys(0);
    setWrongKeys(0);
    setPhase('running');

    const loop = (t: number) => {
      const elapsed = (t - s.startTime) / 1000;
      const remain = Math.max(0, s.duration - elapsed);
      setTimeLeft(Number(remain.toFixed(1)));
      if (elapsed >= s.duration) {
        finishTest();
        return;
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const handleSymbolInput = (sym: string) => {
    const s = stateRef.current;
    if (s.phase !== 'running') return;

    if (sym === s.seq[s.idx]) {
      s.correct++;
      setCorrectKeys(s.correct);
      const nextIdx = s.idx + 1;
      if (nextIdx >= s.seq.length) {
        s.completed++;
        setCompleted(s.completed);
        sound.playHit(1.35);
        // Progressively lengthen to 5 keys after 6 combos
        const len = s.completed >= 6 ? 5 : 4;
        const nextSeq = generateSequence(effKeySet, len);
        s.seq = nextSeq;
        s.idx = 0;
        setSequence(nextSeq);
        setCursorIdx(0);
      } else {
        s.idx = nextIdx;
        setCursorIdx(nextIdx);
        sound.playHit(0.95 + nextIdx * 0.1);
      }
    } else {
      s.wrong++;
      setWrongKeys(s.wrong);
      sound.playMiss();
      setShakeError(true);
      window.setTimeout(() => setShakeError(false), 180);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current.phase !== 'running') return;
      if (e.repeat) return;
      const sym = mapEventToSymbol(e);
      if (!sym) return;
      e.preventDefault();
      handleSymbolInput(sym);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effKeySet]);

  const resetTest = () => {
    cancelAnimationFrame(rafRef.current);
    stateRef.current.phase = 'idle';
    setPhase('idle');
    setTimeLeft(effDuration);
  };

  const isArrowSeq = ARROW_KEYS.includes(sequence[0]);

  return (
    <div className="test-shell">
      <div className="test-header">
        <div className="test-title-group">
          <span className="badge badge-purple">
            <Keyboard size={14} /> 鍵盤連招 COMBO
          </span>
          <span className="mode-pill">
            {mode === 'official' ? '正式測評 (25秒)' : '自由練習'}
          </span>
        </div>

        <div className="test-controls">
          {mode === 'practice' && phase === 'idle' && (
            <>
              <div className="seg-control">
                <button
                  className={keySet === 'mixed' ? 'active' : ''}
                  onClick={() => setKeySet('mixed')}
                >
                  混合
                </button>
                <button
                  className={keySet === 'qwer' ? 'active' : ''}
                  onClick={() => setKeySet('qwer')}
                >
                  QWER
                </button>
                <button
                  className={keySet === 'arrows' ? 'active' : ''}
                  onClick={() => setKeySet('arrows')}
                >
                  方向鍵
                </button>
              </div>
              <div className="seg-control">
                {[25, 45].map((d) => (
                  <button
                    key={d}
                    className={durationSec === d ? 'active' : ''}
                    onClick={() => setDurationSec(d)}
                  >
                    {d}秒
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="telemetry-chip">
            剩餘 <strong className="mono text-purple">{timeLeft.toFixed(1)}s</strong>
          </div>
          <div className="telemetry-chip">
            完成 <strong className="mono text-green">{completed}</strong> 組
          </div>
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

      <div className="combo-stage">
        {phase === 'idle' ? (
          <div className="arena-center">
            <Keyboard size={48} className="text-purple" />
            <h2>鍵盤連招與手指協調</h2>
            <p className="muted">
              畫面會依序亮起 <strong>Q / W / E / R</strong> 或{' '}
              <strong>↑ / ↓ / ← / →</strong> 指令鏈，請依照順序快速敲出！完成 6 組後會進階為 5 鍵連招。
            </p>
            <button className="btn-primary" onClick={startTest}>
              開始連招測試
            </button>
          </div>
        ) : (
          <div className="combo-active-wrap">
            <div className="progress-track">
              <div
                className="progress-fill purple"
                style={{ width: `${(timeLeft / effDuration) * 100}%` }}
              />
            </div>

            <div className={`combo-sequence ${shakeError ? 'shake' : ''}`}>
              {sequence.map((sym, i) => {
                const state =
                  i < cursorIdx ? 'done' : i === cursorIdx ? 'current' : 'pending';
                return (
                  <div key={i} className={`combo-keycap ${state}`}>
                    {sym}
                  </div>
                );
              })}
            </div>

            <div className="combo-substats mono">
              <span>正確 {correctKeys}</span>
              <span>失誤 {wrongKeys}</span>
              <span>
                準確率{' '}
                {correctKeys + wrongKeys > 0
                  ? Math.round((correctKeys / (correctKeys + wrongKeys)) * 100)
                  : 100}
                %
              </span>
            </div>

            {/* On-screen tactile pad for mobile & visual feedback */}
            <div className="virtual-pad">
              {(isArrowSeq ? ARROW_KEYS : QWER_KEYS).map((sym) => (
                <button
                  key={sym}
                  className="pad-btn"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleSymbolInput(sym);
                  }}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
