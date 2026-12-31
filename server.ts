import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8')
);

interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName: string;
  idToken: string;
}

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function emailKey(email: string): string {
  return email.toLowerCase().replace(/[^a-z0-9]/g, '_');
}

function formatReminderLabel(days: number): string {
  if (days === 0) return 'El mismo día';
  if (days === 1) return '1 día antes';
  if (days === 30) return '1 mes antes';
  return `${days} días antes`;
}

function isResendConfigured(): boolean {
  const key = process.env.RESEND_API_KEY?.trim() || '';
  return key.length > 0 && !key.includes('YOUR_RESEND_API_KEY');
}

function getFromAddress(): string {
  const raw = process.env.EMAIL_FROM?.trim();
  if (raw && !raw.includes('MY_')) return raw;
  return 'Calendario Crux <onboarding@resend.dev>';
}

function getSafeAppUrl(): string | null {
  const raw = process.env.APP_URL?.trim();
  if (!raw || raw.includes('MY_APP_URL')) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

async function verifyFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesión no válida. Iniciá sesión con Google.' });
    return;
  }
  const idToken = header.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Token de sesión inválido.' });
    return;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Tu sesión expiró. Volvé a iniciar sesión.' });
      return;
    }

    const data = (await lookupRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user?.email || user.emailVerified !== true) {
      res.status(403).json({ error: 'Se requiere una cuenta de Google con correo verificado.' });
      return;
    }

    (req as Request & { authUser?: AuthenticatedUser }).authUser = {
      uid: user.localId,
      email: user.email.toLowerCase(),
      displayName: user.displayName || user.email.split('@')[0] || 'Usuario',
      idToken,
    };
    next();
  } catch {
    res.status(502).json({ error: 'No se pudo verificar tu sesión en este momento.' });
  }
}

interface FirestoreValue {
  stringValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
}

interface FirestoreDoc {
  fields?: Record<string, FirestoreValue>;
}

async function fetchAuthorizedCalendarRecipients(
  calendarId: string,
  user: AuthenticatedUser
): Promise<{ recipients: string[]; canSendAll: boolean }> {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/calendars/${encodeURIComponent(calendarId)}`;

  const calRes = await fetch(baseUrl, {
    headers: { Authorization: `Bearer ${user.idToken}` },
  });

  if (!calRes.ok) {
    return { recipients: [], canSendAll: false };
  }

  const calDoc = (await calRes.json()) as FirestoreDoc;
  const fields = calDoc.fields || {};
  const ownerId = fields.ownerId?.stringValue || '';
  const ownerEmail = (fields.ownerEmail?.stringValue || '').toLowerCase();
  const memberEmailsRaw =
    fields.memberEmails?.arrayValue?.values
      ?.map((v) => (v.stringValue || '').toLowerCase().trim())
      .filter((e) => EMAIL_REGEX.test(e)) || [];

  const isOwner = ownerId === user.uid || ownerEmail === user.email;
  let isEditor = false;

  if (!isOwner) {
    const memberRes = await fetch(
      `${baseUrl}/members/${encodeURIComponent(emailKey(user.email))}`,
      { headers: { Authorization: `Bearer ${user.idToken}` } }
    );
    if (memberRes.ok) {
      const mDoc = (await memberRes.json()) as FirestoreDoc;
      isEditor = mDoc.fields?.role?.stringValue === 'editor';
    }
  }

  if (!isOwner && !isEditor) {
    return { recipients: [], canSendAll: false };
  }

  const all = Array.from(
    new Set(
      [ownerEmail, ...memberEmailsRaw].filter((e) => EMAIL_REGEX.test(e))
    )
  ).slice(0, 25);

  return { recipients: all, canSendAll: true };
}

const eventReminderSchema = z.object({
  id: z.string().regex(ID_REGEX),
  title: z.string().trim().min(1).max(180),
  typeName: z.string().trim().max(80).default('Evento'),
  dateLabel: z.string().trim().max(120).default('A definir'),
  startDate: z.string().regex(DATE_REGEX).optional().or(z.literal('')),
  location: z.string().trim().max(160).default('A definir'),
  assignedTo: z.string().trim().max(120).default(''),
  presenter: z.string().trim().max(240).default(''),
  objectives: z.string().trim().max(1200).default(''),
  description: z.string().trim().max(2400).default(''),
  statusLabel: z.string().trim().max(60).default('Pendiente'),
});

const sendInstantSchema = z.object({
  calendarId: z.string().regex(ID_REGEX),
  calendarName: z.string().trim().min(1).max(120),
  scope: z.enum(['self', 'all']).default('self'),
  daysBefore: z.number().int().min(0).max(365).optional(),
  event: eventReminderSchema,
});

const scheduleSchema = z.object({
  calendarId: z.string().regex(ID_REGEX),
  calendarName: z.string().trim().min(1).max(120),
  scope: z.enum(['self', 'all']).default('self'),
  items: z
    .array(
      z.object({
        event: eventReminderSchema.extend({
          startDate: z.string().regex(DATE_REGEX),
        }),
        daysBefore: z.number().int().min(0).max(365),
      })
    )
    .min(1)
    .max(20),
});

function buildReminderEmailContent(params: {
  calendarName: string;
  event: z.infer<typeof eventReminderSchema>;
  daysBefore?: number;
  isTest?: boolean;
}): { subject: string; html: string; text: string } {
  const { calendarName, event, daysBefore, isTest } = params;
  const appUrl = getSafeAppUrl();
  const timingLabel = isTest
    ? 'Recordatorio de prueba'
    : typeof daysBefore === 'number'
      ? `Aviso: ${formatReminderLabel(daysBefore)}`
      : 'Recordatorio de evento';

  const subject = isTest
    ? `[Prueba] ${event.title} — ${calendarName}`
    : `${timingLabel}: ${event.title} — ${calendarName}`;

  const rows: Array<[string, string]> = [
    ['Fecha', event.dateLabel || event.startDate || 'A definir'],
    ['Tipo', event.typeName],
    ['Estado', event.statusLabel],
    ['Lugar', event.location || 'A definir'],
  ];
  if (event.assignedTo) rows.push(['Responsable', event.assignedTo]);
  if (event.presenter) rows.push(['Dicta / Coordina', event.presenter]);

  const rowsHtml = rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:140px;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:500;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');

  const objectivesHtml = event.objectives
    ? `<div style="margin-top:16px;">
         <div style="font-size:12px;font-weight:600;color:#475569;margin-bottom:4px;">Objetivos</div>
         <div style="font-size:13px;color:#334155;line-height:1.5;white-space:pre-line;">${escapeHtml(event.objectives)}</div>
       </div>`
    : '';

  const descriptionHtml = event.description
    ? `<div style="margin-top:12px;">
         <div style="font-size:12px;font-weight:600;color:#475569;margin-bottom:4px;">Notas y detalles</div>
         <div style="font-size:13px;color:#334155;line-height:1.5;white-space:pre-line;">${escapeHtml(event.description)}</div>
       </div>`
    : '';

  const ctaHtml = appUrl
    ? `<div style="margin-top:22px;">
         <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:8px;">Abrir Calendario Crux</a>
       </div>`
    : '';

  const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f6f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <div style="background:#4f46e5;padding:18px 24px;color:#ffffff;">
        <div style="font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;opacity:0.9;">${escapeHtml(calendarName)} · ${escapeHtml(timingLabel)}</div>
        <div style="font-size:20px;font-weight:700;margin-top:4px;line-height:1.3;">${escapeHtml(event.title)}</div>
      </div>
      <div style="padding:20px 24px;">
        <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
          ${rowsHtml}
        </table>
        ${objectivesHtml}
        ${descriptionHtml}
        ${ctaHtml}
      </div>
      <div style="padding:12px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;">
        Enviado desde Calendario Crux · Podés ajustar tus alertas desde la ficha del evento.
      </div>
    </div>
  </body>
</html>`;

  const textLines = [
    `${calendarName} — ${timingLabel}`,
    `${event.title}`,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    event.objectives ? `\nObjetivos:\n${event.objectives}` : '',
    event.description ? `\nNotas:\n${event.description}` : '',
    appUrl ? `\nAbrir calendario: ${appUrl}` : '',
  ].filter((line) => line !== '');

  return { subject, html, text: textLines.join('\n') };
}

async function sendViaResend(payload: {
  to: string[];
  subject: string;
  html: string;
  text: string;
  scheduledAt?: string;
}): Promise<{ id?: string; error?: string; status: number }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || apiKey.includes('YOUR_RESEND_API_KEY')) {
    return {
      status: 503,
      error: 'El servicio de correo aún no está configurado en el servidor (falta RESEND_API_KEY en Secrets).',
    };
  }

  const body: Record<string, unknown> = {
    from: getFromAddress(),
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  };
  if (payload.scheduledAt) {
    body.scheduledAt = payload.scheduledAt;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let errDetail = 'No se pudo enviar el correo a través de Resend.';
    try {
      const parsed = (await res.json()) as { message?: string };
      if (parsed?.message) {
        errDetail = String(parsed.message).slice(0, 220);
      }
    } catch {
      // ignore parse error
    }
    return { status: res.status >= 400 && res.status < 600 ? res.status : 502, error: errDetail };
  }

  const okData = (await res.json()) as { id?: string };
  return { status: 200, id: okData.id };
}

function computeScheduledAtIso(startDateStr: string, daysBefore: number): Date {
  const [y, m, d] = startDateStr.split('-').map(Number);
  // 09:00 AM Argentina (UTC-3) = 12:00:00 UTC
  const eventUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  eventUtc.setUTCDate(eventUtc.getUTCDate() - daysBefore);
  return eventUtc;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// Public non-sensitive status indicator
app.get('/api/email/status', verifyFirebaseAuth, (_req: Request, res: Response) => {
  res.json({
    configured: isResendConfigured(),
    provider: 'resend',
    customFrom: Boolean(process.env.EMAIL_FROM?.trim() && !process.env.EMAIL_FROM.includes('onboarding@resend.dev')),
    maxScheduleDays: 30,
  });
});

// Send an immediate reminder or test email
app.post('/api/email/send-reminder', verifyFirebaseAuth, async (req: Request, res: Response) => {
  const authUser = (req as Request & { authUser?: AuthenticatedUser }).authUser;
  if (!authUser) {
    res.status(401).json({ error: 'No autorizado.' });
    return;
  }

  if (!isResendConfigured()) {
    res.status(503).json({
      error: 'Falta configurar RESEND_API_KEY en Settings → Secrets para activar el envío real de correos.',
      code: 'not_configured',
    });
    return;
  }

  const parsed = sendInstantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos del evento inválidos.' });
    return;
  }

  const { calendarId, calendarName, scope, daysBefore, event } = parsed.data;
  let recipients = [authUser.email];

  if (scope === 'all') {
    const authCheck = await fetchAuthorizedCalendarRecipients(calendarId, authUser);
    if (!authCheck.canSendAll) {
      res.status(403).json({
        error: 'Solo el propietario o los administradores pueden enviar recordatorios a todo el calendario.',
      });
      return;
    }
    recipients = authCheck.recipients.length > 0 ? authCheck.recipients : [authUser.email];
  }

  const content = buildReminderEmailContent({
    calendarName,
    event,
    daysBefore,
    isTest: scope === 'self' && daysBefore === undefined,
  });

  const result = await sendViaResend({
    to: recipients,
    subject: content.subject,
    html: content.html,
    text: content.text,
  });

  if (result.error) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({
    ok: true,
    emailId: result.id,
    recipientsCount: recipients.length,
    recipients: scope === 'self' ? [authUser.email] : undefined,
  });
});

// Schedule upcoming reminders (within Resend's 30-day window)
app.post('/api/email/schedule-reminders', verifyFirebaseAuth, async (req: Request, res: Response) => {
  const authUser = (req as Request & { authUser?: AuthenticatedUser }).authUser;
  if (!authUser) {
    res.status(401).json({ error: 'No autorizado.' });
    return;
  }

  if (!isResendConfigured()) {
    res.status(503).json({
      error: 'Falta configurar RESEND_API_KEY en Settings → Secrets para programar envíos automáticos.',
      code: 'not_configured',
    });
    return;
  }

  const parsed = scheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos de programación inválidos.' });
    return;
  }

  const { calendarId, calendarName, scope, items } = parsed.data;
  let recipients = [authUser.email];

  if (scope === 'all') {
    const authCheck = await fetchAuthorizedCalendarRecipients(calendarId, authUser);
    if (!authCheck.canSendAll) {
      res.status(403).json({
        error: 'Solo el propietario o los administradores pueden programar avisos para todo el calendario.',
      });
      return;
    }
    recipients = authCheck.recipients.length > 0 ? authCheck.recipients : [authUser.email];
  }

  const nowMs = Date.now();
  const minFutureMs = nowMs + 2 * 60 * 1000; // at least 2 minutes ahead
  const maxFutureMs = nowMs + 29.5 * 24 * 60 * 60 * 1000; // stay safely under Resend's 30-day cap

  let scheduled = 0;
  let skippedPast = 0;
  let skippedTooFar = 0;
  const errors: string[] = [];

  for (const item of items) {
    const target = computeScheduledAtIso(item.event.startDate, item.daysBefore);
    const targetMs = target.getTime();

    if (targetMs <= minFutureMs) {
      skippedPast += 1;
      continue;
    }
    if (targetMs > maxFutureMs) {
      skippedTooFar += 1;
      continue;
    }

    const content = buildReminderEmailContent({
      calendarName,
      event: item.event,
      daysBefore: item.daysBefore,
      isTest: false,
    });

    const result = await sendViaResend({
      to: recipients,
      subject: content.subject,
      html: content.html,
      text: content.text,
      scheduledAt: target.toISOString(),
    });

    if (result.error) {
      errors.push(`${item.event.title} (${formatReminderLabel(item.daysBefore)}): ${result.error}`);
    } else {
      scheduled += 1;
    }
  }

  if (scheduled === 0 && errors.length > 0) {
    res.status(502).json({
      error: errors[0],
      scheduled,
      skippedPast,
      skippedTooFar,
    });
    return;
  }

  res.json({
    ok: true,
    scheduled,
    skippedPast,
    skippedTooFar,
    recipientsCount: recipients.length,
    errors: errors.slice(0, 5),
  });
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
