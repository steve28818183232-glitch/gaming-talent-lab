import React, { useEffect, useRef, useState } from 'react';
import { TestComponentProps } from '../types';
import { scoreAim } from '../engine/scoring';
import { sound } from '../engine/sound';
import {
  CROSSHAIR_COLORS,
  CrosshairColorId,
  drawTacticalCrosshair,
  getCrosshairHex,
  getSavedCrosshairColor,
  saveCrosshairColor,
} from '../engine/crosshair';
import { Crosshair, RotateCcw } from 'lucide-react';

type SubMode = 'combined' | 'flick' | 'tracking';
type Phase = 'idle' | 'flick' | 'transition' | 'tracking' | 'finished';

interface Target {
  id: number;
  x: number;
  y: number;
  maxR: number;
  r: number;
  bornAt: number;
  lifeMs: number;
}

interface Burst {
  x: number;
  y: number;
  color: string;
  bornAt: number;
}

export const AimTest: React.FC<TestComponentProps> = ({
  mode,
  device,
  onComplete,
  onExit,
}) => {
  const [subMode, setSubMode] = useState<SubMode>('combined');
  const [phase, setPhase] = useState<Phase>('idle');
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [crosshairColor, setCrosshairColor] = useState<CrosshairColorId>(() =>
    getSavedCrosshairColor()
  );
  const crosshairHexRef = useRef<string>(getCrosshairHex(getSavedCrosshairColor()));
  const [liveStats, setLiveStats] = useState({
    hits: 0,
    misses: 0,
    trackPct: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);

  // Mutable simulation state inside ref for 60fps zero-lag loop
  const simRef = useRef({
    phase: 'idle' as Phase,
    phaseStart: 0,
    phaseDurationMs: 20000,
    targets: [] as Target[],
    bursts: [] as Burst[],
    nextId: 1,
    hits: 0,
    misses: 0,
    expired: 0,
    hitRts: [] as number[],
    // Tracking state
    trackX: 300,
    trackY: 200,
    trackVx: 170,
    trackVy: 130,
    trackR: device === 'mobile' ? 36 : 30,
    cursorX: -999,
    cursorY: -999,
    pointerActive: false,
    trackFramesTotal: 0,
    trackFramesOn: 0,
    lastFrameTime: 0,
    dirChangeTimer: 0,
  });

  const activeSubMode: SubMode = mode === 'official' ? 'combined' : subMode;

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const spawnTarget = (w: number, h: number, now: number) => {
    const pad = 54;
    const maxR = device === 'mobile' ? 38 : 31;
    const x = pad + Math.random() * Math.max(40, w - pad * 2);
    const y = pad + Math.random() * Math.max(40, h - pad * 2);
    simRef.current.targets.push({
      id: simRef.current.nextId++,
      x,
      y,
      maxR,
      r: maxR,
      bornAt: now,
      lifeMs: device === 'mobile' ? 2100 : 1750,
    });
  };

  const finishAll = () => {
    cancelAnimationFrame(rafRef.current);
    const s = simRef.current;
    s.phase = 'finished';
    setPhase('finished');

    const totalShots = s.hits + s.misses + s.expired;
    const flickAcc =
      totalShots > 0 ? Math.round((s.hits / totalShots) * 100) : 0;
    const avgHitMs =
      s.hitRts.length > 0
        ? Math.round(s.hitRts.reduce((a, b) => a + b, 0) / s.hitRts.length)
        : 900;
    const trackPct =
      s.trackFramesTotal > 0
        ? Math.round((s.trackFramesOn / s.trackFramesTotal) * 100)
        : 0;

    // If practice single mode, substitute neutral baseline for unplayed half
    const effAcc = activeSubMode === 'tracking' ? 80 : flickAcc;
    const effMs = activeSubMode === 'tracking' ? 500 : avgHitMs;
    const effHits = activeSubMode === 'tracking' ? 24 : s.hits;
    const effTrack = activeSubMode === 'flick' ? 68 : trackPct;

    const score = scoreAim(effAcc, effMs, effHits, effTrack, device);
    sound.playComplete();

    const metrics: Record<string, number | string> = {};
    if (activeSubMode !== 'tracking') {
      metrics['甩槍命中'] = `${s.hits} 次`;
      metrics['甩槍命中率'] = `${flickAcc}%`;
      metrics['平均擊殺耗時'] = `${avgHitMs} ms`;
    }
    if (activeSubMode !== 'flick') {
      metrics['跟槍準星貼合率'] = `${trackPct}%`;
    }

    onComplete({
      dimension: 'aim',
      score,
      rawSummary:
        activeSubMode === 'tracking'
          ? `跟槍 ${trackPct}%`
          : activeSubMode === 'flick'
          ? `${flickAcc}% · ${avgHitMs}ms`
          : `命中 ${flickAcc}% / 跟槍 ${trackPct}%`,
      metrics,
      antiCheat: { flagged: false },
      mode,
      device,
      timestamp: Date.now(),
    });
  };

  const startLoop = (initialPhase: 'flick' | 'tracking') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width));
    canvas.height = Math.max(320, Math.floor(rect.height));

    const s = simRef.current;
    const now = performance.now();
    s.phase = initialPhase;
    s.phaseStart = now;
    s.phaseDurationMs = initialPhase === 'flick' ? 20000 : 12000;
    s.targets = [];
    s.bursts = [];
    s.hits = 0;
    s.misses = 0;
    s.expired = 0;
    s.hitRts = [];
    s.trackX = canvas.width / 2;
    s.trackY = canvas.height / 2;
    s.trackVx = 175;
    s.trackVy = 125;
    s.trackFramesTotal = 0;
    s.trackFramesOn = 0;
    s.lastFrameTime = now;
    s.dirChangeTimer = 0;

    if (initialPhase === 'flick') {
      spawnTarget(canvas.width, canvas.height, now);
      spawnTarget(canvas.width, canvas.height, now);
    }

    setPhase(initialPhase);
    setLiveStats({ hits: 0, misses: 0, trackPct: 0 });

    const tick = (t: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dt = Math.min(0.05, (t - s.lastFrameTime) / 1000);
      s.lastFrameTime = t;
      const w = canvas.width;
      const h = canvas.height;

      // Background + tactical grid
      ctx.fillStyle = '#090D16';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.05)';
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

      const elapsed = t - s.phaseStart;
      const remain = Math.max(0, (s.phaseDurationMs - elapsed) / 1000);
      setTimeLeft(Number(remain.toFixed(1)));

      if (s.phase === 'flick') {
        // Update shrinking targets
        const alive: Target[] = [];
        for (const tg of s.targets) {
          const age = t - tg.bornAt;
          const progress = age / tg.lifeMs;
          if (progress >= 1) {
            s.expired++;
          } else {
            // Smooth shrink from 100% -> 35%
            tg.r = tg.maxR * (1 - progress * 0.65);
            alive.push(tg);
          }
        }
        s.targets = alive;
        while (s.targets.length < 2) {
          spawnTarget(w, h, t);
        }

        // Draw targets
        for (const tg of s.targets) {
          const ageRatio = (t - tg.bornAt) / tg.lifeMs;
          // Outer ring
          ctx.beginPath();
          ctx.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 42, 95, 0.22)';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#FF2A5F';
          ctx.stroke();

          // Inner bullseye
          ctx.beginPath();
          ctx.arc(tg.x, tg.y, tg.r * 0.42, 0, Math.PI * 2);
          ctx.fillStyle = '#FF2A5F';
          ctx.fill();

          // Life arc
          ctx.beginPath();
          ctx.arc(
            tg.x,
            tg.y,
            tg.r + 5,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * (1 - ageRatio)
          );
          ctx.strokeStyle = 'rgba(0, 240, 255, 0.75)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        if (elapsed >= s.phaseDurationMs) {
          if (activeSubMode === 'combined') {
            s.phase = 'transition';
            s.phaseStart = t;
            s.phaseDurationMs = 2000;
            setPhase('transition');
          } else {
            finishAll();
            return;
          }
        }
      } else if (s.phase === 'transition') {
        ctx.fillStyle = '#00F0FF';
        ctx.font = '700 22px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('第二階段：跟槍追蹤 (TRACKING)', w / 2, h / 2 - 10);
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 15px "Noto Sans TC", sans-serif';
        ctx.fillText('將準星持續保持在移動的圓圈內！', w / 2, h / 2 + 22);

        if (elapsed >= s.phaseDurationMs) {
          s.phase = 'tracking';
          s.phaseStart = t;
          s.phaseDurationMs = 12000;
          s.trackX = w / 2;
          s.trackY = h / 2;
          setPhase('tracking');
        }
      } else if (s.phase === 'tracking') {
        // Organic smooth direction changes
        s.dirChangeTimer += dt;
        if (s.dirChangeTimer > 1.1) {
          s.dirChangeTimer = 0;
          const speed = device === 'mobile' ? 175 : 225;
          const angle = Math.random() * Math.PI * 2;
          s.trackVx = Math.cos(angle) * speed;
          s.trackVy = Math.sin(angle) * speed;
        }

        s.trackX += s.trackVx * dt;
        s.trackY += s.trackVy * dt;

        const pad = s.trackR + 14;
        if (s.trackX < pad) {
          s.trackX = pad;
          s.trackVx = Math.abs(s.trackVx);
        } else if (s.trackX > w - pad) {
          s.trackX = w - pad;
          s.trackVx = -Math.abs(s.trackVx);
        }
        if (s.trackY < pad) {
          s.trackY = pad;
          s.trackVy = Math.abs(s.trackVy);
        } else if (s.trackY > h - pad) {
          s.trackY = h - pad;
          s.trackVy = -Math.abs(s.trackVy);
        }

        const dx = s.cursorX - s.trackX;
        const dy = s.cursorY - s.trackY;
        const onTarget = Math.hypot(dx, dy) <= s.trackR;

        s.trackFramesTotal++;
        if (onTarget) s.trackFramesOn++;
        const pct = Math.round((s.trackFramesOn / s.trackFramesTotal) * 100);
        if (s.trackFramesTotal % 6 === 0) {
          setLiveStats((prev) => ({ ...prev, trackPct: pct }));
        }

        // Draw tracking orb
        ctx.beginPath();
        ctx.arc(s.trackX, s.trackY, s.trackR, 0, Math.PI * 2);
        ctx.fillStyle = onTarget
          ? 'rgba(57, 255, 20, 0.28)'
          : 'rgba(0, 240, 255, 0.14)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = onTarget ? '#39FF14' : '#00F0FF';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(s.trackX, s.trackY, 5, 0, Math.PI * 2);
        ctx.fillStyle = onTarget ? '#39FF14' : '#00F0FF';
        ctx.fill();

        if (elapsed >= s.phaseDurationMs) {
          finishAll();
          return;
        }
      }

      // Draw hit/miss bursts
      s.bursts = s.bursts.filter((b) => t - b.bornAt < 260);
      for (const b of s.bursts) {
        const p = (t - b.bornAt) / 260;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 8 + p * 26, 0, Math.PI * 2);
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = 1 - p;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // High-visibility custom tactical crosshair
      drawTacticalCrosshair(
        ctx,
        s.cursorX,
        s.cursorY,
        crosshairHexRef.current,
        s.bursts.some((b) => t - b.bornAt < 90)
      );

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    simRef.current.cursorX = pt.x;
    simRef.current.cursorY = pt.y;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pt = getCanvasPoint(e);
    const s = simRef.current;
    s.cursorX = pt.x;
    s.cursorY = pt.y;

    if (s.phase !== 'flick') return;

    let hitIdx = -1;
    for (let i = s.targets.length - 1; i >= 0; i--) {
      const tg = s.targets[i];
      if (Math.hypot(pt.x - tg.x, pt.y - tg.y) <= tg.r + 4) {
        hitIdx = i;
        break;
      }
    }

    const now = performance.now();
    if (hitIdx >= 0) {
      const tg = s.targets[hitIdx];
      s.hitRts.push(now - tg.bornAt);
      s.targets.splice(hitIdx, 1);
      s.hits++;
      s.bursts.push({ x: pt.x, y: pt.y, color: '#39FF14', bornAt: now });
      sound.playHit(1 + Math.min(0.4, s.hits * 0.012));
    } else {
      s.misses++;
      s.bursts.push({ x: pt.x, y: pt.y, color: '#FF2A5F', bornAt: now });
      sound.playMiss();
    }

    setLiveStats((prev) => ({ ...prev, hits: s.hits, misses: s.misses }));
  };

  const resetTest = () => {
    cancelAnimationFrame(rafRef.current);
    simRef.current.phase = 'idle';
    setPhase('idle');
  };

  return (
    <div className="test-shell">
      <div className="test-header">
        <div className="test-title-group">
          <span className="badge badge-cyan">
            <Crosshair size={14} /> 瞄準與準度 AIM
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
                className={subMode === 'flick' ? 'active' : ''}
                onClick={() => setSubMode('flick')}
              >
                純甩槍
              </button>
              <button
                className={subMode === 'tracking' ? 'active' : ''}
                onClick={() => setSubMode('tracking')}
              >
                純跟槍
              </button>
            </div>
          )}
          {phase !== 'idle' && (
            <>
              <div className="telemetry-chip">
                剩餘 <strong className="mono text-cyan">{timeLeft.toFixed(1)}s</strong>
              </div>
              {phase === 'flick' && (
                <div className="telemetry-chip">
                  命中 <strong className="mono text-green">{liveStats.hits}</strong> / 失誤{' '}
                  <strong className="mono text-danger">{liveStats.misses}</strong>
                </div>
              )}
              {phase === 'tracking' && (
                <div className="telemetry-chip">
                  貼合率 <strong className="mono text-green">{liveStats.trackPct}%</strong>
                </div>
              )}
            </>
          )}
          <div className="crosshair-picker" title="切換準星顏色">
            <span className="muted" style={{ fontSize: '0.75rem' }}>準星</span>
            {CROSSHAIR_COLORS.map((c) => (
              <button
                key={c.id}
                className={`ch-dot ${crosshairColor === c.id ? 'active' : ''}`}
                style={{ background: c.hex }}
                aria-label={c.label}
                onClick={() => {
                  setCrosshairColor(c.id);
                  crosshairHexRef.current = c.hex;
                  saveCrosshairColor(c.id);
                }}
              />
            ))}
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
          className={`aim-canvas ${phase !== 'idle' ? 'hide-os-cursor' : ''}`}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={() => {
            simRef.current.cursorX = -999;
            simRef.current.cursorY = -999;
          }}
        />

        {phase === 'idle' && (
          <div className="stage-overlay">
            <Crosshair size={48} className="text-cyan" />
            <h2>瞄準與準度測試</h2>
            <p className="muted">
              {activeSubMode === 'combined'
                ? '第一階段 20 秒「甩槍打靶」（點擊縮小中的紅靶，避免亂點），第二階段 12 秒「跟槍追蹤」（準星持續停在移動圓圈內）。'
                : activeSubMode === 'flick'
                ? '20 秒極限甩槍打靶：同時兼顧命中率與擊殺速度。'
                : '12 秒移動目標跟槍追蹤：將滑鼠或手指持續貼合在移動圓圈內。'}
            </p>
            <button
              className="btn-primary"
              onClick={() =>
                startLoop(activeSubMode === 'tracking' ? 'tracking' : 'flick')
              }
            >
              開始瞄準測試
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
