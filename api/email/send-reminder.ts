import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleSendReminder } from '../_emailCore.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleSendReminder(req, res);
}
