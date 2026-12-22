import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {readJson, RequestError, sendJson} from './catalog.mjs';

const sessionAge = 8 * 60 * 60;
const retryDelay = 60 * 1000;
const cookieName = 'studio_admin_session';
const hash = value => createHash('sha256').update(value).digest();

export async function createAdmin(directory, catalog, configuredPassword) {
  const passwordFile = path.join(directory, 'admin-password');
  let password = configuredPassword;
  if (!password) {
    await mkdir(directory, {recursive: true, mode: 0o700});
    try {
      password = randomBytes(18).toString('base64url');
      await writeFile(passwordFile, password + '\n', {mode: 0o600, flag: 'wx'});
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      password = (await readFile(passwordFile, 'utf8')).trim();
    }
  }
  if (!password) throw new Error('Studio admin password is empty.');
  const passwordHash = hash(password);
  const sessions = new Map();
  let failedAttempts = 0;
  let retryAt = 0;

  return async function handleAdmin(req, res, pathname) {
    try {
      const now = Date.now();
      for (const [token, expires] of sessions) if (expires <= now) sessions.delete(token);
      const cookie = (req.headers.cookie || '').split('; ').find(value => value.startsWith(`${cookieName}=`));
      const token = cookie?.slice(cookieName.length + 1);
      const authenticated = sessions.has(token);
      const method = req.method;
      const isSession = pathname === '/api/admin/session';
      if (isSession && method === 'GET') {
        sendJson(res, 200, {authenticated});
        return;
      }
      const origin = req.headers.origin;
      const secure = origin === `https://${req.headers.host}`;
      if (!secure && origin !== `http://${req.headers.host}`) throw new RequestError(403, 'Откройте админку на сайте студии.');
      const cookieFlags = `Path=/api/admin; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
      if (isSession && method === 'POST') {
        if (now < retryAt) throw new RequestError(429, 'Слишком много попыток. Попробуйте через минуту.');
        const input = await readJson(req, 4096);
        if (typeof input.password !== 'string' || !timingSafeEqual(hash(input.password), passwordHash)) {
          failedAttempts += 1;
          if (failedAttempts >= 5) {retryAt = now + retryDelay; failedAttempts = 0;}
          throw new RequestError(401, 'Неверный пароль.');
        }
        failedAttempts = 0;
        sessions.delete(token);
        const session = randomBytes(32).toString('base64url');
        sessions.set(session, now + sessionAge * 1000);
        res.setHeader('Set-Cookie', `${cookieName}=${session}; ${cookieFlags}; Max-Age=${sessionAge}`);
        sendJson(res, 200, {authenticated: true});
        return;
      }
      if (isSession && method === 'DELETE') {
        sessions.delete(token);
        res.setHeader('Set-Cookie', `${cookieName}=; ${cookieFlags}; Max-Age=0`);
        sendJson(res, 200, {authenticated: false});
        return;
      }
      if (!authenticated) throw new RequestError(401, 'Войдите в админку.');
      if (pathname === '/api/admin/artworks' && method === 'POST') {
        const body = await readJson(req, 11_250_000);
        sendJson(res, 201, await catalog.save(body));
        return;
      }
      const match = /^\/api\/admin\/artworks\/([a-zA-Z0-9-]{1,64})$/.exec(pathname);
      if (match && method === 'PUT') {
        const body = await readJson(req, 11_250_000);
        sendJson(res, 200, await catalog.save(body, match[1]));
        return;
      }
      if (match && method === 'DELETE') {
        await catalog.remove(match[1]);
        sendJson(res, 200, {ok: true});
        return;
      }
      throw new RequestError(404, 'Действие не найдено.');
    } catch (error) {
      if (!(error instanceof RequestError)) console.error('Studio admin:', error.message);
      sendJson(res, error instanceof RequestError ? error.status : 500, {
        error: error instanceof RequestError ? error.message : 'Не удалось сохранить изменения. Попробуйте ещё раз.',
      });
    }
  };
}
