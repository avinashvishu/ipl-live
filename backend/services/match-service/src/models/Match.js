import mongoose from 'mongoose';

const { Mixed } = mongoose.Schema.Types;

/**
 * Live match state. The simulator writes one ball at a time with partial $set updates;
 * match-service watches this collection and pushes each change over /ws/live.
 */
const matchSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['live', 'innings-break', 'completed'], default: 'live', index: true },
    teamA: { short: String, name: String },
    teamB: { short: String, name: String },
    innings: { type: Number, default: 1 },
    battingTeam: { short: String, name: String },
    bowlingTeam: { short: String, name: String },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    totalOvers: { type: Number, default: 20 },
    target: { type: Number, default: null },
    firstInnings: { type: Mixed, default: null }, // { team, runs, wickets, overs }
    batters: { type: [Mixed], default: [] }, // two at the crease: { name, runs, balls, fours, sixes, onStrike }
    nextBatter: { type: Number, default: 2 }, // index into batting order
    bowler: { type: Mixed, default: null }, // { name, balls, runs, wickets }
    bowlers: { type: Mixed, default: {} }, // name -> figures, this innings
    thisOver: { type: [String], default: [] }, // e.g. ["1","4","W","•"]
    lastEvent: { type: String, default: '' },
    result: { type: String, default: '' },
    completedAt: Date,
  },
  { timestamps: true, collection: 'matches', minimize: false },
);

export const Match = mongoose.model('Match', matchSchema);
