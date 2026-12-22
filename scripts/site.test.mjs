import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, readdir, rm, stat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {after, before, test} from 'node:test';
import {fileURLToPath} from 'node:url';
import catalog from '../content/catalog.mjs';
import {photoBounds} from '../david-lee-studio/dist/artwork-crop.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = await mkdtemp(path.join(os.tmpdir(), 'deliba-build-'));
const origin = 'https://www.deliba-art.com';
const languages = Object.keys(catalog.ui);
const jazz = catalog.items.filter(art => art.category === 'jazz');
const artRoute = art => '/artwork/' + art.slug + '/';
const localized = (lang, route) => (lang === 'en' ? '' : '/' + lang) + route;
const page = (lang, route) => readFile(path.join(out, localized(lang, route), 'index.html'), 'utf8');

before(() => execFileSync(process.execPath, ['scripts/build.mjs', out], {cwd: root}));
after(() => rm(out, {recursive: true, force: true}));

test('all canonical pages contain static content and reciprocal language links', async () => {
  const routes = ['/', '/gallery/', '/gallery/jazz/', ...catalog.items.map(artRoute)];
  assert.equal(languages.length, 11);
  assert.equal(catalog.items.length, 25);
  const map = await readFile(path.join(out, 'sitemap.xml'), 'utf8');
  assert.equal([...map.matchAll(/<loc>/g)].length, routes.length * languages.length);
  for (const route of routes) {
    for (const lang of languages) {
      const url = origin + localized(lang, route);
      const html = await page(lang, route);
      assert(html.includes(`<html lang="${lang}">`), url);
      assert(html.includes(`rel="canonical" href="${url}"`), url);
      assert(html.includes('property="og:title"'), url);
      assert.match(html, /<h1(?:\s|>)/, url);
      assert(map.includes(`<loc>${url}</loc>`), url);
      for (const alt of [...languages, 'x-default']) {
        assert(html.includes(`hreflang="${alt}" href="${origin + localized(alt === 'x-default' ? 'en' : alt, route)}"`), url);
      }
      if (route !== '/') assert(!html.includes('/studio-assets/'), url);
      for (const local of html.matchAll(/(?:src|href)="(\/(?!\/)[^"#?]*)/g)) {
        const target = local[1].endsWith('/') ? local[1] + 'index.html' : local[1];
        assert((await stat(path.join(out, target))).isFile(), `Broken link on ${url}: ${target}`);
      }
    }
  }
  assert.equal((await page('uk', '/gallery/')).match(/class="card"/g).length, 25);
  assert.match(await page('uk', '/artwork/the-violinost/'), /<h1>Скрипаль<\/h1>[\s\S]*Золоті охри/);
  for (const anchor of ['about', 'gallery', 'contact']) assert((await page('en', '/')).includes(`id="${anchor}"`));
});

test('the restored WebGL studio shares real artwork links with the static gallery', async () => {
  for (const lang of languages) {
    const home = await page(lang, '/');
    assert.equal(await page(lang, '/studio/'), home);
    assert.match(home, /<canvas id="studio-canvas"><\/canvas>/);
    assert.doesNotMatch(home, /class="pill rearrange-button"/);
    assert.match(home, /"three":"\/studio-assets\/vendor\/three\.module\.js"/);
    assert.match(home, /src="\/studio-assets\/app\.js"/);
    assert(home.includes(`href="${localized(lang, '/gallery/')}" data-gallery`));
    const data = JSON.parse(home.match(/<script type="application\/json" id="studio-data">(.*?)<\/script>/)[1]);
    assert.deepEqual(data.works.map(work => work.href), catalog.items.map(art => localized(lang, artRoute(art))));
    for (const [index, work] of data.works.entries()) {
      assert.equal(work.title, catalog.translations[lang][catalog.items[index].id].title);
      assert((await stat(path.join(out, work.full))).isFile());
      assert((await stat(path.join(out, work.thumbnail))).isFile());
      const artwork = await page(lang, artRoute(catalog.items[index]));
      assert(artwork.includes(`href="${localized(lang, '/')}?painting=${work.slug}"`));
    }
  }
  for (const required of ['furniture.js', 'coastal-audio.js', 'vendor/three.module.js',
    'vendor/BufferGeometryUtils.js', 'vendor/cannon-es.js', 'physics.js', 'window-view.js',
    'atelier.js', 'alazani.js']) {
    assert((await stat(path.join(out, 'studio-assets', required))).isFile());
  }
});

test('studio and gallery use measured canvas bounds without changing the source photos', async () => {
  const home = await page('uk', '/');
  assert.doesNotMatch(home, /custom-cursor/);
  for (const id of ['previous-painting', 'change-painting']) assert(home.includes(`id="${id}"`));
  const gallery = await page('uk', '/gallery/');
  assert.equal(gallery.match(/class="artwork-crop"/g).length, catalog.items.length);
  assert(!gallery.includes('NaN'));
  for (const art of catalog.items) {
    const detail = await page('uk', artRoute(art));
    assert.match(detail, /<figure>.*class="artwork-crop"/);
    for (const thumbnail of [false, true]) {
      const bounds = photoBounds(art.id, thumbnail);
      assert(bounds, art.id);
      assert(bounds.width > 0 && bounds.left > 0 && bounds.left + bounds.width < 1, art.id);
      assert(bounds.height > 0 && bounds.top > 0 && bounds.top + bounds.height < 1, art.id);
    }
  }
  for (const id of ['harmony', 'graces', 'violinost']) {
    assert.notDeepEqual(photoBounds(id, true), photoBounds(id, false));
  }
});

test('jazz pages keep navigation inside jazz and canonicalize to the original artwork', async () => {
  assert.equal(jazz.length, 6);
  const routes = jazz.map(art => '/gallery/jazz/' + art.slug + '/');
  for (const lang of languages) {
    const gallery = await page(lang, '/gallery/jazz/');
    assert.equal(gallery.match(/class="card"/g).length, jazz.length);
    for (const [index, art] of jazz.entries()) {
      const html = await page(lang, routes[index]);
      const canonical = origin + localized(lang, artRoute(art));
      const nav = html.match(/<nav class="work-nav"[^>]*>([\s\S]+?)<\/nav>/)[1];
      assert(nav.includes(localized(lang, routes[(index + 1) % routes.length])));
      assert(nav.includes(localized(lang, routes[(index + routes.length - 1) % routes.length])));
      assert(html.includes(`rel="canonical" href="${canonical}"`));
      assert(html.includes(`name="artworkId" value="${art.id}"`));
    }
  }
});

test('GitHub Pages serves the gallery and WebGL assets inside the project subdirectory', async () => {
  const base = '/deliba-art-new';
  const dir = await mkdtemp(path.join(os.tmpdir(), 'deliba-pages-'));
  try {
    execFileSync(process.execPath, ['scripts/build.mjs', dir], {
      cwd: root, env: {...process.env, PAGES_BASE_PATH: base},
    });
    const files = new Set(await readdir(dir, {recursive: true}));
    function checkLink(url) {
      assert(url.startsWith(base + '/'), url);
      const target = url.slice(base.length + 1).split(/[?#]/)[0];
      assert(files.has(!target || target.endsWith('/') ? target + 'index.html' : target), url);
    }
    for (const file of files) {
      if (!file.endsWith('.html') || file.startsWith('google')) continue;
      const html = await readFile(path.join(dir, file), 'utf8');
      assert.match(html, /content="noindex,follow"/);
      assert.doesNotMatch(html, /\/api\/contact|<form\b/);
      for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"]*)"/g)) checkLink(url);
      for (const [, set] of html.matchAll(/srcset="([^"]+)"/g)) {
        for (const item of set.split(', ')) checkLink(item.split(' ')[0]);
      }
      if (!html.includes('id="studio-data"')) continue;
      assert(html.includes('https://www.deliba-art.com/#contact'));
      checkLink(JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports.three);
      const data = JSON.parse(html.match(/id="studio-data">(.*?)<\/script>/)[1]);
      assert.equal(data.works.length, 25);
      for (const work of data.works) [work.full, work.thumbnail, work.href].forEach(checkLink);
    }
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});

test('legacy images are byte-identical and only approved assets ship', async () => {
  const legacy = path.join(root, 'david-lee-studio/dist');
  for (const art of catalog.items) {
    const pairs = [[art.legacy, art.image], [art.legacy.replace(/\.jpg$/, '-tn.jpg'), art.thumbnail]];
    for (const [url, original] of pairs) {
      assert((await readFile(path.join(out, url))).equals(await readFile(path.join(legacy, original))), url);
    }
    assert((await stat(path.join(out, 'previews', art.id + '-320.jpg'))).size > 0);
  }
  assert.match(await readFile(path.join(out, 'google2aa1bfaf2965fa05.html'), 'utf8'), /^google-site-verification: google2aa1bfaf2965fa05\.html\s*$/);
  assert.match(await readFile(path.join(out, 'robots.txt'), 'utf8'), /Sitemap: https:\/\/www\.deliba-art\.com\/sitemap\.xml/);
  const files = await readdir(out, {recursive: true});
  assert(!files.some(name => /(^|\/)(admin|\.studio-data|uploads)(\/|$)/.test(name)));
  assert(!files.some(name => /\.(glb|mp3|woff2?|wasm)$|^studio-assets\/assets\//.test(name)));
});
