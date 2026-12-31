import { handleSendReminder } from '../_emailCore.js';

export default async function handler(req, res) {
  await handleSendReminder(req, res);
}
