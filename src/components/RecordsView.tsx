import React, { useState } from 'react';
import { PracticeRecord, SessionRecord } from '../types';
import { DIMENSIONS, DIMENSION_MAP } from '../engine/scoring';
import { getBestScoresByDimension } from '../engine/storage';
import {
  Trophy,
  History,
  Trash2,
  Eye,
  Monitor,
  Smartphone,
  ShieldAlert,
} from 'lucide-react';

interface RecordsViewProps {
  sessions: SessionRecord[];
  practice: PracticeRecord[];
  onInspectSession: (session: SessionRecord) => void;
  onClearAll: () => void;
}

export const RecordsView: React.FC<RecordsViewProps> = ({
  sessions,
  practice,
  onInspectSession,
  onClearAll,
}) => {
  const [tab, setTab] = useState<'official' | 'practice'>('official');
  const [confirmClear, setConfirmClear] = useState(false);

  const bests = getBestScoresByDimension(sessions, practice);

  return (
    <div className="records-container">
      <div className="panel">
        <div className="panel-head-row">
          <div>
            <div className="section-eyebrow">
              <Trophy size={15} className="text-amber" /> 個人最佳紀錄 (PERSONAL BESTS)
            </div>
            <h2>各維度歷史最高分</h2>
          </div>
          {(sessions.length > 0 || practice.length > 0) && (
            <div>
              {confirmClear ? (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn-danger btn-sm"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                  >
                    確定清空全部
                  </button>
                  <button
                    className="btn-ghost btn-sm"
                    onClick={() => setConfirmClear(false)}
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  className="btn-ghost btn-sm"
                  onClick={() => setConfirmClear(true)}
                >
                  <Trash2 size={14} /> 清除紀錄
                </button>
              )}
            </div>
          )}
        </div>

        <div className="pb-grid">
          {DIMENSIONS.map((d) => {
            const pb = bests[d.id];
            return (
              <div key={d.id} className="pb-card">
                <div className="pb-title">
                  <span className="dot" style={{ background: d.color }} />
                  {d.name}
                </div>
                <div className="pb-scores mono">
                  <div>
                    <span className="muted">正式最高</span>
                    <strong style={{ color: d.color }}>
                      {pb.official !== null ? pb.official : '--'}
                    </strong>
                  </div>
                  <div>
                    <span className="muted">練習最高</span>
                    <strong>{pb.practice !== null ? pb.practice : '--'}</strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head-row">
          <div className="section-eyebrow">
            <History size={15} className="text-cyan" /> 測試歷史紀錄
          </div>
          <div className="seg-control">
            <button
              className={tab === 'official' ? 'active' : ''}
              onClick={() => setTab('official')}
            >
              正式測評 ({sessions.length})
            </button>
            <button
              className={tab === 'practice' ? 'active' : ''}
              onClick={() => setTab('practice')}
            >
              自由練習 ({practice.length})
            </button>
          </div>
        </div>

        {tab === 'official' ? (
          sessions.length === 0 ? (
            <div className="empty-state muted">
              尚無正式測評紀錄，完成一次完整測評後就會保存在此！
            </div>
          ) : (
            <div className="history-list">
              {sessions.map((s) => (
                <div key={s.id} className="history-row">
                  <div className="history-rank mono" data-rank={s.rank}>
                    {s.rank}
                  </div>
                  <div className="history-main">
                    <div className="history-title">
                      <span>
                        {s.archetype.badge} {s.archetype.title}
                      </span>
                      <span className="mode-pill">
                        {s.device === 'pc' ? (
                          <>
                            <Monitor size={12} /> PC
                          </>
                        ) : (
                          <>
                            <Smartphone size={12} /> Mobile
                          </>
                        )}
                      </span>
                      {s.anyFlagged && (
                        <span className="badge badge-amber">
                          <ShieldAlert size={12} /> 含異常標記
                        </span>
                      )}
                    </div>
                    <div className="muted mono" style={{ fontSize: '0.78rem' }}>
                      {new Date(s.timestamp).toLocaleString('zh-TW')}
                    </div>
                  </div>
                  <div className="history-score mono">
                    <strong>{s.totalScore}</strong>
                    <span className="muted">/100</span>
                  </div>
                  <button
                    className="btn-secondary btn-sm"
                    onClick={() => onInspectSession(s)}
                  >
                    <Eye size={14} /> 查看報告
                  </button>
                </div>
              ))}
            </div>
          )
        ) : practice.length === 0 ? (
          <div className="empty-state muted">
            尚無練習紀錄，前往「自由練習場」針對單一項目特訓吧！
          </div>
        ) : (
          <div className="history-list">
            {practice.map((p) => {
              const dim = DIMENSION_MAP[p.dimension];
              return (
                <div key={p.id} className="history-row">
                  <div
                    className="practice-dot-badge"
                    style={{
                      borderColor: dim.color,
                      color: dim.color,
                    }}
                  >
                    {p.score}
                  </div>
                  <div className="history-main">
                    <div className="history-title">
                      <strong>{dim.name}</strong>
                      <span className="mono muted">{p.rawSummary}</span>
                      {p.antiCheat.flagged && (
                        <span className="badge badge-amber">
                          <ShieldAlert size={12} /> 異常
                        </span>
                      )}
                    </div>
                    <div className="muted mono" style={{ fontSize: '0.78rem' }}>
                      {new Date(p.timestamp).toLocaleString('zh-TW')} ·{' '}
                      {p.device === 'pc' ? 'PC常模' : '行動常模'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
