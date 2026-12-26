import { Router } from 'express';
import env from '../config/env.js';
import { getDatabaseStatus } from '../config/db.js';

const router = Router();

router.get('/', (_req, res) => {
  const dbStatus = getDatabaseStatus();
  const statusCode = dbStatus.connected ? 200 : 503;

  res.status(statusCode).json({
    success: dbStatus.connected,
    data: {
      status: dbStatus.connected ? 'ok' : 'degraded',
      service: 'postearn-api',
      database: dbStatus.state,
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
      uptime: Number(process.uptime().toFixed(2)),
    },
  });
});

export default router;
