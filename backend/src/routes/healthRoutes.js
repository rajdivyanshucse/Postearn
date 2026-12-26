import { Router } from 'express';
import env from '../config/env.js';

const router = Router();

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'postearn-api',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
      uptime: Number(process.uptime().toFixed(2)),
    },
  });
});

export default router;
