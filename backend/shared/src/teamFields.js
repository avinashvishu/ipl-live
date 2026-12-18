/**
 * The team fields users can follow and admins can edit.
 * Shared between team-service (validation), notification-service (diffing) and the UI.
 */
export const TEAM_FIELDS = [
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

export const TEAM_FIELD_KEYS = TEAM_FIELDS.map((f) => f.key);
export const FIELD_LABEL = Object.fromEntries(TEAM_FIELDS.map((f) => [f.key, f.label]));
