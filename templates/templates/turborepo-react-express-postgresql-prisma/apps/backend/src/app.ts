import express from 'express';
import cors from 'cors';
import { userRouter } from './routes/users';
import { errorHandler } from './middleware/error';
import { apiLimiter, trustProxy } from './middleware/rate-limit';
export const app = express();
app.set('trust proxy', trustProxy());
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));
app.use(express.json());
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
// Registered after /health, so container health checks are never rate limited
app.use(apiLimiter);
app.use('/users', userRouter);
app.use(errorHandler);
