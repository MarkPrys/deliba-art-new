import catalog from '../content/catalog.mjs';
import {labels} from '../content/interface.mjs';

const maxBytes = 48000;
const windowMs = 10 * 60 * 1000;
const maxRequests = 5;
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const home = lang => lang === 'en' ? '/' : '/' + lang + '/';
const own = (map, key) => typeof key === 'string' && Object.hasOwn(map, key);

function respond(res, status, error, {form = false, lang = 'en', back = home(lang)} = {}) {
  const ok = status === 200;
  const headers = {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'};
  if (!form) {
    res.writeHead(status, {...headers, 'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify(ok ? {ok} : {ok, error}));
    return;
  }
  const t = catalog.ui[lang];
  const message = ok ? t.statusSuccess : t.statusError;
  res.writeHead(status, {...headers, 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex'});
  res.end(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(message)} | Deliba Art</title><link rel="stylesheet" href="/site.css"></head><body><main class="shell page-head"><h1>${esc(message)}</h1><p><a href="${esc(back)}#contact">← ${esc(labels[lang].previous)}</a></p></main></body></html>`);
}

function bodyParser(raw, form) {
  if (Buffer.byteLength(raw) > maxBytes) throw 413;
  return form ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw);
}

async function readBody(req, form) {
  // The Vercel Node runtime may already have parsed the body.
  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) return bodyParser(req.body.toString('utf8'), form);
    if (typeof req.body === 'string') return bodyParser(req.body, form);
    if (Buffer.byteLength(JSON.stringify(req.body) || '') > maxBytes) throw 413;
    return req.body;
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    const data = Buffer.from(chunk);
    bytes += data.length;
    if (bytes > maxBytes) throw 413;
    chunks.push(data);
  }
  return bodyParser(Buffer.concat(chunks).toString('utf8'), form);
}

function clientIdentity(req) {
  if (process.env.VERCEL === '1') {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'local';
}

export function createContactHandler({
  fetcher = (...args) => fetch(...args),
  config = () => ({token: process.env.TELEGRAM_BOT_TOKEN, chatId: process.env.TELEGRAM_CHAT_ID}),
  now = Date.now,
  client = clientIdentity,
} = {}) {
  const limits = new Map();
  return async function contact(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return respond(res, 405, 'Method not allowed');
    }

    const type = (req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
    const form = type === 'application/x-www-form-urlencoded';
    if (type !== 'application/json' && !form) return respond(res, 415, 'Unsupported content type');
    const origin = req.headers.origin;
    if (origin && origin !== `https://${req.headers.host}` && origin !== `http://${req.headers.host}`) {
      return respond(res, 403, 'Invalid request origin', {form});
    }
    if (Number(req.headers['content-length']) > maxBytes) {
      return respond(res, 413, 'Request too large', {form});
    }
    let data;
    try {
      data = await readBody(req, form);
    } catch (error) {
      return respond(res, error === 413 ? 413 : 400, 'Invalid request', {form});
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return respond(res, 400, 'Invalid request', {form});
    }
    const lang = own(catalog.ui, data.lang) ? data.lang : 'en';
    const artwork = data.artworkId && catalog.items.find(art => art.id === data.artworkId);
    const artworkPath = artwork && home(lang) + 'artwork/' + artwork.slug + '/';
    const jazzPath = artwork?.category === 'jazz' && home(lang) + 'gallery/jazz/' + artwork.slug + '/';
    const ctx = {form, lang, back: [artworkPath, jazzPath].filter(Boolean).includes(data.returnTo) ? data.returnTo : home(lang)};
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    const email = typeof data.email === 'string' ? data.email.trim() : '';
    const message = typeof data.message === 'string' ? data.message.trim() : '';
    if (data.website) return respond(res, 400, 'Invalid request', ctx);
    if (!name || name.length > 120 || /[\r\n]/.test(name) ||
        email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        message.length < 5 || message.length > 3000 || (data.artworkId && !artwork)) {
      return respond(res, 400, 'Invalid contact fields', ctx);
    }

    const {token, chatId} = config();
    if (!token?.trim() || !chatId?.trim()) return respond(res, 503, 'Delivery unavailable', ctx);
    const id = client(req);
    const time = now();
    for (const [key, entry] of limits) if (entry.until <= time) limits.delete(key);
    const entry = limits.get(id) || {count: 0, until: time + windowMs};
    if (entry.count >= maxRequests || (!limits.has(id) && limits.size >= 10000)) {
      res.setHeader('Retry-After', String(Math.ceil((entry.until - time) / 1000)));
      return respond(res, 429, 'Too many requests', ctx);
    }
    entry.count += 1;
    limits.set(id, entry);

    const text = [
      'New message from deliba-art.com',
      'Name: ' + name,
      'Email: ' + email,
      'Language: ' + lang,
      ...(artwork ? [
        'Artwork: ' + catalog.translations[lang][artwork.id].title,
        'https://www.deliba-art.com' + artworkPath,
      ] : []),
      '', message,
    ].join('\n');
    if (text.length > 4096) return respond(res, 400, 'Message too long', ctx);

    try {
      const response = await fetcher(`https://api.telegram.org/bot${token.trim()}/sendMessage`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({chat_id: chatId.trim(), text, link_preview_options: {is_disabled: true}}),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok || (await response.json()).ok !== true) throw new Error('Rejected');
    } catch {
      return respond(res, 502, 'Delivery failed', ctx);
    }
    return respond(res, 200, '', ctx);
  };
}

export default createContactHandler();
