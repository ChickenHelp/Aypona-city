import { readLogs } from '../../lib/store.js';
import { ok, preflight } from '../../lib/http.js';

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  return ok({ logs: await readLogs() });
};
