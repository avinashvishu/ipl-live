export type Role = 'user' | 'admin';

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  createdAt?: string;
  lastLoginAt?: string;
}

export type TeamFieldKey = 'name' | 'short' | 'captain' | 'headCoach' | 'homeGround' | 'titles' | 'wins' | 'losses' | 'points';

export interface TeamField {
  key: TeamFieldKey;
  label: string;
  type: 'string' | 'number';
}

export interface Team {
  id: string;
  name: string;
  short: string;
  captain: string;
  headCoach: string;
  homeGround: string;
  titles: number;
  wins: number;
  losses: number;
  points: number;
  color: string;
  updatedAt: string;
}

export interface Subscription {
  id: string;
  teamId: string;
  teamShort: string;
  teamName: string;
  fields: TeamFieldKey[];
  everything: boolean;
  notificationCount: number;
  unreadCount: number;
}

export interface Change {
  field: TeamFieldKey;
  label: string;
  value: string | number;
  previous?: string | number;
}

export interface AppNotification {
  id: string;
  teamId: string;
  teamShort: string;
  teamName: string;
  title: string;
  changes: Change[];
  read: boolean;
  createdAt: string;
}

export interface Batter {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  onStrike: boolean;
}

export interface Scorecard {
  id: string;
  status: 'live' | 'innings-break' | 'completed';
  title: string;
  innings: number;
  battingTeam: { short: string; name: string };
  bowlingTeam: { short: string; name: string };
  runs: number;
  wickets: number;
  overs: string;
  totalOvers: number;
  runRate: number;
  target: number | null;
  runsNeeded: number | null;
  ballsLeft: number;
  requiredRunRate: number | null;
  firstInnings: { team: string; runs: number; wickets: number; overs: string } | null;
  batters: Batter[];
  bowler: { name: string; overs: string; runs: number; wickets: number; economy: number } | null;
  thisOver: string[];
  thisOverRuns: number;
  overNumber: number;
  lastEvent: string;
  result: string;
  updatedAt: string;
}

export const TEAM_FIELDS: TeamField[] = [
  { key: 'name', label: 'Name', type: 'string' },
  { key: 'short', label: 'Short name', type: 'string' },
  { key: 'captain', label: 'Captain', type: 'string' },
  { key: 'headCoach', label: 'Head coach', type: 'string' },
  { key: 'homeGround', label: 'Home ground', type: 'string' },
  { key: 'titles', label: 'Titles', type: 'number' },
  { key: 'wins', label: 'Wins', type: 'number' },
  { key: 'losses', label: 'Losses', type: 'number' },
  { key: 'points', label: 'Points', type: 'number' },
];

/** The fields offered as "Notify me about" chips on the dashboard (as in the design). */
export const FOLLOWABLE_FIELDS = TEAM_FIELDS.filter((f) => f.key !== 'name' && f.key !== 'short');
