import { handleScheduleReminders } from '../_emailCore.js';

export default async function handler(req, res) {
  await handleScheduleReminders(req, res);
}
