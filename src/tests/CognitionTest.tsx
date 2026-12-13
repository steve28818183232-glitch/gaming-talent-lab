import React, { useEffect, useRef, useState } from 'react';
import { TestComponentProps } from '../types';
import { scoreCognition } from '../engine/scoring';
import { sound } from '../engine/sound';
import { Brain, RotateCcw } from 'lucide-react';

type SubMode = 'combined' | 'choice' | 'memory';
type Phase = 'idle' | 'choice' | 'transition' | 'memory' | 'finished';

const CHOICE_ITEMS = [
  { key: 'A', label: 'A', symbol: '▲', name: '赤紅三角', color: '#FF2A5F' },
  { key: 'S', label: 'S', symbol: '●', name: '電光藍圓', color: '#00F0FF' },
  { key: 'D', label: 'D', symbol: '■', name: '疾風綠方', color: '#39FF14' },
  { key: 'F', label: 'F', symbol: '◆', name: '琥珀菱形', color: '#FFB800' },
];

interface GridCell {
  index: number;
  num: number | null; // 1..N or null
}

function createMemoryGrid(count: number): GridCell[] {
  const total = 20; // 5x4
  const cells: GridCell[] = Array.from({ length: total }, (_, i) => ({
    index: i,
    num: null,
  }));
  const indices = Array.from({ length: total }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  for (let n = 1; n <= count; n++) {
    cells[indices[n - 1]].num = n;
  }
  return cells;
}

export const CognitionTest: React.FC<TestComponentProps> = ({
  mode,
  device,
  onComplete,
  onExit,
}) => {
  const [subMode, setSubMode] = useState<SubMode>('combined');
  const [phase, setPhase] = useState<Phase>('idle');

  // Choice Reaction State (10 trials)
  const [trialIdx, setTrialIdx] = useState(0);
  const [currentStimulus, setCurrentStimulus] = useState<number>(0);
  const [choiceFeedback, setChoiceFeedback] = useState<'ok' | 'err' | null>(null);
  const choiceRtsRef = useRef<number[]>([]);
  const choiceCorrectRef = useRef<number>(0);
  const choiceWrongRef = useRef<number>(0);
  const stimShownAtRef = useRef<number>(0);
  const phaseRef = useRef<Phase>('idle');
  const stimIdxRef = useRef<number>(0);
  const trialIdxRef = useRef<number>(0);

  // Chimp Visual Memory State
  const [memLevel, setMemLevel] = useState(4);
  const [memLives, setMemLives] = useState(2);
  const [memGrid, setMemGrid] = useState<GridCell[]>([]);
  const [memHidden, setMemHidden] = useState(false);
  const [memNextExpected, setMemNextExpected] = useState(1);
  const [memMaxPassed, setMemMaxPassed] = useState(0);
  const [memStatusMsg, setMemStatusMsg] = useState<string>('');

  const effSubMode: SubMode = mode === 'official' ? 'combined' : subMode;
  const TOTAL_CHOICE_TRIALS = 10;

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const finishAll = (maxMemPassed: number) => {
    setPhase('finished');
    phaseRef.current = 'finished';

    const rts = choiceRtsRef.current;
    const avgChoiceMs =
      rts.length > 0
        ? Math.round(rts.reduce((a, b) => a + b, 0) / rts.length)
        : 520;
    const totalChoice = choiceCorrectRef.current + choiceWrongRef.current;
    const choiceAcc =
      totalChoice > 0
        ? Math.round((choiceCorrectRef.current / totalChoice) * 100)
        : 88;

    const effMem = effSubMode === 'choice' ? 6 : maxMemPassed;
    const score = scoreCognition(avgChoiceMs, choiceAcc, effMem);
    sound.playComplete();

    const metrics: Record<string, number | string> = {};
    if (effSubMode !== 'memory') {
      metrics['四選一平均反應'] = `${avgChoiceMs} ms`;
      metrics['四選一準確率'] = `${choiceAcc}%`;
    }
    if (effSubMode !== 'choice') {
      metrics['黑猩猩記憶最高關卡'] = `Level ${maxMemPassed} (${maxMemPassed} 個數字)`;
    }

    onComplete({
      dimension: 'cognition',
      score,
      rawSummary:
        effSubMode === 'choice'
          ? `${avgChoiceMs}ms · ${choiceAcc}%`
          : effSubMode === 'memory'
          ? `記憶 Lv.${maxMemPassed}`
          : `${avgChoiceMs}ms / 記憶 Lv.${maxMemPassed}`,
      metrics,
      antiCheat: { flagged: false },
      mode,
      device,
      timestamp: Date.now(),
    });
  };

  const nextChoiceStimulus = (nextTrial: number) => {
    if (nextTrial >= TOTAL_CHOICE_TRIALS) {
      if (effSubMode === 'combined') {
        setPhase('transition');
      } else {
        finishAll(6);
      }
      return;
    }
    // Avoid same stimulus 3 times in a row
    let pick = Math.floor(Math.random() * 4);
    if (pick === stimIdxRef.current && Math.random() < 0.65) {
      pick = (pick + 1 + Math.floor(Math.random() * 3)) % 4;
    }
    stimIdxRef.current = pick;
    trialIdxRef.current = nextTrial;
    setCurrentStimulus(pick);
    setTrialIdx(nextTrial);
    stimShownAtRef.current = performance.now();
  };

  const handleChoiceAnswer = (idx: number) => {
    if (phaseRef.current !== 'choice') return;
    const rt = Math.round(performance.now() - stimShownAtRef.current);
    if (idx === stimIdxRef.current) {
      choiceCorrectRef.current++;
      choiceRtsRef.current.push(rt);
      sound.playHit(1.1);
      setChoiceFeedback('ok');
    } else {
      choiceWrongRef.current++;
      sound.playMiss();
      setChoiceFeedback('err');
    }
    window.setTimeout(() => setChoiceFeedback(null), 150);
    nextChoiceStimulus(trialIdxRef.current + 1);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'choice' || e.repeat) return;
      const k = e.key.toUpperCase();
      const idx = CHOICE_ITEMS.findIndex((c) => c.key === k);
      if (idx >= 0) {
        e.preventDefault();
        handleChoiceAnswer(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effSubMode]);

  const startChoice = () => {
    choiceRtsRef.current = [];
    choiceCorrectRef.current = 0;
    choiceWrongRef.current = 0;
    setPhase('choice');
    phaseRef.current = 'choice';
    nextChoiceStimulus(0);
  };

  const startMemoryLevel = (lvl: number, livesLeft: number, maxPassed: number) => {
    setMemLevel(lvl);
    setMemLives(livesLeft);
    setMemMaxPassed(maxPassed);
    setMemGrid(createMemoryGrid(lvl));
    setMemHidden(false);
    setMemNextExpected(1);
    setMemStatusMsg(`記住 1 到 ${lvl} 的位置，點擊「1」後其餘數字將會遮蓋！`);
    setPhase('memory');
    phaseRef.current = 'memory';
  };

  const handleMemoryCellClick = (cell: GridCell) => {
    if (phase !== 'memory' || cell.num === null) return;
    if (cell.num < memNextExpected) return; // already cleared

    if (cell.num === memNextExpected) {
      sound.playHit(0.95 + cell.num * 0.08);
      if (cell.num === 1) {
        setMemHidden(true);
      }
      const next = memNextExpected + 1;
      setMemNextExpected(next);

      if (cell.num === memLevel) {
        const newMax = Math.max(memMaxPassed, memLevel);
        setMemMaxPassed(newMax);
        if (memLevel >= 9) {
          finishAll(9);
        } else {
          setMemStatusMsg(`通過 Level ${memLevel}！進入下一關...`);
          window.setTimeout(() => {
            startMemoryLevel(memLevel + 1, memLives, newMax);
          }, 600);
        }
      }
    } else {
      sound.playMiss();
      const nextLives = memLives - 1;
      setMemLives(nextLives);
      setMemHidden(false);
      if (nextLives <= 0) {
        setMemStatusMsg(`挑戰結束！最高通過 Level ${memMaxPassed}`);
        window.setTimeout(() => finishAll(memMaxPassed), 750);
      } else {
        setMemStatusMsg(`點錯了！剩餘 ${nextLives} 次機會，重新挑戰 Level ${memLevel}`);
        window.setTimeout(() => {
          startMemoryLevel(memLevel, nextLives, memMaxPassed);
        }, 900);
      }
    }
  };

  const resetTest = () => {
    setPhase('idle');
    phaseRef.current = 'idle';
  };

  const activeChoice = CHOICE_ITEMS[currentStimulus];

  return (
    <div className="test-shell">
      <div className="test-header">
        <div className="test-title-group">
          <span className="badge badge-pink">
            <Brain size={14} /> 選擇反應與記憶 COGNITION
          </span>
          <span className="mode-pill">
            {mode === 'official' ? '正式測評' : '自由練習'}
          </span>
        </div>

        <div className="test-controls">
          {mode === 'practice' && phase === 'idle' && (
            <div className="seg-control">
              <button
                className={subMode === 'combined' ? 'active' : ''}
                onClick={() => setSubMode('combined')}
              >
                綜合
              </button>
              <button
                className={subMode === 'choice' ? 'active' : ''}
                onClick={() => setSubMode('choice')}
              >
                四選一反應
              </button>
              <button
                className={subMode === 'memory' ? 'active' : ''}
                onClick={() => setSubMode('memory')}
              >
                黑猩猩記憶
              </button>
            </div>
          )}
          {phase === 'choice' && (
            <div className="telemetry-chip">
              題數 <strong className="mono">{trialIdx + 1}/{TOTAL_CHOICE_TRIALS}</strong>
            </div>
          )}
          {phase === 'memory' && (
            <>
              <div className="telemetry-chip">
                關卡 <strong className="mono text-pink">Lv.{memLevel}</strong>
              </div>
              <div className="telemetry-chip">
                生命 <strong className="mono text-danger">{'♥'.repeat(memLives)}</strong>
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

      <div className="cognition-stage">
        {phase === 'idle' && (
          <div className="arena-center">
            <Brain size={48} className="text-pink" />
            <h2>瞬間資訊處理與空間記憶</h2>
            <p className="muted">
              {effSubMode === 'combined'
                ? '第一關「四選一選擇反應」(10 題)：根據出現的顏色符號快速按下 A / S / D / F（或點擊按鈕）。第二關「黑猩猩空間記憶」：記住數字位置，點 1 後遮蓋，依序點出 1→N。'
                : effSubMode === 'choice'
                ? '四選一選擇反應：考驗瞬間辨識顏色符號並精準決策的速度。'
                : '黑猩猩空間記憶：從 4 個數字起跳，最高挑戰 9 個數字（2 條命）。'}
            </p>
            <button
              className="btn-primary"
              onClick={() =>
                effSubMode === 'memory'
                  ? startMemoryLevel(4, 2, 0)
                  : startChoice()
              }
            >
              開始認知測試
            </button>
          </div>
        )}

        {phase === 'choice' && (
          <div className="choice-wrap">
            <div
              className={`choice-stimulus ${
                choiceFeedback === 'ok'
                  ? 'flash-ok'
                  : choiceFeedback === 'err'
                  ? 'flash-err'
                  : ''
              }`}
              style={{
                borderColor: activeChoice.color,
                boxShadow: `0 0 36px ${activeChoice.color}33`,
              }}
            >
              <span
                className="stimulus-symbol"
                style={{ color: activeChoice.color }}
              >
                {activeChoice.symbol}
              </span>
              <span className="stimulus-name">{activeChoice.name}</span>
            </div>

            <div className="choice-buttons">
              {CHOICE_ITEMS.map((item, i) => (
                <button
                  key={item.key}
                  className="choice-btn"
                  style={{ borderColor: `${item.color}88` }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleChoiceAnswer(i);
                  }}
                >
                  <span className="choice-keycap mono">{item.label}</span>
                  <span style={{ color: item.color, fontSize: '1.4rem' }}>
                    {item.symbol}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {phase === 'transition' && (
          <div className="arena-center">
            <Brain size={48} className="text-pink" />
            <h2>第二階段：黑猩猩瞬間記憶</h2>
            <p className="muted">
              畫面上會隨機出現 1～N 的數字方格。記住位置後點擊「1」，其餘方格會瞬間遮蔽，
              請依序點出 2、3…直到 N！共有 2 次失誤機會。
            </p>
            <button
              className="btn-primary"
              onClick={() => startMemoryLevel(4, 2, 0)}
            >
              開始空間記憶測試
            </button>
          </div>
        )}

        {phase === 'memory' && (
          <div className="memory-wrap">
            <div className="memory-status">{memStatusMsg}</div>
            <div className="chimp-grid">
              {memGrid.map((cell) => {
                const isDone = cell.num !== null && cell.num < memNextExpected;
                const isEmpty = cell.num === null || isDone;
                const isMasked = !isEmpty && memHidden;

                return (
                  <button
                    key={cell.index}
                    disabled={isEmpty}
                    className={`chimp-cell ${
                      isEmpty ? 'empty' : isMasked ? 'masked' : 'revealed'
                    }`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleMemoryCellClick(cell);
                    }}
                  >
                    {!isEmpty && !isMasked ? cell.num : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
