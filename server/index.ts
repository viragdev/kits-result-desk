import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { ensureSeeded } from './seed';
import { adminRouter } from './routes/admin';
import { authRouter } from './routes/auth';
import { demoRouter } from './routes/demo';
import { studentRouter } from './routes/student';

export async function createApp() {
  await ensureSeeded(false);

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'KITS Result Desk API' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/demo', demoRouter);

  const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const distDir = path.resolve(process.cwd(), 'dist');
  if (!isServerless && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isDirectExecution =
  !process.env.NETLIFY &&
  !process.env.AWS_LAMBDA_FUNCTION_NAME &&
  typeof import.meta.filename === 'string' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isDirectExecution) {
  const port = Number.parseInt(process.env.PORT || '3001', 10);
  createApp().then((app) => {
    app.listen(port, () => {
      console.log(`KITS Result Desk backend listening on http://localhost:${port}`);
    });
  });
}
