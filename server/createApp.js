'use strict';

const express = require('express');
const cors = require('cors');
const path = require('path');

const quranRoutes = require('./routes/quranRoutes');

function createApp() {
  const app = express();

  const corsOptions = {
    origin: process.env.NODE_ENV === 'production'
      ? (process.env.CORS_ORIGIN || false)
      : '*',
    methods: ['GET', 'POST'],
    optionsSuccessStatus: 200,
  };

  app.use(cors(corsOptions));
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '../public')));
  app.use('/api', quranRoutes);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Endpoint topilmadi' });
    }
    res.sendFile(path.join(__dirname, '../public/index.html'));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error('[Unhandled Error]', err.stack);
    res.status(500).json({ error: 'Kutilmagan server xatosi' });
  });

  return app;
}

module.exports = createApp;
