import { SQUADS } from './squads.js';
import { Match } from './models/Match.js';
import { SimulatorState } from './models/SimulatorState.js';
import { newMatchDoc, nextBall, OUTCOMES } from './engine.js';
import { config } from '@ipl/shared';

const STATE_ID = 'default';
const NEW_MATCH_AFTER_MS = 30000; // pause after a result before the next simulated match

const randomTeams = () => {
  const keys = Object.keys(SQUADS).sort(() => Math.random() - 0.5);
  return [keys[0], keys[1]];
};

/** Fetches the up-to-date team names from team-service (falls back to the local squad list). */
async function teamInfo(short) {
  try {
    const res = await fetch(`${config.urls.team}/api/teams/${short}`);
    if (res.ok) {
      const { team } = await res.json();
      return { short: team.short, name: team.name };
    }
  } catch { /* team-service down – use local name */ }
  return { short, name: SQUADS[short]?.name || short };
}

/**
 * Ball-by-ball match simulator. Every tick it writes ONE ball to MongoDB using a partial $set.
 * It never talks to WebSocket clients directly – the change stream on `matches` does that,
 * so manual edits in mongosh are broadcast exactly the same way.
 */
export class Simulator {
  constructor(logger) {
    this.logger = logger;
    this.timer = null;
    this.running = false;
    this.intervalMs = config.simulator.intervalMs;
    this.busy = false;
  }

  async init() {
    const saved = await SimulatorState.findById(STATE_ID).lean();
    if (saved?.intervalMs) this.intervalMs = saved.intervalMs;
    const shouldRun = saved ? saved.running : config.simulator.autostart;
    if (!(await Match.exists({}))) await this.newMatch();
    if (shouldRun) this.start();
  }

  status() {
    return { running: this.running, intervalMs: this.intervalMs, outcomes: OUTCOMES };
  }

  async persist() {
    await SimulatorState.updateOne({ _id: STATE_ID }, { running: this.running, intervalMs: this.intervalMs }, { upsert: true });
  }

  start() {
    this.stopTimer();
    this.running = true;
    this.timer = setInterval(() => this.tick().catch((e) => this.logger.error('tick failed', e)), this.intervalMs);
    this.logger.info(`simulator running (every ${this.intervalMs}ms)`);
    return this.persist();
  }

  pause() {
    this.stopTimer();
    this.running = false;
    this.logger.info('simulator paused');
    return this.persist();
  }

  stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async setInterval(ms) {
    this.intervalMs = ms;
    if (this.running) await this.start();
    else await this.persist();
  }

  current() {
    return Match.findOne().sort({ createdAt: -1 });
  }

  async newMatch(aShort, bShort, totalOvers = 20) {
    const [a, b] = aShort && bShort ? [aShort, bShort] : randomTeams();
    const [teamA, teamB] = await Promise.all([teamInfo(a), teamInfo(b)]);
    await Match.updateMany({ status: { $ne: 'completed' } }, { $set: { status: 'completed', result: 'Abandoned', completedAt: new Date() } });
    const match = await Match.create(newMatchDoc(teamA, teamB, totalOvers));
    this.logger.info(`new match: ${teamA.short} v ${teamB.short}`);
    return match;
  }

  /** Bowls one ball (random, or the given outcome) and writes it to MongoDB. */
  async tick(outcome) {
    if (this.busy) return null;
    this.busy = true;
    try {
      const m = await this.current();
      if (!m) return this.newMatch();
      if (m.status === 'completed') {
        if (!outcome && Date.now() - new Date(m.completedAt || m.updatedAt).getTime() > NEW_MATCH_AFTER_MS) return this.newMatch();
        return m;
      }
      const update = nextBall(m.toObject(), outcome);
      if (!update) return m;
      return await Match.findByIdAndUpdate(m._id, { $set: update }, { new: true });
    } finally {
      this.busy = false;
    }
  }
}
