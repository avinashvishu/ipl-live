import { Router } from 'express';
import { z } from 'zod';
import { HttpError, requireAuth, TEAM_FIELD_KEYS, validate } from '@ipl/shared';
import { Subscription } from '../models/Subscription.js';
import { Notification } from '../models/Notification.js';
import { fetchTeam } from '../teamClient.js';

const router = Router();
router.use(requireAuth);

const fieldsSchema = z.array(z.enum(TEAM_FIELD_KEYS)).max(TEAM_FIELD_KEYS.length).default([]);
const followSchema = z.object({ teamId: z.string().min(1), fields: fieldsSchema });
const updateSchema = z.object({ fields: fieldsSchema });

async function withCounts(userId, subs) {
  const counts = await Notification.aggregate([
    { $match: { userId } },
    { $group: { _id: '$teamId', total: { $sum: 1 }, unread: { $sum: { $cond: ['$read', 0, 1] } } } },
  ]);
  const byTeam = Object.fromEntries(counts.map((c) => [c._id, c]));
  return subs.map((s) => ({
    ...s.toPublic(),
    notificationCount: byTeam[s.teamId]?.total || 0,
    unreadCount: byTeam[s.teamId]?.unread || 0,
  }));
}

/** GET /api/subscriptions – teams the current user follows (with per-team notification counts). */
router.get('/', async (req, res) => {
  const subs = await Subscription.find({ userId: req.user.id }).sort({ createdAt: 1 });
  res.json({ subscriptions: await withCounts(req.user.id, subs) });
});

/** POST /api/subscriptions – follow a team. Optional `fields` for field-level subscription. */
router.post('/', validate(followSchema), async (req, res) => {
  const team = await fetchTeam(req.body.teamId);
  const sub = await Subscription.findOneAndUpdate(
    { userId: req.user.id, teamId: team.id },
    { $set: { teamShort: team.short, teamName: team.name, fields: [...new Set(req.body.fields)] } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  res.status(201).json({ subscription: (await withCounts(req.user.id, [sub]))[0] });
});

/** PATCH /api/subscriptions/:teamId – change which fields notify you ([] = everything). */
router.patch('/:teamId', validate(updateSchema), async (req, res) => {
  const sub = await Subscription.findOneAndUpdate(
    { userId: req.user.id, teamId: req.params.teamId },
    { $set: { fields: [...new Set(req.body.fields)] } },
    { new: true },
  );
  if (!sub) throw new HttpError(404, 'You do not follow this team');
  res.json({ subscription: (await withCounts(req.user.id, [sub]))[0] });
});

/** DELETE /api/subscriptions/:teamId – unfollow a team. */
router.delete('/:teamId', async (req, res) => {
  const result = await Subscription.deleteOne({ userId: req.user.id, teamId: req.params.teamId });
  if (!result.deletedCount) throw new HttpError(404, 'You do not follow this team');
  res.status(204).end();
});

export default router;
