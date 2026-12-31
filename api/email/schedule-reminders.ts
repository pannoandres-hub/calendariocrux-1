import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleScheduleReminders } from '../_emailCore.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleScheduleReminders(req, res);
}
