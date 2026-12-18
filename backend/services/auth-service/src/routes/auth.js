import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { HttpError, requireAuth, requireAdmin, signToken, validate } from '@ipl/shared';
import { User } from '../models/User.js';

const router = Router();

const credentials = z.object({
  username: z.string().trim().toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(30)
    .regex(/^[a-z0-9_.-]+$/, 'Only letters, numbers, dot, dash and underscore'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  displayName: z.string().trim().max(40).optional(),
});

const loginBody = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

/** POST /api/auth/register – create a user account and return a token. */
router.post('/register', validate(credentials), async (req, res) => {
  const { username, password, displayName } = req.body;
  if (await User.exists({ username })) throw new HttpError(409, 'Username is already taken');
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ username, passwordHash, displayName, lastLoginAt: new Date() });
  res.status(201).json({ token: signToken(user), user: user.toPublic() });
});

/** POST /api/auth/login – exchange credentials for a JWT. */
router.post('/login', validate(loginBody), async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Invalid username or password');
  }
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user: user.toPublic() });
});

/** GET /api/auth/me – the current user. */
router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ user: user.toPublic() });
});

// ---------- Admin: user management ----------

/** GET /api/auth/users – list all users (admin). */
router.get('/users', requireAuth, requireAdmin, async (_req, res) => {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ users: users.map((u) => u.toPublic()) });
});

/** PATCH /api/auth/users/:id/role – promote / demote a user (admin). */
router.patch('/users/:id/role', requireAuth, requireAdmin, validate(z.object({ role: z.enum(['user', 'admin']) })), async (req, res) => {
  if (req.params.id === req.user.id) throw new HttpError(400, 'You cannot change your own role');
  const user = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { new: true });
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ user: user.toPublic() });
});

/** DELETE /api/auth/users/:id – remove a user (admin). */
router.delete('/users/:id', requireAuth, requireAdmin, async (req, res) => {
  if (req.params.id === req.user.id) throw new HttpError(400, 'You cannot delete yourself');
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  res.status(204).end();
});

export default router;
