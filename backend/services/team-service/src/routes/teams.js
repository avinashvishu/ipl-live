import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { HttpError, requireAdmin, requireAuth, TEAM_FIELDS, validate } from '@ipl/shared';
import { Team } from '../models/Team.js';
import { resetToSeed } from '../seed.js';

const router = Router();

// Build the update schema from the shared field list: every field optional, at least one required.
const fieldSchemas = Object.fromEntries(
  TEAM_FIELDS.map((f) => [
    f.key,
    f.type === 'number'
      ? z.coerce.number().int('Must be a whole number').min(0, 'Must be 0 or more').max(1000)
      : z.string().trim().min(1, 'Cannot be empty').max(80),
  ]),
);
const updateSchema = z
  .object({ ...fieldSchemas, color: z.string().regex(/^#[0-9a-f]{6}$/i).optional() })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

const resultSchema = z.object({ result: z.enum(['win', 'loss', 'no-result']) });

async function findTeam(idOrShort) {
  const query = mongoose.isValidObjectId(idOrShort) ? { _id: idOrShort } : { short: String(idOrShort).toUpperCase() };
  const team = await Team.findOne(query);
  if (!team) throw new HttpError(404, 'Team not found');
  return team;
}

/** GET /api/teams – all teams. Public. */
router.get('/', async (_req, res) => {
  const teams = await Team.find().sort({ points: -1, wins: -1, name: 1 });
  res.json({ teams: teams.map((t) => t.toPublic()), fields: TEAM_FIELDS });
});

/** GET /api/teams/fields – the list of editable / followable fields. Public. */
router.get('/fields', (_req, res) => res.json({ fields: TEAM_FIELDS }));

/** GET /api/teams/:idOrShort – one team by id or short code (e.g. CSK). Public. */
router.get('/:idOrShort', async (req, res) => {
  res.json({ team: (await findTeam(req.params.idOrShort)).toPublic() });
});

/**
 * PATCH /api/teams/:idOrShort – admin update of one or many fields.
 * Only fields whose value actually changes are written, in a single $set, so the
 * change stream emits ONE event -> ONE grouped notification per subscriber.
 */
router.patch('/:idOrShort', requireAuth, requireAdmin, validate(updateSchema), async (req, res) => {
  const team = await findTeam(req.params.idOrShort);
  const changes = {};
  for (const [k, v] of Object.entries(req.body)) {
    if (k === 'short') {
      const s = String(v).toUpperCase();
      if (s !== team.short) changes.short = s;
    } else if (team[k] !== v) changes[k] = v;
  }
  if (!Object.keys(changes).length) return res.json({ team: team.toPublic(), changedFields: [] });
  const updated = await Team.findByIdAndUpdate(team._id, { $set: changes }, { new: true, runValidators: true });
  res.json({ team: updated.toPublic(), changedFields: Object.keys(changes) });
});

/**
 * POST /api/teams/:idOrShort/result – admin records a match result.
 * win: wins+1, points+2 · loss: losses+1 · no-result: points+1 – a natural multi-field update.
 */
router.post('/:idOrShort/result', requireAuth, requireAdmin, validate(resultSchema), async (req, res) => {
  const team = await findTeam(req.params.idOrShort);
  const inc = { win: { wins: 1, points: 2 }, loss: { losses: 1 }, 'no-result': { points: 1 } }[req.body.result];
  const updated = await Team.findByIdAndUpdate(team._id, { $inc: inc }, { new: true });
  res.json({ team: updated.toPublic(), changedFields: Object.keys(inc) });
});

/** POST /api/teams/admin/reset – restore all teams to seed values (admin). */
router.post('/admin/reset', requireAuth, requireAdmin, async (_req, res) => {
  const changed = await resetToSeed();
  const teams = await Team.find().sort({ points: -1 });
  res.json({ changedTeams: changed, teams: teams.map((t) => t.toPublic()) });
});

export default router;
