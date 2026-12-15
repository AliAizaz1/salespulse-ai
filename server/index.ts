import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import net from 'net';
import fs from 'fs';
import path from 'path';
import apiRoutes from './routes/api.js';
import { db } from './db.js';

dotenv.config();

const app = express();

// Trust exactly 1 reverse-proxy hop (Render edge) so req.ip resolves the real
// client IP from the right of X-Forwarded-For and ignores spoofed left entries.
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / curl / local dev when CORS_ORIGINS is not configured
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true
  })
);
app.use(express.json());

// API Routes
app.use('/api', apiRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

function findOpenPort(startPort: number): Promise<number> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(startPort, () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
    server.on('error', () => {
      resolve(findOpenPort(startPort + 1));
    });
  });
}

import { initReminderScheduler } from './services/reminderScheduler.js';

async function start() {
  const desiredPort = parseInt(process.env.PORT || '5200', 10);
  const port = await findOpenPort(desiredPort);

  // Write selected port to port.json for vite proxy sync
  const portFilePath = path.resolve(process.cwd(), 'port.json');
  fs.writeFileSync(portFilePath, JSON.stringify({ port }), 'utf-8');

  app.listen(port, '0.0.0.0', () => {
    console.log(`🚀 Real-Time AI Business Prospecting Server running on http://127.0.0.1:${port}`);
    // Start CRM follow-up reminder scheduler
    initReminderScheduler();
  });

  const handleShutdown = () => {
    db.save(true);
    process.exit(0);
  };
  process.on('SIGTERM', handleShutdown);
  process.on('SIGINT', handleShutdown);
}

start();