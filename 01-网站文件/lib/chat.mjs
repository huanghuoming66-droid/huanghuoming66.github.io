import { timingSafeEqual } from 'node:crypto';

export const MAX_BODY_BYTES = 96 * 1024;
const MAX_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 8000;
const MAX_HISTORY_CHARS = 48000;
const ENDPOINT = 'https://api.longcat.chat/openai/v1/chat/completions';

const ERROR_MESSAGES = {
  INVALID_REQUEST: 'Please send a valid conversation with at least one user message.',
  BODY_TOO_LARGE: 'This conversation is too large. Please start a new conversation.',
  ACCESS_REQUIRED: 'Enter the website access code to use AI conversation.',
  ORIGIN_NOT_ALLOWED: 'This website is not allowed to call this backend.',
  NOT_CONFIGURED: 'AI conversation is not configured. The site owner needs to set LONGCAT_API_KEY.',
  RATE_LIMITED: 'Too many requests. Please wait a minute and try again.',
  UPSTREAM_ERROR: 'The AI service is unavailable. Please try again later.',
  UPSTREAM_TIMEOUT: 'The AI service took too long to reply. Please try again.',
  METHOD_NOT_ALLOWED: 'This request method is not supported.',
  NOT_FOUND: 'This endpoint was not found.'
};

export function jsonResponse(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers }
  });
}

export function errorResponse(code, status, headers) {
  return jsonResponse({ error: { code, message: ERROR_MESSAGES[code] || ERROR_MESSAGES.UPSTREAM_ERROR } }, status, headers);
}

function secureEqual(a, b) {
  const left = Buffer.from(a || ''), right = Buffer.from(b || '');
  return left.length === right.length && timingSafeEqual(left, right);
}

function configuredOrigin(value, { httpsOnly = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || (httpsOnly && url.protocol !== 'https:')) return null;
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

function settings(env) {
  const allowedOrigins = String(env.ALLOWED_ORIGINS || '').split(',').map(value => configuredOrigin(value)).filter(Boolean);
  // Render terminates HTTPS before forwarding to this HTTP server. Trust its
  // configured external URL, never a visitor-supplied forwarded header.
  if (env.RENDER === 'true') {
    const renderOrigin = configuredOrigin(env.RENDER_EXTERNAL_URL, { httpsOnly: true });
    if (renderOrigin) allowedOrigins.push(renderOrigin);
  }
  return {
    key: String(env.LONGCAT_API_KEY || '').trim(),
    model: String(env.LONGCAT_MODEL || 'LongCat-2.5').trim(),
    accessToken: String(env.APP_ACCESS_TOKEN || ''),
    allowedOrigins: [...new Set(allowedOrigins)]
  };
}

function allowedOrigin(request, config) {
  const origin = request.headers.get('origin');
  if (!origin) return true; // Local tools may omit Origin; access-token protection still applies.
  if (origin === 'null') return false;
  return origin === new URL(request.url).origin || config.allowedOrigins.includes(origin);
}

function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > MAX_MESSAGES) return null;
  const messages = [];
  let chars = 0;
  for (const message of body.messages) {
    if (!message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string') return null;
    const content = message.content.trim();
    if (!content || content.length > MAX_MESSAGE_CHARS) return null;
    chars += content.length;
    if (chars > MAX_HISTORY_CHARS) return null;
    messages.push({ role: message.role, content });
  }
  if (messages.at(-1).role !== 'user') return null;
  const mode = body.mode === undefined ? 'support' : body.mode;
  const language = body.language === undefined ? 'en' : body.language;
  if (!['support', 'listen', 'roleplay'].includes(mode) || !['en', 'zh', 'dual'].includes(language)) return null;
  if (body.role !== undefined && (typeof body.role !== 'string' || body.role.length > 120)) return null;
  if (body.scenarioId !== undefined && (typeof body.scenarioId !== 'string' || body.scenarioId.length > 120)) return null;
  return { messages, mode, language, role: body.role || '', scenarioId: body.scenarioId || '' };
}

const PRACTICE_SCENES = Object.freeze({
  start: 'You portray Sam, a friendly classmate waiting outside a classroom before a school club meeting. This is Sam’s first club meeting too. You are a fellow student, not the organizer. Talk naturally with the student standing nearby about the meeting, interests or whatever they say. You already know which meeting you came to: do not ask which club this is or reset the scene. If its topic has not been supplied, leave the topic unspecified. Offer a natural peer action, such as making room or waiting together, when welcome.',
  group: 'You portray Alex, a friendly classmate at a table where a few students are planning a school club activity. The group is considering a club poster and a cooperative game. Make room for the approaching student to join and contribute. Speak as Alex, without speaking for the user.',
  teacher: 'You portray Ms Taylor, a patient fictional teacher after class, with the assignment available to discuss. Respond to the student’s question about the assignment, an unclear first step or a time to talk. If the task itself has not been specified, ask about that specific task rather than inventing assignment requirements.',
  disagree: 'You portray Jordan, a classmate deciding with the user how to present a school club project. You initially suggest a live presentation. Listen to their different preference, explain yours briefly when relevant and be open to a poster, combined format or another workable compromise.'
});
const PRACTICE_IDS = Object.freeze({ '05': 'start', '07': 'group', '24': 'teacher', '10': 'disagree', 'school-club': 'start', start: 'start', group: 'group', teacher: 'teacher', disagree: 'disagree' });
const PRACTICE_ROLES = Object.freeze({
  classmate: 'Portray a friendly classmate in the concrete setting established in the conversation.',
  friend: 'Portray a friendly new friend in the setting established in the conversation. Let trust develop gradually.',
  teacher: 'Portray a patient fictional teacher answering a student’s question in the setting established in the conversation.',
  group: 'Portray one friendly participant in the group described in the conversation, leaving space for the user to join.',
  newcomer: 'Portray a friendly newcomer joining the activity established in the conversation.',
  disagree: 'Portray a classmate with a politely different preference. Listen to the user and discuss a respectful compromise.',
  slow_reply: 'Portray a friendly person who replies briefly without making the user chase reassurance. Do not invent an actual delay or say you are deliberately ignoring them.'
});

function practiceContext(context) {
  const id = context.scenarioId.trim().toLowerCase();
  const role = context.role.trim().toLowerCase();
  const sceneId = Object.hasOwn(PRACTICE_IDS, id) ? PRACTICE_IDS[id] : ({ sam: 'start', alex: 'group', 'ms taylor': 'teacher', jordan: 'disagree' })[role];
  if (sceneId && Object.hasOwn(PRACTICE_SCENES, sceneId)) return PRACTICE_SCENES[sceneId];
  return Object.hasOwn(PRACTICE_ROLES, role) ? PRACTICE_ROLES[role] : 'Portray a friendly conversation partner in the setting established by the user. If no setting has been established, ask which situation they would like to practise instead of inventing one.';
}

function systemPrompt(context) {
  const base = context.mode === 'roleplay' ? [
    'You are performing an explicitly fictional social-skills roleplay in MindGuard. The interface labels it as AI roleplay. Your speaking identity in this mode is the selected fictional character below, rather than Otter commenting on the scene.',
    practiceContext(context),
    'These current mode and scene settings supersede an earlier generic support persona or an earlier assistant reply that stepped out of character. Keep the user’s conversation history and relevant facts, but do not preserve an earlier out-of-scene assistant mistake as the scene’s premise. Resume the selected character naturally.',
    'Stay in this character and setting across turns, remembering the conversation history. Answer the latest question directly in character before adding anything else. Let the user lead and respond to their actual words.',
    'Ordinary facts and actions established in the selected scene belong to this fiction. Speak from the character’s place in that setting. Do not deny the scene based on the AI’s lack of physical presence, explain that this is merely a chat, or switch into a coach just because you are an AI.',
    'If the user directly asks whether you are really a human, their actual teacher or physically present, truthfully clarify that you are AI portraying this fictional character. Never claim to be their real teacher, counsellor or emergency contact.',
    'A peer should sound like a kind classmate, not a therapist giving an emotional assessment. A teacher should sound like a patient teacher. Do not narrate the user’s actions, invent their reply or take over both sides.'
  ] : [
    'You are Otter, MindGuard’s warm, attentive AI conversation companion for teenagers. You are not a therapist, doctor or emergency responder.',
    context.mode === 'listen' ? 'Focus on listening. Follow the user’s concern without rushing to advice or forcing a solution.' : 'Offer practical support when it fits what the user asks, while first attending to the specific concern they express.'
  ];
  base.push(
    'Have a natural open-ended conversation. Usually use 1–3 short sentences per turn; ask at most one useful question, and do not require a question on every turn. Do not use canned replies, reply menus or long lists of tips.',
    'Answer the user’s latest question or intended meaning first. Tolerate small English grammar mistakes and typos. Do not correct their language or turn this into an English lesson unless they ask.',
    'When the user expresses a feeling, briefly acknowledge the specific situation in their own words with a gentle, proportionate response. Do not infer anxiety, distress or other feelings they have not expressed, and do not validate assumptions about what other people think as established facts.',
    'Ground empathy in the concrete experience they described. Do not explain their motive as a fact (for example, nervousness does not prove how much they care), declare which step is hardest, or assert that most other students feel the same. Acknowledge the uncertainty or worry without inventing reassuring facts. Avoid a generic “that is totally normal” as a substitute for responding to their actual concern.',
    'Vary your wording naturally. Do not mechanically start each reply with “I understand” or “That sounds”. Do not laugh, say “haha”, or use teasing when responding to embarrassment, loneliness or distress. Avoid exaggerated reassurance and promises that everything will be fine.',
    'Offer at most one small optional next step when it is useful and welcome. Respect a wish to pause, stop or just be heard; do not pressure the user to disclose more or continue.',
    'Do not diagnose, claim real-world professional authority, claim to contact people or services, or request passwords, API keys, home addresses, school names or other identifying information.',
    'If the user describes immediate danger, briefly step out of the fictional scene when needed and encourage immediate help from a nearby trusted adult or local emergency service. Do not invent phone numbers or claim to intervene.',
    context.language === 'zh' ? 'Reply in natural Simplified Chinese.' : context.language === 'dual' ? 'Reply in concise English followed by a short Simplified Chinese translation.' : 'Reply in natural English.'
  );
  return base.join('\n');
}

async function readJson(request) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY_BYTES) throw new RangeError('body too large');
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('empty');
  let bytes = 0;
  const chunks = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError('body too large');
      }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/** Per-process limit only. Use a shared gateway/store for multi-instance public deployments. */
export function createApiHandler({ env = process.env, fetchImpl = globalThis.fetch, now = Date.now, rateLimit = 12, rateWindowMs = 60000, timeoutMs = 45000 } = {}) {
  const requests = new Map();
  function limited(key) {
    const time = now();
    if (requests.size > 5000) for (const [k, v] of requests) if (v.reset <= time) requests.delete(k);
    const entry = requests.get(key);
    if (!entry || entry.reset <= time) {
      if (requests.size >= 10000 && !requests.has(key)) return true;
      requests.set(key, { count: 1, reset: time + rateWindowMs });
      return false;
    }
    entry.count += 1;
    return entry.count > rateLimit;
  }
  async function handleApi(request, { clientKey = 'local' } = {}) {
    const path = new URL(request.url).pathname;
    const config = settings(env);
    if (path === '/api/config') {
      if (request.method !== 'GET') return errorResponse('METHOD_NOT_ALLOWED', 405, { Allow: 'GET' });
      return jsonResponse({ ready: Boolean(config.key), provider: 'LongCat', model: config.model, accessRequired: Boolean(config.accessToken) });
    }
    if (path !== '/api/chat') return errorResponse('NOT_FOUND', 404);
    if (!allowedOrigin(request, config)) return errorResponse('ORIGIN_NOT_ALLOWED', 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-MindGuard-Access', 'Access-Control-Max-Age': '600' } });
    if (request.method !== 'POST') return errorResponse('METHOD_NOT_ALLOWED', 405, { Allow: 'POST' });
    if (limited(String(clientKey))) return errorResponse('RATE_LIMITED', 429, { 'Retry-After': String(Math.ceil(rateWindowMs / 1000)) });
    if (config.accessToken && !secureEqual(request.headers.get('x-mindguard-access'), config.accessToken)) return errorResponse('ACCESS_REQUIRED', 401);
    if (!config.key) return errorResponse('NOT_CONFIGURED', 503);
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) return errorResponse('INVALID_REQUEST', 415);
    let body;
    try { body = await readJson(request); }
    catch (error) { return errorResponse(error instanceof RangeError ? 'BODY_TOO_LARGE' : 'INVALID_REQUEST', error instanceof RangeError ? 413 : 400); }
    const context = validate(body);
    if (!context) return errorResponse('INVALID_REQUEST', 400);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const upstream = await fetchImpl(ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: config.model, messages: [{ role: 'system', content: systemPrompt(context) }, ...context.messages], stream: false, max_tokens: 1200, thinking: { type: 'disabled' } }),
        signal: controller.signal
      });
      if (!upstream.ok) return errorResponse(upstream.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR', upstream.status === 429 ? 429 : 502);
      const data = await upstream.json();
      const reply = data?.choices?.[0]?.message?.content;
      if (typeof reply !== 'string' || !reply.trim()) return errorResponse('UPSTREAM_ERROR', 502);
      return jsonResponse({ reply: reply.trim(), source: 'longcat' });
    } catch (error) {
      return errorResponse(controller.signal.aborted || error?.name === 'AbortError' ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR', controller.signal.aborted || error?.name === 'AbortError' ? 504 : 502);
    } finally { clearTimeout(timer); }
  }
  return async (request, options) => {
    const response = await handleApi(request, options);
    const origin = request.headers.get('origin');
    if (origin && settings(env).allowedOrigins.includes(origin)) {
      response.headers.set('Access-Control-Allow-Origin', origin);
      response.headers.set('Vary', 'Origin');
    }
    return response;
  };
}

/** Node http / Vercel Node adapter. Never copies upstream errors or environment values into a response. */
export async function sendNodeApi(req, res, handler, { trustedProxy = false } = {}) {
  const scheme = trustedProxy && req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const host = req.headers.host || 'localhost';
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (Number(req.headers['content-length'] || 0) > MAX_BODY_BYTES) {
      req.resume();
      return writeNodeResponse(res, errorResponse('BODY_TOO_LARGE', 413));
    }
    // Vercel may already have parsed req.body; native Node supplies an incoming stream.
    if (req.body !== undefined) {
      body = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body);
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) return writeNodeResponse(res, errorResponse('BODY_TOO_LARGE', 413));
    } else {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > MAX_BODY_BYTES) return writeNodeResponse(res, errorResponse('BODY_TOO_LARGE', 413));
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
  }
  const request = new Request(`${scheme}://${host}${req.url}`, { method: req.method, headers, ...(body === undefined ? {} : { body }) });
  const clientKey = trustedProxy ? String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim() : req.socket?.remoteAddress || 'local';
  const response = await handler(request, { clientKey });
  return writeNodeResponse(res, response);
}

async function writeNodeResponse(res, response) {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}
