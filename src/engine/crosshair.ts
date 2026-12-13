export type CrosshairColorId = 'green' | 'white' | 'cyan' | 'yellow';

export const CROSSHAIR_COLORS: { id: CrosshairColorId; label: string; hex: string }[] = [
  { id: 'green', label: '螢光綠', hex: '#00FF66' },
  { id: 'white', label: '純白', hex: '#FFFFFF' },
  { id: 'cyan', label: '電光青', hex: '#00E5FF' },
  { id: 'yellow', label: '亮黃', hex: '#FFE600' },
];

const STORAGE_KEY = 'apex_lab_crosshair_color';

export function getSavedCrosshairColor(): CrosshairColorId {
  try {
    const v = localStorage.getItem(STORAGE_KEY) as CrosshairColorId | null;
    if (v && CROSSHAIR_COLORS.some((c) => c.id === v)) return v;
  } catch {
    // ignore
  }
  return 'green';
}

export function saveCrosshairColor(id: CrosshairColorId): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // ignore
  }
}

export function getCrosshairHex(id: CrosshairColorId): string {
  return CROSSHAIR_COLORS.find((c) => c.id === id)?.hex ?? '#00FF66';
}

/**
 * Draws a crisp, high-visibility esports crosshair with black outline so it stands out
 * on both dark backgrounds and bright red/blue/green targets.
 */
export function drawTacticalCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colorHex: string,
  expanded = false
): void {
  if (x < -50 || y < -50) return;

  const gap = expanded ? 7 : 4.5;
  const len = 9;
  const thickness = 2.4;

  ctx.save();
  ctx.lineCap = 'square';

  const drawLines = (strokeStyle: string, lineWidth: number) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    // Top
    ctx.moveTo(x, y - gap);
    ctx.lineTo(x, y - gap - len);
    // Bottom
    ctx.moveTo(x, y + gap);
    ctx.lineTo(x, y + gap + len);
    // Left
    ctx.moveTo(x - gap, y);
    ctx.lineTo(x - gap - len, y);
    // Right
    ctx.moveTo(x + gap, y);
    ctx.lineTo(x + gap + len, y);
    ctx.stroke();
  };

  // Dark outline for contrast against any target color
  drawLines('rgba(0, 0, 0, 0.9)', thickness + 2.4);
  // Crisp bright inner reticle
  drawLines(colorHex, thickness);

  // Center dot with dark halo
  ctx.beginPath();
  ctx.arc(x, y, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = colorHex;
  ctx.fill();

  ctx.restore();
}
