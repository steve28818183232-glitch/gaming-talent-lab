import React, { useState } from 'react';
import { QuestionnaireAnswers } from '../types';
import { Sparkles, ArrowRight } from 'lucide-react';

interface QuestionnaireProps {
  onSubmit: (answers: QuestionnaireAnswers) => void;
  onCancel: () => void;
}

export const QuestionnaireModal: React.FC<QuestionnaireProps> = ({
  onSubmit,
  onCancel,
}) => {
  const [genre, setGenre] = useState<QuestionnaireAnswers['preferredGenre']>('fps');
  const [role, setRole] = useState<QuestionnaireAnswers['teamRole']>('entry');
  const [style, setStyle] = useState<QuestionnaireAnswers['pressureStyle']>('calm');

  return (
    <div className="panel questionnaire-card">
      <div className="section-eyebrow">
        <Sparkles size={15} className="text-cyan" /> 測前偏好問卷（3 題）
      </div>
      <h2>建立你的玩家基因檔案</h2>
      <p className="muted">
        測評結束後，系統將結合你的七維雷達圖與下方偏好，生成專屬電競稱號與遊戲定位建議。
      </p>

      <div className="q-group">
        <label>1. 你最常玩或最嚮往的競技遊戲類型？</label>
        <div className="q-options">
          {[
            { v: 'fps', label: 'FPS 射擊 (Valorant / CS2 / Apex)' },
            { v: 'moba', label: 'MOBA 對戰 (LoL / Dota 2)' },
            { v: 'fighting', label: '格鬥 / 音遊 (SF6 / osu!)' },
            { v: 'strategy', label: '即時戰略 / 自走棋 (SC2 / TFT)' },
          ].map((opt) => (
            <button
              key={opt.v}
              className={`q-opt ${genre === opt.v ? 'selected' : ''}`}
              onClick={() =>
                setGenre(opt.v as QuestionnaireAnswers['preferredGenre'])
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="q-group">
        <label>2. 在團隊中你最享受哪種高光時刻？</label>
        <div className="q-options">
          {[
            { v: 'entry', label: '⚡ 搶先開槍、瞬間破點撕開防線' },
            { v: 'carry', label: '🎯 精準狙殺、用極致準度主宰對局' },
            { v: 'igl', label: '🧭 掌握小地圖資訊、運籌帷幄指揮隊友' },
            { v: 'clutch', label: '🔥 隊友全倒後冷靜 1vN 翻盤收割' },
          ].map((opt) => (
            <button
              key={opt.v}
              className={`q-opt ${role === opt.v ? 'selected' : ''}`}
              onClick={() => setRole(opt.v as QuestionnaireAnswers['teamRole'])}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="q-group">
        <label>3. 面對賽點或殘局倒數時，你的操作傾向？</label>
        <div className="q-options cols-3">
          {[
            { v: 'aggressive', label: '主動出擊搶先手' },
            { v: 'calm', label: '極度冷靜等失誤' },
            { v: 'adaptive', label: '快速計算靈活應變' },
          ].map((opt) => (
            <button
              key={opt.v}
              className={`q-opt ${style === opt.v ? 'selected' : ''}`}
              onClick={() =>
                setStyle(opt.v as QuestionnaireAnswers['pressureStyle'])
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="q-actions">
        <button className="btn-ghost" onClick={onCancel}>
          返回首頁
        </button>
        <button
          className="btn-primary"
          onClick={() =>
            onSubmit({
              preferredGenre: genre,
              teamRole: role,
              pressureStyle: style,
            })
          }
        >
          開始完整 7 項正式測評 <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
