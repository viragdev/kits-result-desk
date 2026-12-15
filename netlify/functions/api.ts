import express from 'express';
import serverless from 'serverless-http';
import { createApp } from '../../server/index';

const wrapperApp = express();

// Normalize Netlify Function path rewriting so all /api/* routes resolve cleanly
wrapperApp.use((req, _res, next) => {
  if (req.url.startsWith('/.netlify/functions/api')) {
    req.url = `/api${req.url.slice('/.netlify/functions/api'.length) || '/'}`;
  } else if (!req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  next();
});

wrapperApp.use(createApp());

export const handler = serverless(wrapperApp);
