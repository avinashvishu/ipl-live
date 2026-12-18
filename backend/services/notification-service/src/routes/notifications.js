import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { HttpError, requireAdmin, requireAuth, validate } from '@ipl/shared';
import { Notification } from '../models/Notification.js';
import { Subscription } from '../models/Subscription.js';
import { hub } from '../hub.js';
import { watcherState } from '../watcherState.js';

const router = Router();
router.use(requireAuth);

const listQuery = z.object({
  status: z.enum(['all', 'unread']).default('all'),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  before: z.string().datetime().optional(),
  teamId: z.string().optional(),
});

/**
 * GET /api/notifications – the user's stored notifications, newest first.
 * Includes everything created while the user was logged out.
 */
router.get('/', validate(listQuery, 'query'), async (req, res) => {
  const { status, limit, before, teamId } = req.validated.query;
  const filter = { userId: req.user.id };
  if (status === 'unread') filter.read = false;
  if (before) filter.createdAt = { $lt: new Date(before) };
  if (teamId) filter.teamId = teamId;
  const [items, unreadCount, total] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ userId: req.user.id, read: false }),
    Notification.countDocuments({ userId: req.user.id }),
  ]);
  res.json({ notifications: items.map((n) => n.toPublic()), unreadCount, total });
});

/** GET /api/notifications/unread-count */
router.get('/unread-count', async (req, res) => {
  res.json({ unreadCount: await Notification.countDocuments({ userId: req.user.id, read: false }) });
});

/** POST /api/notifications/read-all – mark every notification of the user as read. */
router.post('/read-all', async (req, res) => {
  const result = await Notification.updateMany({ userId: req.user.id, read: false }, { read: true, readAt: new Date() });
  hub.sendToUser(req.user.id, { type: 'read-all' }); // sync other open tabs
  res.json({ updated: result.modifiedCount, unreadCount: 0 });
});

/** PATCH /api/notifications/:id/read – mark one notification as read. */
router.patch('/:id/read', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid id');
  const n = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { read: true, readAt: new Date() },
    { new: true },
  );
  if (!n) throw new HttpError(404, 'Notification not found');
  const unreadCount = await Notification.countDocuments({ userId: req.user.id, read: false });
  hub.sendToUser(req.user.id, { type: 'read', id: n.id, unreadCount });
  res.json({ notification: n.toPublic(), unreadCount });
});

// ---------- Admin ----------

/** GET /api/notifications/admin/stats – live counters for the admin panel. */
router.get('/admin/stats', requireAdmin, async (_req, res) => {
  const [total, unread, subscriptions, byTeam] = await Promise.all([
    Notification.estimatedDocumentCount(),
    Notification.countDocuments({ read: false }),
    Subscription.estimatedDocumentCount(),
    Subscription.aggregate([
      { $group: { _id: '$teamShort', followers: { $sum: 1 }, fieldLevel: { $sum: { $cond: [{ $gt: [{ $size: '$fields' }, 0] }, 1, 0] } } } },
      { $sort: { followers: -1 } },
    ]),
  ]);
  res.json({
    notifications: { total, unread },
    subscriptions: { total: subscriptions, byTeam: byTeam.map((b) => ({ team: b._id, followers: b.followers, fieldLevel: b.fieldLevel })) },
    realtime: { ...hub.stats(), watcherMode: watcherState.mode },
  });
});

/** GET /api/notifications/admin/recent – latest notifications across all users (activity feed). */
router.get('/admin/recent', requireAdmin, async (_req, res) => {
  const items = await Notification.find().sort({ createdAt: -1 }).limit(50);
  res.json({ notifications: items.map((n) => ({ ...n.toPublic(), userId: n.userId })) });
});

export default router;
