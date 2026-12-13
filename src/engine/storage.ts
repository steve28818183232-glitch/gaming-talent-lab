import { DimensionId, PracticeRecord, SessionRecord } from '../types';

const SESSIONS_KEY = 'apex_lab_sessions_v1';
const PRACTICE_KEY = 'apex_lab_practice_v1';

export function loadSessions(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSession(record: SessionRecord): SessionRecord[] {
  const existing = loadSessions();
  const updated = [record, ...existing].slice(0, 50);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota error
  }
  return updated;
}

export function loadPracticeRecords(): PracticeRecord[] {
  try {
    const raw = localStorage.getItem(PRACTICE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePracticeRecord(record: PracticeRecord): PracticeRecord[] {
  const existing = loadPracticeRecords();
  const updated = [record, ...existing].slice(0, 120);
  try {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function clearAllRecords(): void {
  try {
    localStorage.removeItem(SESSIONS_KEY);
    localStorage.removeItem(PRACTICE_KEY);
  } catch {
    // ignore
  }
}

export function getBestScoresByDimension(
  sessions: SessionRecord[],
  practice: PracticeRecord[]
): Record<DimensionId, { official: number | null; practice: number | null }> {
  const dims: DimensionId[] = [
    'reaction',
    'aim',
    'speed',
    'combo',
    'multitasking',
    'clutch',
    'cognition',
  ];

  const out = {} as Record<
    DimensionId,
    { official: number | null; practice: number | null }
  >;

  for (const d of dims) {
    let bestOff: number | null = null;
    for (const s of sessions) {
      const r = s.results[d];
      if (r && r.antiCheat.severity !== 'disqualified') {
        if (bestOff === null || r.score > bestOff) bestOff = r.score;
      }
    }
    let bestPrac: number | null = null;
    for (const p of practice) {
      if (p.dimension === d && p.antiCheat.severity !== 'disqualified') {
        if (bestPrac === null || p.score > bestPrac) bestPrac = p.score;
      }
    }
    out[d] = { official: bestOff, practice: bestPrac };
  }

  return out;
}
