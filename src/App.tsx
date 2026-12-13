import React, { useMemo, useState } from 'react';
import {
  DeviceType,
  DimensionId,
  DimensionResult,
  PracticeRecord,
  QuestionnaireAnswers,
  SessionRecord,
  TestMode,
} from './types';
import {
  DIMENSIONS,
  DIMENSION_MAP,
  classifyArchetype,
  computeWeightedTotal,
  detectDevice,
  getRank,
} from './engine/scoring';
import {
  clearAllRecords,
  getBestScoresByDimension,
  loadPracticeRecords,
  loadSessions,
  savePracticeRecord,
  saveSession,
} from './engine/storage';
import { sound } from './engine/sound';

import { ReactionTest } from './tests/ReactionTest';
import { AimTest } from './tests/AimTest';
import { SpeedTest } from './tests/SpeedTest';
import { ComboTest } from './tests/ComboTest';
import { MultitaskingTest } from './tests/MultitaskingTest';
import { ClutchTest } from './tests/ClutchTest';
import { CognitionTest } from './tests/CognitionTest';

import { QuestionnaireModal } from './components/QuestionnaireModal';
import { ResultSummary } from './components/ResultSummary';
import { RecordsView } from './components/RecordsView';

import {
  Activity,
  Dumbbell,
  History,
  Play,
  Volume2,
  VolumeX,
  Monitor,
  Smartphone,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

type ViewState =
  | 'home'
  | 'practice_hub'
  | 'records'
  | 'official_questionnaire'
  | 'official_running'
  | 'official_intermission'
  | 'official_report'
  | 'practice_running'
  | 'practice_result';

const OFFICIAL_ORDER: DimensionId[] = [
  'reaction',
  'aim',
  'speed',
  'combo',
  'multitasking',
  'clutch',
  'cognition',
];

export default function App() {
  const [view, setView] = useState<ViewState>('home');
  const [device, setDevice] = useState<DeviceType>(() => detectDevice());
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());

  const [sessions, setSessions] = useState<SessionRecord[]>(() => loadSessions());
  const [practiceRecords, setPracticeRecords] = useState<PracticeRecord[]>(() =>
    loadPracticeRecords()
  );

  // Official assessment state
  const [questionnaire, setQuestionnaire] = useState<
    QuestionnaireAnswers | undefined
  >(undefined);
  const [officialStep, setOfficialStep] = useState(0);
  const [officialResults, setOfficialResults] = useState<
    Partial<Record<DimensionId, DimensionResult>>
  >({});
  const [lastResult, setLastResult] = useState<DimensionResult | null>(null);
  const [activeReport, setActiveReport] = useState<SessionRecord | null>(null);

  // Practice state
  const [practiceDim, setPracticeDim] = useState<DimensionId>('reaction');
  const [practiceRunKey, setPracticeRunKey] = useState(0);

  const bests = useMemo(
    () => getBestScoresByDimension(sessions, practiceRecords),
    [sessions, practiceRecords]
  );

  const toggleMute = () => {
    const next = sound.toggleMute();
    setMuted(next);
  };

  const startOfficialFlow = () => {
    setOfficialStep(0);
    setOfficialResults({});
    setLastResult(null);
    setView('official_questionnaire');
  };

  const handleQuestionnaireSubmit = (answers: QuestionnaireAnswers) => {
    setQuestionnaire(answers);
    setOfficialStep(0);
    setOfficialResults({});
    setView('official_running');
  };

  const handleOfficialTestComplete = (res: DimensionResult) => {
    const updated = { ...officialResults, [res.dimension]: res };
    setOfficialResults(updated);
    setLastResult(res);

    if (officialStep >= OFFICIAL_ORDER.length - 1) {
      // Finalize session!
      const totalScore = computeWeightedTotal(updated);
      const rank = getRank(totalScore);
      const archetype = classifyArchetype(updated, questionnaire);
      const anyFlagged = Object.values(updated).some((r) => r?.antiCheat.flagged);

      const newSession: SessionRecord = {
        id: `sess_${Date.now()}`,
        timestamp: Date.now(),
        device,
        totalScore,
        rank,
        archetype,
        questionnaire,
        results: updated,
        anyFlagged,
      };
      setSessions(saveSession(newSession));
      setActiveReport(newSession);
      setView('official_report');
    } else {
      setView('official_intermission');
    }
  };

  const launchPractice = (dim: DimensionId) => {
    setPracticeDim(dim);
    setPracticeRunKey((k) => k + 1);
    setLastResult(null);
    setView('practice_running');
  };

  const handlePracticeComplete = (res: DimensionResult) => {
    setLastResult(res);
    const rec: PracticeRecord = {
      id: `prac_${Date.now()}`,
      dimension: res.dimension,
      timestamp: res.timestamp,
      device: res.device,
      score: res.score,
      rawSummary: res.rawSummary,
      metrics: res.metrics,
      antiCheat: res.antiCheat,
    };
    setPracticeRecords(savePracticeRecord(rec));
    setView('practice_result');
  };

  const renderTestModule = (
    dim: DimensionId,
    mode: TestMode,
    onComplete: (res: DimensionResult) => void,
    onExit: () => void,
    key?: string | number
  ) => {
    const props = { mode, device, onComplete, onExit };
    switch (dim) {
      case 'reaction':
        return <ReactionTest key={key} {...props} />;
      case 'aim':
        return <AimTest key={key} {...props} />;
      case 'speed':
        return <SpeedTest key={key} {...props} />;
      case 'combo':
        return <ComboTest key={key} {...props} />;
      case 'multitasking':
        return <MultitaskingTest key={key} {...props} />;
      case 'clutch':
        return <ClutchTest key={key} {...props} />;
      case 'cognition':
        return <CognitionTest key={key} {...props} />;
    }
  };

  const isNavActive = (target: 'home' | 'practice_hub' | 'records') => {
    if (target === 'home') {
      return (
        view === 'home' ||
        view === 'official_questionnaire' ||
        view === 'official_running' ||
        view === 'official_intermission' ||
        view === 'official_report'
      );
    }
    if (target === 'practice_hub') {
      return (
        view === 'practice_hub' ||
        view === 'practice_running' ||
        view === 'practice_result'
      );
    }
    return view === 'records';
  };

  return (
    <div className="app-root">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand" onClick={() => setView('home')}>
            <div className="brand-icon">
              <Activity size={20} />
            </div>
            <div>
              <div className="brand-title">APEX LAB</div>
              <div className="brand-sub">電競遊戲天賦測評</div>
            </div>
          </div>

          <nav className="topnav">
            <button
              className={isNavActive('home') ? 'active' : ''}
              onClick={() => setView('home')}
            >
              <Play size={15} /> 正式測評
            </button>
            <button
              className={isNavActive('practice_hub') ? 'active' : ''}
              onClick={() => setView('practice_hub')}
            >
              <Dumbbell size={15} /> 自由練習場
            </button>
            <button
              className={isNavActive('records') ? 'active' : ''}
              onClick={() => setView('records')}
            >
              <History size={15} /> 歷史紀錄
              {sessions.length > 0 && (
                <span className="nav-count mono">{sessions.length}</span>
              )}
            </button>
          </nav>

          <div className="topbar-right">
            <button
              className="device-toggle"
              title="切換常模計分基準 (PC 鍵鼠 / 行動觸控)"
              onClick={() => setDevice((d) => (d === 'pc' ? 'mobile' : 'pc'))}
            >
              {device === 'pc' ? (
                <>
                  <Monitor size={14} /> PC 常模
                </>
              ) : (
                <>
                  <Smartphone size={14} /> 行動常模
                </>
              )}
            </button>
            <button
              className="icon-btn"
              onClick={toggleMute}
              title={muted ? '開啟音效' : '靜音'}
            >
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
          </div>
        </div>
      </header>

      {device === 'mobile' && view === 'home' && (
        <div className="device-banner">
          <Monitor size={15} />
          <span>
            偵測到行動觸控裝置：系統已自動切換為「行動端常模計分」，部分鍵盤項目已提供虛擬按鍵。若要體驗完整鍵鼠電競常模，建議使用電腦操作！
          </span>
        </div>
      )}

      <main className="main-content">
        {/* HOME VIEW */}
        {view === 'home' && (
          <div className="home-wrap">
            <section className="hero-panel panel">
              <div className="hero-badge">
                <Sparkles size={14} /> 7 大基礎與進階電競維度 · 0–100 常模雷達圖 · 內建防作弊
              </div>
              <h1 className="hero-title">
                測出你的真實<span className="text-cyan">電競天賦上限</span>
              </h1>
              <p className="hero-desc">
                不只是小遊戲！結合 4 項基礎操作（瞬時反應、甩槍與跟槍、爆發手速、鍵盤連招）與 3 項進階職業評估（多線小地圖視野、心跳紅屏殘局抗壓、四選一與黑猩猩記憶），生成專屬玩家稱號與完整歷史追蹤。
              </p>

              <div className="hero-actions">
                <button className="btn-primary btn-lg" onClick={startOfficialFlow}>
                  <Play size={18} /> 開始完整 7 項正式測評
                </button>
                <button
                  className="btn-secondary btn-lg"
                  onClick={() => setView('practice_hub')}
                >
                  <Dumbbell size={18} /> 進入自由練習場
                </button>
              </div>

              <div className="hero-features">
                <div className="hf-item">
                  <ShieldCheck size={16} className="text-green" />
                  <span>防搶跑 (&lt;100ms) 與連點器標準差偵測</span>
                </div>
                <div className="hf-item">
                  <Monitor size={16} className="text-cyan" />
                  <span>PC 鍵鼠 / 手機觸控分離常模計分</span>
                </div>
                <div className="hf-item">
                  <History size={16} className="text-amber" />
                  <span>自動保存歷次雷達報告與各維度 PB</span>
                </div>
              </div>
            </section>

            <section className="dim-section">
              <div className="section-head">
                <div>
                  <div className="section-eyebrow">BASIC MECHANICS (4 項)</div>
                  <h2>基礎操作維度</h2>
                </div>
                <span className="muted">直覺硬實力：反射神經、準星控制、手速與連招</span>
              </div>
              <div className="dim-grid">
                {DIMENSIONS.filter((d) => d.category === 'basic').map((d) => (
                  <div key={d.id} className="dim-card">
                    <div className="dim-card-top">
                      <span
                        className="dim-pill mono"
                        style={{
                          color: d.color,
                          borderColor: `${d.color}55`,
                          background: `${d.color}14`,
                        }}
                      >
                        {d.enName}
                      </span>
                      <span className="muted mono" style={{ fontSize: '0.78rem' }}>
                        權重 {Math.round(d.weight * 100)}%
                      </span>
                    </div>
                    <h3>{d.name}</h3>
                    <p className="muted">{d.shortDesc}</p>
                    <div className="dim-card-foot">
                      <div className="mono" style={{ fontSize: '0.8rem' }}>
                        <span className="muted">最佳：</span>
                        <strong style={{ color: d.color }}>
                          {bests[d.id].official ?? bests[d.id].practice ?? '--'}
                        </strong>
                      </div>
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() => launchPractice(d.id)}
                      >
                        單項練習 →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="dim-section">
              <div className="section-head">
                <div>
                  <div className="section-eyebrow">ADVANCED COGNITION & CLUTCH (3 項)</div>
                  <h2>進階認知與抗壓維度</h2>
                </div>
                <span className="muted">區分普通玩家與頂尖選手的核心大腦與大心臟</span>
              </div>
              <div className="dim-grid cols-3">
                {DIMENSIONS.filter((d) => d.category === 'advanced').map((d) => (
                  <div key={d.id} className="dim-card">
                    <div className="dim-card-top">
                      <span
                        className="dim-pill mono"
                        style={{
                          color: d.color,
                          borderColor: `${d.color}55`,
                          background: `${d.color}14`,
                        }}
                      >
                        {d.enName}
                      </span>
                      <span className="muted mono" style={{ fontSize: '0.78rem' }}>
                        權重 {Math.round(d.weight * 100)}%
                      </span>
                    </div>
                    <h3>{d.name}</h3>
                    <p className="muted">{d.shortDesc}</p>
                    <div className="dim-card-foot">
                      <div className="mono" style={{ fontSize: '0.8rem' }}>
                        <span className="muted">最佳：</span>
                        <strong style={{ color: d.color }}>
                          {bests[d.id].official ?? bests[d.id].practice ?? '--'}
                        </strong>
                      </div>
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() => launchPractice(d.id)}
                      >
                        單項練習 →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* PRACTICE HUB */}
        {view === 'practice_hub' && (
          <div className="home-wrap">
            <div className="panel">
              <div className="section-eyebrow">
                <Dumbbell size={15} className="text-cyan" /> PRACTICE ARENA
              </div>
              <h2>自由練習場（單項特訓）</h2>
              <p className="muted">
                在自由練習場中，你可以自由選擇單一項目、調整回合數或秒數、反覆重試，不影響正式測評紀錄，並獨立記錄你的練習最高分！
              </p>
            </div>

            <div className="dim-grid">
              {DIMENSIONS.map((d) => (
                <div key={d.id} className="dim-card">
                  <div className="dim-card-top">
                    <span
                      className="dim-pill mono"
                      style={{
                        color: d.color,
                        borderColor: `${d.color}55`,
                        background: `${d.color}14`,
                      }}
                    >
                      {d.enName}
                    </span>
                    <span className="muted mono" style={{ fontSize: '0.78rem' }}>
                      {d.officialDuration}
                    </span>
                  </div>
                  <h3>{d.name}</h3>
                  <p className="muted">{d.shortDesc}</p>
                  <div className="dim-card-foot">
                    <div className="mono" style={{ fontSize: '0.8rem' }}>
                      <span className="muted">練習 PB：</span>
                      <strong style={{ color: d.color }}>
                        {bests[d.id].practice ?? '--'}
                      </strong>
                    </div>
                    <button
                      className="btn-primary btn-sm"
                      onClick={() => launchPractice(d.id)}
                    >
                      開始練習
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RECORDS VIEW */}
        {view === 'records' && (
          <RecordsView
            sessions={sessions}
            practice={practiceRecords}
            onInspectSession={(s) => {
              setActiveReport(s);
              setView('official_report');
            }}
            onClearAll={() => {
              clearAllRecords();
              setSessions([]);
              setPracticeRecords([]);
            }}
          />
        )}

        {/* OFFICIAL QUESTIONNAIRE */}
        {view === 'official_questionnaire' && (
          <QuestionnaireModal
            onSubmit={handleQuestionnaireSubmit}
            onCancel={() => setView('home')}
          />
        )}

        {/* OFFICIAL RUNNING */}
        {view === 'official_running' && (
          <div className="official-wrapper">
            <div className="official-stepper">
              {OFFICIAL_ORDER.map((id, idx) => {
                const dim = DIMENSION_MAP[id];
                const state =
                  idx < officialStep
                    ? 'done'
                    : idx === officialStep
                    ? 'active'
                    : 'pending';
                return (
                  <div key={id} className={`step-pill ${state}`}>
                    <span className="mono">{idx + 1}</span>
                    <span>{dim.name}</span>
                  </div>
                );
              })}
            </div>

            {renderTestModule(
              OFFICIAL_ORDER[officialStep],
              'official',
              handleOfficialTestComplete,
              () => setView('home'),
              `official_${officialStep}`
            )}
          </div>
        )}

        {/* OFFICIAL INTERMISSION */}
        {view === 'official_intermission' && lastResult && (
          <div className="panel result-intermission">
            <div className="section-eyebrow">
              已完成第 {officialStep + 1} / {OFFICIAL_ORDER.length} 項
            </div>
            <h2>
              {DIMENSION_MAP[lastResult.dimension].name} — 結算成績
            </h2>

            <div className="intermission-score-ring">
              <div
                className="mono big-metric"
                style={{ color: DIMENSION_MAP[lastResult.dimension].color }}
              >
                {lastResult.score}
              </div>
              <div className="muted">常模標準分 (普通玩家 ≈ 50)</div>
            </div>

            {lastResult.antiCheat.flagged && (
              <div className="hint-strip warning">
                <ShieldAlert size={15} /> {lastResult.antiCheat.reason}
              </div>
            )}

            <div className="metrics-table">
              {Object.entries(lastResult.metrics).map(([k, v]) => (
                <div key={k} className="metric-row">
                  <span className="muted">{k}</span>
                  <strong className="mono">{v}</strong>
                </div>
              ))}
            </div>

            <div className="q-actions">
              <button className="btn-ghost" onClick={() => setView('home')}>
                中斷並回首頁
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  setOfficialStep((s) => s + 1);
                  setView('official_running');
                }}
              >
                下一項：{DIMENSION_MAP[OFFICIAL_ORDER[officialStep + 1]].name}{' '}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* OFFICIAL FINAL REPORT */}
        {view === 'official_report' && activeReport && (
          <ResultSummary
            session={activeReport}
            onRetryOfficial={startOfficialFlow}
            onGoPractice={() => setView('practice_hub')}
            onBackHome={() => setView('home')}
          />
        )}

        {/* PRACTICE RUNNING */}
        {view === 'practice_running' &&
          renderTestModule(
            practiceDim,
            'practice',
            handlePracticeComplete,
            () => setView('practice_hub'),
            `prac_${practiceDim}_${practiceRunKey}`
          )}

        {/* PRACTICE RESULT */}
        {view === 'practice_result' && lastResult && (
          <div className="panel result-intermission">
            <div className="section-eyebrow">自由練習完成</div>
            <h2>{DIMENSION_MAP[lastResult.dimension].name} — 練習數據</h2>

            <div className="intermission-score-ring">
              <div
                className="mono big-metric"
                style={{ color: DIMENSION_MAP[lastResult.dimension].color }}
              >
                {lastResult.score}
              </div>
              <div className="muted">
                常模標準分（{lastResult.rawSummary}）
              </div>
            </div>

            {lastResult.antiCheat.flagged && (
              <div className="hint-strip warning">
                <ShieldAlert size={15} /> {lastResult.antiCheat.reason}
              </div>
            )}

            <div className="metrics-table">
              {Object.entries(lastResult.metrics).map(([k, v]) => (
                <div key={k} className="metric-row">
                  <span className="muted">{k}</span>
                  <strong className="mono">{v}</strong>
                </div>
              ))}
            </div>

            <div className="q-actions">
              <button
                className="btn-ghost"
                onClick={() => setView('practice_hub')}
              >
                切換其他項目
              </button>
              <button
                className="btn-primary"
                onClick={() => launchPractice(practiceDim)}
              >
                <RotateCcw size={16} /> 再練一次
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
