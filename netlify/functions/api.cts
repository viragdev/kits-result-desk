import express from 'express';
import serverless from 'serverless-http';
import { createApp } from '../../server/index';

type ServerlessHandler = ReturnType<typeof serverless>;

let cachedHandler: ServerlessHandler | null = null;
let initPromise: Promise<ServerlessHandler> | null = null;

async function getHandler(): Promise<ServerlessHandler> {
  if (cachedHandler) return cachedHandler;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const wrapperApp = express();

    wrapperApp.use((req, _res, next) => {
      if (req.url.startsWith('/.netlify/functions/api')) {
        req.url = `/api${req.url.slice('/.netlify/functions/api'.length) || '/'}`;
      } else if (!req.url.startsWith('/api')) {
        req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
      }
      next();
    });

    const app = await createApp();
    wrapperApp.use(app);

    cachedHandler = serverless(wrapperApp);
    return cachedHandler;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

export async function handler(event: unknown, context: unknown) {
  try {
    const fn = await getHandler();
    return await fn(event as Parameters<ServerlessHandler>[0], context as Parameters<ServerlessHandler>[1]);
  } catch (err) {
    console.error('Netlify API handler error:', err);
    return {
      statusCode: 500,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        error: err instanceof Error ? err.message : 'Internal server error initializing API',
      }),
    };
  }
}
