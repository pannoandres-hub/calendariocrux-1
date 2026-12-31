import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleEmailStatus,
  handleScheduleReminders,
  handleSendReminder,
} from './api/_emailCore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

app.get('/api/email/status', (req: Request, res: Response) => {
  void handleEmailStatus(req, res);
});

app.post('/api/email/send-reminder', (req: Request, res: Response) => {
  void handleSendReminder(req, res);
});

app.post('/api/email/schedule-reminders', (req: Request, res: Response) => {
  void handleScheduleReminders(req, res);
});

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const distExists = fs.existsSync(distDir);
  const isProd =
    distExists &&
    (process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Calendario Crux servidor activo en puerto ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error iniciando el servidor:', err);
  process.exit(1);
});
