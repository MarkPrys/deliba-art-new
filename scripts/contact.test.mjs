import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {test} from 'node:test';
import {createContactHandler} from '../lib/contact.mjs';

const fields = {name: 'Test visitor', email: 'visitor@example.invalid', message: 'Tell me more, please.',
  lang: 'uk', artworkId: 'violinost'};
const config = () => ({token: 'test-token', chatId: 'test-chat'});
const deny = async () => assert.fail('Unexpected outbound request');
const handler = options => createContactHandler({config, fetcher: deny, ...options});

async function request(handle, body = fields, {method = 'POST', type = 'application/json', origin, parsed = false} = {}) {
  const encoded = typeof body === 'string' ? body : type === 'application/x-www-form-urlencoded' ?
    new URLSearchParams(body).toString() : JSON.stringify(body);
  const req = Readable.from([encoded]);
  req.method = method;
  req.headers = {'content-type': type, host: 'localhost:5173', origin};
  if (parsed) req.body = body;
  const res = {headers: {}, setHeader(key, value) { this.headers[key] = value; },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
    end(value) { this.body = this.headers['Content-Type'].startsWith('application/json') ? JSON.parse(value) : value; }};
  await handle(req, res);
  return res;
}

test('delivers artwork context directly to Telegram; accepts normal enquiries and parsed bodies', async () => {
  const seen = [];
  const handle = handler({fetcher: async (target, options) => {
    assert.equal(target, 'https://api.telegram.org/bottest-token/sendMessage');
    assert.equal(options.method, 'POST');
    seen.push(JSON.parse(options.body));
    return Response.json({ok: true});
  }});
  assert.equal((await request(handle, fields, {parsed: true})).body.ok, true);
  assert.equal((await request(handle, {...fields, artworkId: ''})).status, 200);
  assert.match(seen[0].text, /Artwork: Скрипаль\nhttps:\/\/www\.deliba-art\.com\/uk\/artwork\/the-violinost\//);
  assert.equal(seen[0].chat_id, 'test-chat');
  assert.match(seen[1].text, /Tell me more, please\.$/);
  assert.doesNotMatch(seen[1].text, /Artwork:/);
});

test('rejects invalid fields, oversize messages, and cross-origin requests', async () => {
  const handle = handler();
  for (const changes of [{name: ''}, {email: 'invalid'}, {artworkId: 'unknown'},
    {message: 'x'.repeat(3001)}, {website: 'spam'}, {name: 'x\ny'}]) {
    assert.equal((await request(handle, {...fields, ...changes})).status, 400);
  }
  assert.equal((await request(handle, 'not json')).status, 400);
  assert.equal((await request(handle, 'x'.repeat(48001))).status, 413);
  assert.equal((await request(handle, fields, {method: 'GET'})).status, 405);
  assert.equal((await request(handle, fields, {type: 'text/plain'})).status, 415);
  assert.equal((await request(handle, fields, {origin: 'https://other.invalid'})).status, 403);
  assert.equal((await request(handler({config: () => ({})}))).status, 503);
});

test('never reports success on Telegram rejection, invalid response, or network error', async () => {
  for (const fetcher of [async () => Response.json({ok: false}), async () => Response.json({ok: true}, {status: 500}),
    async () => new Response('invalid'), async () => { throw new Error('offline'); }]) {
    const result = await request(handler({fetcher}));
    assert.equal(result.status, 502);
    assert.equal(result.body.ok, false);
  }
});

test('throttles by client and lets clients retry after expiry', async () => {
  let time = 0;
  let calls = 0;
  const handle = handler({now: () => time, fetcher: async () => { calls++; return Response.json({ok: true}); }});
  for (let i = 0; i < 5; i++) assert.equal((await request(handle)).status, 200);
  const result = await request(handle);
  assert.equal(result.status, 429);
  assert.equal(result.headers['Retry-After'], '600');
  assert.equal(calls, 5);
  time += 600000;
  assert.equal((await request(handle)).status, 200);
});

test('native form returns localized feedback and only allows its own return URLs', async () => {
  const handle = handler({fetcher: async () => Response.json({ok: true})});
  const type = 'application/x-www-form-urlencoded';
  const submitted = await request(handle, {...fields, returnTo: '/uk/gallery/jazz/the-violinost/'}, {type});
  assert.equal(submitted.status, 200);
  assert.match(submitted.body, /<html lang="uk">.*\/uk\/gallery\/jazz\/the-violinost\/#contact/);
  const wrong = await request(handle, {...fields, returnTo: '//other.invalid/'}, {type, parsed: true});
  assert.match(wrong.body, /href="\/uk\/#contact"/);
  assert.doesNotMatch(wrong.body, /other\.invalid|Test visitor/);
});
