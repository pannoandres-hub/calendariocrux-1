import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleEmailStatus } from '../_emailCore.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleEmailStatus(req, res);
}
