import React, { useEffect, useRef, useState } from 'react';
import { TestComponentProps } from '../types';
import { scoreMultitasking } from '../engine/scoring';
import { sound } from '../engine/sound';
import {
  drawTacticalCrosshair,
  getCrosshairHex,
  getSavedCrosshairColor,
} from '../engine/crosshair';
import { Radar, RotateCcw, BellRing } from 'lucide-react';

type Phase = 'idle' | 'running' | 'finished';

export const MultitaskingTest: React.FC<TestComponentProps> = ({
  mode,
  device,
  onComplete,
  onExit,
}) => {
  const [durationSec, setDurationSec] = useState(25);
  const [phase, setPhase] = useState<Phase>('idle');
  const [timeLeft, setTimeLeft] = useState(25);
  const [live, setLive] = useState({
    trackPct: 0,
    spotted: 0,
    totalPings: 0,
    falsePings: 0,
  });
  const [minimapDot, setMinimapDot] = useState<{ x: number; y: number } | null>(
    null
  );
  const [pingFeedback, setPingFeedback] = useState<'hit' | 'miss' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);

  const effDuration = mode === 'official' ? 25 : durationSec;

  const simRef = useRef({
    phase: 'idle' as Phase,
    startTime: 0,
    durationMs: 25000,
    lastFrame: 0,
    // Main tracking orb
    orbX: 240,
    orbY: 180,
    orbVx: 165,
    orbVy: 120,
    orbR: device === 'mobile' ? 38 : 32,
    cursorX: -999,
    cursorY: -999,
    framesTotal: 0,
    framesOn: 0,
    dirTimer: 0,
    // Minimap ping state
    activePingAt: 0, // 0 if none active
    pingWindowMs: 1650,
    nextPingAt: 0,
    totalPings: 0,
    spotted: 0,
    falsePings: 0,
    pingRts: [] as number[],
  });

  useEffect(() => {
    simRef.current.durationMs = effDuration * 1000;
    if (phase === 'idle') setTimeLeft(effDuration);
  }, [effDuration, phase]);

  useEffect(() => {
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const triggerPingResponse = () => {
    const s = simRef.current;
    if (s.phase !== 'running') return;
    const now = performance.now();

    if (s.activePingAt > 0) {
      const rt = Math.round(now - s.activePingAt);
      s.pingRts.push(rt);
      s.spotted++;
      s.activePingAt = 0;
      setMinimapDot(null);
      setPingFeedback('hit');
      sound.playHit(1.25);
      window.setTimeout(() => setPingFeedback(null), 260);
    } else {
      s.falsePings++;
      setPingFeedback('miss');
      sound.playMiss();
      window.setTimeout(() => setPingFeedback(null), 260);
    }

    setLive({
      trackPct:
        s.framesTotal > 0 ? Math.round((s.framesOn / s.framesTotal) * 100) : 0,
      spotted: s.spotted,
      totalPings: s.totalPings,
      falsePings: s.falsePings,
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (simRef.current.phase !== 'running') return;
      if (e.repeat) return;
      e.preventDefault();
      triggerPingResponse();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const finishTest = () => {
    cancelAnimationFrame(rafRef.current);
    const s = simRef.current;
    s.phase = 'finished';
    setPhase('finished');
    setMinimapDot(null);

    const trackPct =
      s.framesTotal > 0 ? Math.round((s.framesOn / s.framesTotal) * 100) : 0;
    const rawDetectPct =
      s.totalPings > 0 ? Math.round((s.spotted / s.totalPings) * 100) : 100;
    const penaltyPct = Math.max(0, rawDetectPct - s.falsePings * 8);
    const avgMapRt =
      s.pingRts.length > 0
        ? Math.round(s.pingRts.reduce((a, b) => a + b, 0) / s.pingRts.length)
        : 1200;

    const score = scoreMultitasking(trackPct, penaltyPct, avgMapRt, device);
    sound.playComplete();

    onComplete({
      dimension: 'multitasking',
      score,
      rawSummary: `跟槍 ${trackPct}% · 偵測 ${s.spotted}/${s.totalPings}`,
      metrics: {
        '主畫面跟槍率': `${trackPct}%`,
        '小地圖偵測率': `${rawDetectPct}% (${s.spotted}/${s.totalPings})`,
        '小地圖平均反應': `${avgMapRt} ms`,
        '誤報次數': s.falsePings,
      },
      antiCheat: { flagged: false },
      mode,
      device,
      timestamp: Date.now(),
    });
  };

  const startTest = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width));
    canvas.height = Math.max(320, Math.floor(rect.height));

    const s = simRef.current;
    const now = performance.now();
    s.phase = 'running';
    s.startTime = now;
    s.durationMs = effDuration * 1000;
    s.lastFrame = now;
    s.orbX = canvas.width * 0.45;
    s.orbY = canvas.height * 0.5;
    s.orbVx = 160;
    s.orbVy = 115;
    s.framesTotal = 0;
    s.framesOn = 0;
    s.dirTimer = 0;
    s.activePingAt = 0;
    s.nextPingAt = now + 2200 + Math.random() * 1400;
    s.totalPings = 0;
    s.spotted = 0;
    s.falsePings = 0;
    s.pingRts = [];

    setMinimapDot(null);
    setLive({ trackPct: 0, spotted: 0, totalPings: 0, falsePings: 0 });
    setPhase('running');

    const tick = (t: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dt = Math.min(0.05, (t - s.lastFrame) / 1000);
      s.lastFrame = t;
      const w = canvas.width;
      const h = canvas.height;

      // Clear & tactical grid
      ctx.fillStyle = '#090D16';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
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

      const elapsed = t - s.startTime;
      const remain = Math.max(0, (s.durationMs - elapsed) / 1000);
      setTimeLeft(Number(remain.toFixed(1)));

      // Move orb
      s.dirTimer += dt;
      if (s.dirTimer > 1.25) {
        s.dirTimer = 0;
        const speed = device === 'mobile' ? 155 : 195;
        const angle = Math.random() * Math.PI * 2;
        s.orbVx = Math.cos(angle) * speed;
        s.orbVy = Math.sin(angle) * speed;
      }

      s.orbX += s.orbVx * dt;
      s.orbY += s.orbVy * dt;

      const pad = s.orbR + 18;
      if (s.orbX < pad) {
        s.orbX = pad;
        s.orbVx = Math.abs(s.orbVx);
      } else if (s.orbX > w - pad) {
        s.orbX = w - pad;
        s.orbVx = -Math.abs(s.orbVx);
      }
      if (s.orbY < pad) {
        s.orbY = pad;
        s.orbVy = Math.abs(s.orbVy);
      } else if (s.orbY > h - pad) {
        s.orbY = h - pad;
        s.orbVy = -Math.abs(s.orbVy);
      }

      const onTarget = Math.hypot(s.cursorX - s.orbX, s.cursorY - s.orbY) <= s.orbR;
      s.framesTotal++;
      if (onTarget) s.framesOn++;

      // Draw tracking orb
      ctx.beginPath();
      ctx.arc(s.orbX, s.orbY, s.orbR, 0, Math.PI * 2);
      ctx.fillStyle = onTarget
        ? 'rgba(57, 255, 20, 0.24)'
        : 'rgba(56, 189, 248, 0.14)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = onTarget ? '#39FF14' : '#38BDF8';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(s.orbX, s.orbY, 5, 0, Math.PI * 2);
      ctx.fillStyle = onTarget ? '#39FF14' : '#38BDF8';
      ctx.fill();

      drawTacticalCrosshair(
        ctx,
        s.cursorX,
        s.cursorY,
        getCrosshairHex(getSavedCrosshairColor()),
        false
      );

      // Minimap ping lifecycle
      if (s.activePingAt === 0 && t >= s.nextPingAt && remain > 1.8) {
        s.activePingAt = t;
        s.totalPings++;
        setMinimapDot({
          x: 16 + Math.random() * 68,
          y: 16 + Math.random() * 68,
        });
        sound.playAlert();
      } else if (s.activePingAt > 0 && t - s.activePingAt > s.pingWindowMs) {
        // Missed ping
        s.activePingAt = 0;
        s.nextPingAt = t + 2000 + Math.random() * 2200;
        setMinimapDot(null);
      } else if (s.activePingAt === 0 && s.nextPingAt < t) {
        s.nextPingAt = t + 2000 + Math.random() * 2200;
      }

      if (s.framesTotal % 8 === 0) {
        setLive({
          trackPct: Math.round((s.framesOn / s.framesTotal) * 100),
          spotted: s.spotted,
          totalPings: s.totalPings,
          falsePings: s.falsePings,
        });
      }

      if (elapsed >= s.durationMs) {
        finishTest();
        return;
      }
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

  const resetTest = () => {
    cancelAnimationFrame(rafRef.current);
    simRef.current.phase = 'idle';
    setMinimapDot(null);
    setPhase('idle');
    setTimeLeft(effDuration);
  };

  return (
    <div className="test-shell">
      <div className="test-header">
        <div className="test-title-group">
          <span className="badge badge-sky">
            <Radar size={14} /> 多線視野 MULTITASKING
          </span>
          <span className="mode-pill">
            {mode === 'official' ? '正式測評 (25秒)' : '自由練習'}
          </span>
        </div>

        <div className="test-controls">
          {mode === 'practice' && phase === 'idle' && (
            <div className="seg-control">
              {[20, 35].map((d) => (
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
          <div className="telemetry-chip">
            剩餘 <strong className="mono text-sky">{timeLeft.toFixed(1)}s</strong>
          </div>
          <div className="telemetry-chip">
            跟槍 <strong className="mono text-green">{live.trackPct}%</strong>
          </div>
          <div className="telemetry-chip">
            小地圖 <strong className="mono">{live.spotted}/{live.totalPings}</strong>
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

      <div className="canvas-stage">
        <canvas
          ref={canvasRef}
          className={`aim-canvas ${phase === 'running' ? 'hide-os-cursor' : ''}`}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
          onPointerLeave={() => {
            simRef.current.cursorX = -999;
            simRef.current.cursorY = -999;
          }}
        />

        {/* Corner Minimap */}
        <div
          className={`minimap-box ${
            pingFeedback === 'hit'
              ? 'ping-hit'
              : pingFeedback === 'miss'
              ? 'ping-miss'
              : ''
          }`}
          onPointerDown={(e) => {
            e.stopPropagation();
            triggerPingResponse();
          }}
        >
          <div className="minimap-label">MINIMAP</div>
          <div className="minimap-grid">
            <div className="minimap-lane lane-1" />
            <div className="minimap-lane lane-2" />
            {minimapDot && (
              <div
                className="minimap-enemy-dot"
                style={{ left: `${minimapDot.x}%`, top: `${minimapDot.y}%` }}
              />
            )}
          </div>
          <div className="minimap-hint">
            {device === 'mobile' ? '點此通報紅點' : '見紅點按 [SPACE]'}
          </div>
        </div>

        {device === 'mobile' && phase === 'running' && (
          <button
            className="mobile-ping-btn"
            onPointerDown={(e) => {
              e.stopPropagation();
              triggerPingResponse();
            }}
          >
            <BellRing size={18} /> 發現紅點！
          </button>
        )}

        {phase === 'idle' && (
          <div className="stage-overlay">
            <Radar size={48} className="text-sky" />
            <h2>多線操作與小地圖視野</h2>
            <p className="muted">
              模擬 MOBA / RTS「邊對線邊看小地圖」：請將游標持續貼合主畫面移動圓圈，
              同時餘光注意右下角<strong>小地圖</strong>，一旦閃現<strong className="text-danger">紅點</strong>立刻按下{' '}
              <strong>空白鍵 (Space)</strong>（手機可直接點擊小地圖或警報鈕）！
            </p>
            <button className="btn-primary" onClick={startTest}>
              開始多線測試
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
