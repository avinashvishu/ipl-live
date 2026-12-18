import { Router } from 'express';
import { z } from 'zod';
import { HttpError, requireAdmin, requireAuth, validate } from '@ipl/shared';
import { Match } from '../models/Match.js';
import { toScorecard } from '../scorecard.js';
import { OUTCOMES } from '../engine.js';
import { SQUADS } from '../squads.js';

export function matchRoutes(simulator) {
  const router = Router();
  const admin = [requireAuth, requireAdmin];

  /** GET /api/matches/live – current match scorecard (same shape as the WebSocket message). */
  router.get('/live', async (_req, res) => {
    res.json({ match: toScorecard(await simulator.current()) });
  });

  /** GET /api/matches – recent matches (latest first). */
  router.get('/', async (_req, res) => {
    const matches = await Match.find().sort({ createdAt: -1 }).limit(10);
    res.json({ matches: matches.map(toScorecard) });
  });

  // ---------- Admin: simulator control ----------

  /** GET /api/matches/simulator – simulator status. */
  router.get('/simulator', ...admin, (_req, res) => res.json({ simulator: simulator.status(), teams: Object.keys(SQUADS) }));

  /** POST /api/matches/simulator/start */
  router.post('/simulator/start', ...admin, async (_req, res) => {
    await simulator.start();
    res.json({ simulator: simulator.status() });
  });

  /** POST /api/matches/simulator/pause */
  router.post('/simulator/pause', ...admin, async (_req, res) => {
    await simulator.pause();
    res.json({ simulator: simulator.status() });
  });

  /** PATCH /api/matches/simulator – change ball interval. */
  router.patch('/simulator', ...admin, validate(z.object({ intervalMs: z.coerce.number().int().min(500).max(60000) })), async (req, res) => {
    await simulator.setInterval(req.body.intervalMs);
    res.json({ simulator: simulator.status() });
  });

  /** POST /api/matches/new – start a new match (random teams when omitted). */
  const newMatchSchema = z.object({
    teamA: z.string().toUpperCase().optional(),
    teamB: z.string().toUpperCase().optional(),
    totalOvers: z.coerce.number().int().min(1).max(50).default(20),
  });
  router.post('/new', ...admin, validate(newMatchSchema), async (req, res) => {
    const { teamA, teamB, totalOvers } = req.body;
    if ((teamA && !SQUADS[teamA]) || (teamB && !SQUADS[teamB])) throw new HttpError(400, 'Unknown team');
    if (teamA && teamA === teamB) throw new HttpError(400, 'Pick two different teams');
    if (Boolean(teamA) !== Boolean(teamB)) throw new HttpError(400, 'Provide both teams or neither');
    const match = await simulator.newMatch(teamA, teamB, totalOvers);
    res.status(201).json({ match: toScorecard(match) });
  });

  /** POST /api/matches/live/ball – bowl one ball manually (random when outcome omitted). */
  router.post('/live/ball', ...admin, validate(z.object({ outcome: z.enum(OUTCOMES).optional() })), async (req, res) => {
    const match = await simulator.tick(req.body.outcome);
    res.json({ match: toScorecard(match) });
  });

  return router;
}
