import { createApiHandler, sendNodeApi } from '../lib/chat.mjs';
const handler = createApiHandler();
export default async function config(req, res) {
  return sendNodeApi(req, res, handler, { trustedProxy: true });
}
