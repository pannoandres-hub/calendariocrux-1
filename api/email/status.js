import { handleEmailStatus } from '../_emailCore.js';

export default async function handler(req, res) {
  await handleEmailStatus(req, res);
}
