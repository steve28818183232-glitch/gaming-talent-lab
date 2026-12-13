import React, { useState } from 'react';
import { SessionRecord } from '../types';
import { DIMENSIONS, getRankLabel } from '../engine/scoring';
import { RadarChart } from './RadarChart';
import {
  Share2,
  Check,
  RotateCcw,
  Dumbbell,
  ShieldAlert,
  Monitor,
  Smartphone,
} from 'lucide-react';

interface ResultSummaryProps {
  session: SessionRecord;
  onRetryOfficial: () => void;
  onGoPractice: () => void;
  onBackHome: () => void;
}

export const ResultSummary: React.FC<ResultSummaryProps> = ({
  session,
  onRetryOfficial,
  onGoPractice,
  onBackHome,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyShare = () => {
    const lines = [
      `🎮 APEX LAB 電競天賦測評報告`,
      `🏆 綜合評分：${session.totalScore} / 100（${session.rank} 級）`,
      `🏷️ 玩家稱號：${session.archetype.badge} ${session.archetype.title} (${session.archetype.enTitle})`,
      `📱 測試常模：${session.device === 'pc' ? 'PC 鍵鼠常模' : '行動觸控常模'}`,
      `--- 七維雷達數據 ---`,
      ...DIMENSIONS.map((d) => {
        const r = session.results[d.id];
        return `• ${d.name}：${r ? `${r.score}分 (${r.rawSummary})` : '未測'}`;
      }),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="report-container">
      <div className="report-hero panel">
        <div className="report-hero-left">
          <div className="report-meta-row">
            <span className="mode-pill">
              {session.device === 'pc' ? (
                <>
                  <Monitor size={13} /> PC 鍵鼠常模
                </>
              ) : (
                <>
                  <Smartphone size={13} /> 行動觸控常模
                </>
              )}
            </span>
            <span className="muted mono" style={{ fontSize: '0.82rem' }}>
              {new Date(session.timestamp).toLocaleString('zh-TW')}
            </span>
          </div>

          <div className="archetype-header">
            <span className="archetype-emoji">{session.archetype.badge}</span>
            <div>
              <div
                className="mono"
                style={{
                  color: session.archetype.color,
                  fontSize: '0.8rem',
                  letterSpacing: '0.12em',
                }}
              >
                {session.archetype.enTitle}
              </div>
              <h1 style={{ margin: 0 }}>{session.archetype.title}</h1>
            </div>
          </div>

          <p className="archetype-desc">{session.archetype.description}</p>

          <div className="tag-list">
            {session.archetype.strengths.map((s) => (
              <span key={s} className="strength-tag">
                {s}
              </span>
            ))}
          </div>

          <div className="rec-games">
            <span className="muted">推薦適配遊戲：</span>
            <strong>{session.archetype.recommendedGames.join(' · ')}</strong>
          </div>

          {session.anyFlagged && (
            <div className="hint-strip warning" style={{ marginTop: 14 }}>
              <ShieldAlert size={15} /> 本次測評中有項目觸發防作弊異常標記，該項目已不計入綜合評分。
            </div>
          )}

          <div className="report-actions">
            <button className="btn-primary" onClick={handleCopyShare}>
              {copied ? <Check size={16} /> : <Share2 size={16} />}
              {copied ? '已複製戰績文字！' : '複製分享戰績'}
            </button>
            <button className="btn-secondary" onClick={onGoPractice}>
              <Dumbbell size={16} /> 針對弱項練習
            </button>
            <button className="btn-ghost" onClick={onRetryOfficial}>
              <RotateCcw size={16} /> 重新測評
            </button>
            <button className="btn-ghost" onClick={onBackHome}>
              回首頁
            </button>
          </div>
        </div>

        <div className="report-hero-right">
          <div className="total-score-card">
            <div className="rank-badge" data-rank={session.rank}>
              {session.rank}
            </div>
            <div>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                加權綜合天賦分
              </div>
              <div className="mono total-score-num">
                {session.totalScore}
                <span className="muted" style={{ fontSize: '1rem' }}>
                  /100
                </span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--cyan)' }}>
                {getRankLabel(session.rank)}
              </div>
            </div>
          </div>

          <RadarChart results={session.results} size={330} />
        </div>
      </div>

      <div className="panel breakdown-panel">
        <h3>七維能力詳細數據報告</h3>
        <div className="breakdown-grid">
          {DIMENSIONS.map((dim) => {
            const res = session.results[dim.id];
            return (
              <div key={dim.id} className="breakdown-card">
                <div className="breakdown-top">
                  <div>
                    <div className="breakdown-name">
                      <span
                        className="dot"
                        style={{ background: dim.color }}
                      />
                      {dim.name}
                    </div>
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      權重 {Math.round(dim.weight * 100)}% ·{' '}
                      {dim.category === 'basic' ? '基礎操作' : '進階認知'}
                    </div>
                  </div>
                  <div
                    className="mono breakdown-score"
                    style={{ color: dim.color }}
                  >
                    {res ? res.score : '--'}
                  </div>
                </div>

                <div className="mini-bar-track">
                  <div
                    className="mini-bar-fill"
                    style={{
                      width: `${res ? res.score : 0}%`,
                      background: dim.color,
                    }}
                  />
                </div>

                {res ? (
                  <div className="breakdown-metrics">
                    {Object.entries(res.metrics).map(([k, v]) => (
                      <div key={k} className="metric-row">
                        <span className="muted">{k}</span>
                        <span className="mono">{v}</span>
                      </div>
                    ))}
                    {res.antiCheat.flagged && (
                      <div className="anticheat-note">
                        <ShieldAlert size={13} /> {res.antiCheat.reason}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    尚未完成此項測試
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
