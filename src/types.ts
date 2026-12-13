export type DimensionId =
  | 'reaction'
  | 'aim'
  | 'speed'
  | 'combo'
  | 'multitasking'
  | 'clutch'
  | 'cognition';

export type TestMode = 'official' | 'practice';
export type DeviceType = 'pc' | 'mobile';

export interface DimensionMeta {
  id: DimensionId;
  name: string;
  enName: string;
  category: 'basic' | 'advanced';
  weight: number; // Sum to 1.0
  shortDesc: string;
  officialDuration: string;
  color: string;
}

export interface AntiCheatFlag {
  flagged: boolean;
  reason?: string;
  severity?: 'warning' | 'disqualified';
}

export interface DimensionResult {
  dimension: DimensionId;
  score: number; // 0-100 standardized
  rawSummary: string; // Human-readable key metric e.g. "198 ms"
  metrics: Record<string, number | string>;
  antiCheat: AntiCheatFlag;
  mode: TestMode;
  device: DeviceType;
  timestamp: number;
}

export interface QuestionnaireAnswers {
  preferredGenre: 'fps' | 'moba' | 'fighting' | 'strategy';
  teamRole: 'entry' | 'carry' | 'igl' | 'clutch';
  pressureStyle: 'aggressive' | 'calm' | 'adaptive';
}

export interface PlayerArchetype {
  id: string;
  title: string;
  enTitle: string;
  badge: string;
  description: string;
  strengths: string[];
  recommendedGames: string[];
  color: string;
}

export interface SessionRecord {
  id: string;
  timestamp: number;
  device: DeviceType;
  totalScore: number;
  rank: 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';
  archetype: PlayerArchetype;
  questionnaire?: QuestionnaireAnswers;
  results: Partial<Record<DimensionId, DimensionResult>>;
  anyFlagged: boolean;
}

export interface PracticeRecord {
  id: string;
  dimension: DimensionId;
  timestamp: number;
  device: DeviceType;
  score: number;
  rawSummary: string;
  metrics: Record<string, number | string>;
  antiCheat: AntiCheatFlag;
}

export interface TestComponentProps {
  mode: TestMode;
  device: DeviceType;
  onComplete: (result: DimensionResult) => void;
  onExit: () => void;
}
