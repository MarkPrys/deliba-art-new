import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

async function startServer(dataDirectory) {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], {
    env: {...process.env, PORT: '0', STUDIO_DATA_DIR: dataDirectory, STUDIO_ADMIN_PASSWORD: ''},
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [chunk] = await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(([code]) => {throw new Error(`Test server exited with code ${code}`)}),
  ]);
  const origin = chunk.toString().trim().replace('Local: http://localhost:', 'http://127.0.0.1:');
  return {
    origin,
    async stop() {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    },
  };
}

test('admin edits the shared catalogue and changes persist across a restart', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'studio-catalog-test-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  let server = await startServer(directory);
  t.after(() => server?.stop());
  let cookie;
  const request = (route, {method = 'GET', body, origin = server.origin, authenticated = true} = {}) => fetch(server.origin + route, {
    method,
    headers: {...(method === 'GET' ? {} : {Origin: origin}), ...(body ? {'Content-Type': 'application/json'} : {}), ...(authenticated && cookie ? {Cookie: cookie} : {})},
    body: body ? JSON.stringify(body) : undefined,
  });
  async function login() {
    const password = (await readFile(path.join(directory, 'admin-password'), 'utf8')).trim();
    const response = await request('/api/admin/session', {method: 'POST', body: {password}});
    assert.equal(response.status, 200);
    const cookieHeader = response.headers.get('set-cookie');
    assert.match(cookieHeader, /HttpOnly; SameSite=Strict/);
    cookie = cookieHeader.split(';', 1)[0];
  }

  assert.equal((await request('/admin')).status, 200);
  const original = await (await request('/api/artworks')).json();
  assert.equal(original.length, 25);
  const imageBase64 = await readFile(new URL('../dist/assets/deliba/umbrella-thumb.jpg', import.meta.url), 'base64');
  const fields = {title: 'Test painting', description: 'Example\nSecond line', width: 30.5, height: 50, price: 100.25, category: 'jazz', imageBase64};
  assert.equal((await request('/api/admin/artworks', {method: 'POST', body: fields})).status, 401);
  assert.equal((await request('/api/admin/session', {method: 'POST', body: {password: 'incorrect'}})).status, 401);
  await login();
  assert.equal((await request('/api/admin/artworks', {method: 'POST', body: fields, origin: 'http://elsewhere.invalid'})).status, 403);
  assert.equal((await request('/api/admin/artworks', {method: 'POST', body: {...fields, height: null}})).status, 400);
  assert.equal((await request('/api/admin/artworks', {method: 'POST', body: {...fields, imageBase64: 'YWJj'}})).status, 400);

  const createdResponse = await request('/api/admin/artworks', {method: 'POST', body: fields});
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  const image = await request(created.image);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.equal(Buffer.from(await image.arrayBuffer()).toString('base64'), imageBase64);
  const route = `/api/admin/artworks/${created.id}`;
  const {imageBase64: _image, ...metadata} = fields;
  const editedResponse = await request(route, {method: 'PUT', body: {...metadata, title: 'Edited painting', description: 'New description', width: 57, height: 40, price: 0}});
  assert.equal(editedResponse.status, 200);
  const edited = await editedResponse.json();
  assert.equal(edited.image, created.image);
  assert.equal(edited.price, 0);
  assert.equal(edited.width, 57);
  assert.equal(edited.height, 40);
  assert.equal(edited.description, 'New description');
  assert.equal(edited.title, 'Edited painting');
  await server.stop();
  server = null;
  server = await startServer(directory);
  const persisted = await (await request('/api/artworks')).json();
  assert.deepEqual(persisted[0], edited);
  assert.equal(persisted.length, original.length + 1);
  assert.equal((await request(route, {method: 'DELETE'})).status, 401);
  await login();
  assert.equal((await request(route, {method: 'DELETE'})).status, 200);
  assert.equal((await request(created.image)).status, 404);
  assert.deepEqual(await (await request('/api/artworks')).json(), original);
  assert.equal((await request('/api/admin/session', {method: 'DELETE'})).status, 200);
  assert.equal((await request('/api/admin/artworks', {method: 'POST', body: fields})).status, 401);
});
