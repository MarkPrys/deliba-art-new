import {randomUUID} from 'node:crypto';
import {mkdir, readFile, rename, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {artworks as initialArtworks} from './dist/data.js';

const maxImageBytes = 8 * 1024 * 1024;
const uploadPattern = /^\/uploads\/([a-f0-9-]{36}\.(?:jpg|png|webp))$/;
const mimeTypes = {jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp'};

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function readJson(req, limit) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new RequestError(415, 'Ожидаются данные в формате JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn: false})) {
    size += chunk.length;
    if (size > limit) {
      req.resume();
      throw new RequestError(413, 'Файл слишком большой. Максимальный размер — 8 МБ.');
    }
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new RequestError(400, 'Не удалось прочитать данные формы.');
  }
}

export function sendJson(res, status, body) {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end(JSON.stringify(body));
}

function readNumber(value, label, min, max) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || Math.round(value * 100) / 100 !== value) {
    throw new RequestError(400, `${label}: введите допустимое число с точностью до двух знаков.`);
  }
  return value;
}

function validateArtwork(input) {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 120) throw new RequestError(400, 'Укажите название до 120 символов.');
  if (typeof input.description !== 'string' || input.description.length > 4000) {
    throw new RequestError(400, 'Описание должно содержать не более 4000 символов.');
  }
  const width = readNumber(input.width, 'Ширина', .01, 100000);
  const height = readNumber(input.height, 'Высота', .01, 100000);
  if ((width === null) !== (height === null)) throw new RequestError(400, 'Укажите и ширину, и высоту.');
  const price = readNumber(input.price, 'Цена', 0, 10000000);
  if (!['figurative', 'jazz'].includes(input.category)) throw new RequestError(400, 'Выберите категорию.');
  return {title, description: input.description.trim(), width, height, price, category: input.category};
}

function parseImage(encoded) {
  if (typeof encoded !== 'string' || encoded.length > Math.ceil(maxImageBytes / 3) * 4) {
    throw new RequestError(400, 'Выберите изображение размером до 8 МБ.');
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > maxImageBytes || bytes.toString('base64') !== encoded) {
    throw new RequestError(400, 'Не удалось прочитать изображение.');
  }
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) && bytes.toString('ascii', 12, 16) === 'IHDR') {
    return {bytes, extension: 'png'};
  }
  if (bytes.length >= 12 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return {bytes, extension: 'jpg'};
  }
  if (bytes.length >= 16 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    return {bytes, extension: 'webp'};
  }
  throw new RequestError(400, 'Загрузите изображение JPG, PNG или WebP.');
}

export function createCatalog(directory) {
  const indexFile = path.join(directory, 'catalog.json');
  const images = path.join(directory, 'uploads');
  let pending = Promise.resolve();

  async function list() {
    try {
      return JSON.parse(await readFile(indexFile, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return initialArtworks;
    }
  }

  function transaction(change) {
    const result = pending.then(async () => change(await list()));
    pending = result.catch(() => {});
    return result;
  }

  async function write(items) {
    await mkdir(directory, {recursive: true, mode: 0o700});
    const temporary = path.join(directory, `catalog-${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify(items, null, 2) + '\n', {mode: 0o600});
      await rename(temporary, indexFile);
    } finally {
      await unlink(temporary).catch(() => {});
    }
  }

  async function removeImage(imageUrl) {
    const match = uploadPattern.exec(imageUrl || '');
    if (match) await unlink(path.join(images, match[1])).catch(() => {});
  }

  function save(input, id) {
    const fields = validateArtwork(input);
    const image = input.imageBase64 ? parseImage(input.imageBase64) : null;
    if (!id && !image) throw new RequestError(400, 'Загрузите изображение картины.');

    return transaction(async items => {
      const previous = id ? items.find(item => item.id === id) : null;
      if (id && !previous) throw new RequestError(404, 'Картина уже удалена.');
      const artwork = {...previous, id: id ?? randomUUID(), ...fields};
      if (image) {
        await mkdir(images, {recursive: true, mode: 0o700});
        const filename = `${randomUUID()}.${image.extension}`;
        await writeFile(path.join(images, filename), image.bytes, {mode: 0o600, flag: 'wx'});
        artwork.image = artwork.thumbnail = `/uploads/${filename}`;
      }
      try {
        await write(previous ? items.map(item => item.id === id ? artwork : item) : [artwork, ...items]);
      } catch (error) {
        if (image) await removeImage(artwork.image);
        throw error;
      }
      if (previous && image) await removeImage(previous.image);
      return artwork;
    });
  }

  function remove(id) {
    return transaction(async items => {
      const artwork = items.find(item => item.id === id);
      if (!artwork) throw new RequestError(404, 'Картина уже удалена.');
      await write(items.filter(item => item.id !== id));
      await removeImage(artwork.image);
    });
  }

  async function serveImage(req, res, pathname) {
    const match = uploadPattern.exec(pathname);
    if (!match || !['GET', 'HEAD'].includes(req.method)) return false;
    try {
      const bytes = await readFile(path.join(images, match[1]));
      res.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(match[1]).slice(1)],
        'Content-Length': bytes.length,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : bytes);
      return true;
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
  }

  return {list, save, remove, serveImage};
}
