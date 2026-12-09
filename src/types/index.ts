export interface HoleInfo {
  /** 1-based hole number */
  number: number;
  par: number;
  /** Stroke index 1..18 — 1 is the hardest hole */
  strokeIndex: number;
}

export interface Tee {
  id: string;
  /** e.g. Blue, White, Red */
  name: string;
  /** Swatch colour used in the UI */
  color: string;
  courseRating: number;
  slopeRating: number;
  /**
   * Par from this tee, when it differs from the course's hole card (e.g. a
   * women's tee where a par 4 plays as a par 5). Used for the playing handicap.
   * Missing means the tee plays to the card's par.
   */
  par?: number;
}

/** Where an imported course came from, so the app can credit and link the source. */
export interface CourseSource {
  provider: 'golfcore';
  slug: string;
  /** Public page for the course, shown as the attribution link */
  url: string;
}

export interface Course {
  id: string;
  name: string;
  holes: HoleInfo[];
  tees: Tee[];
  /** Set when the course was imported from an online course database */
  source?: CourseSource;
}

export interface Player {
  id: string;
  name: string;
  handicapIndex: number;
}

export type GameType = 'none' | 'matchPlay' | 'bestBall' | 'wolf' | 'sixes';

export type TeamId = 'A' | 'B';

export interface RoundPlayer {
  playerId: string;
  name: string;
  handicapIndex: number;
  /** Course/playing handicap computed for this round */
  playingHandicap: number;
  /** Set for Best Ball (2 v 2) and Match Play (1 v 1: one player per side) */
  team?: TeamId;
  /**
   * The tee this player plays from. Missing on rounds saved before per-player
   * tees existed — fall back to the round's tee (see `playerTee` in lib/golf).
   */
  teeId?: string;
  teeName?: string;
  teeColor?: string;
}

export interface Round {
  id: string;
  /** ISO date string */
  startedAt: string;
  courseId: string;
  courseName: string;
  /** Default tee for the round; individual players may play from other tees */
  teeId: string;
  teeName: string;
  teeColor: string;
  /** Snapshot of the course holes at the time the round started */
  holes: HoleInfo[];
  players: RoundPlayer[];
  game: GameType;
  /** Best Ball option: settle drawn holes on the second player's score */
  secondPlayerTiebreaker: boolean;
  /** playerId -> gross strokes per hole (null = not entered yet) */
  strokes: Record<string, (number | null)[]>;
  /** playerId -> manually awarded game points per hole (Wolf / Sixes) */
  gamePoints: Record<string, (number | null)[]>;
  finished: boolean;
}

export const GAME_LABELS: Record<GameType, string> = {
  none: 'Strokes & Stableford',
  matchPlay: 'Match Play',
  bestBall: 'Best Ball',
  wolf: 'Wolf',
  sixes: 'Sixes',
};
