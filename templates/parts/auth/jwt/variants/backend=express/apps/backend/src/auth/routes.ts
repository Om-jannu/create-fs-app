import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { verifyCredentials } from './credentials';
import { requireAuth, signToken } from './jwt';

export const authRouter = Router();

const LoginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

// Stricter than the app-wide limit: every attempt costs one scrypt hash
const loginLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60_000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
  standardHeaders: 'draft-6',
  legacyHeaders: false,
  message: { message: 'Too many login attempts, please try again later.' },
});

// Also covered by the app-wide apiLimiter; a route-level limit keeps /me limited
// wherever this router is mounted
const meLimiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
  limit: Number(process.env.RATE_LIMIT_MAX) || 100,
  standardHeaders: 'draft-6',
  legacyHeaders: false,
});
// Pass errors to the error handler (app.use(errorHandler) in src/app.ts)
authRouter.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = LoginSchema.parse(req.body);
    const user = await verifyCredentials(email, password);
    if (!user) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }
    res.json({ access_token: signToken({ sub: user.id, email: user.email }) });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', meLimiter, requireAuth, (_req, res) => {
  res.json({ user: res.locals.user });
});
