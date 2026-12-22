import {copyFile, mkdir, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import catalog from '../content/catalog.mjs';
import {labels} from '../content/interface.mjs';
import {studioHome} from '../site/studio-home.mjs';
import {framedPhoto} from '../david-lee-studio/dist/artwork-crop.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.resolve(process.argv[2] || path.join(root, 'public'));
// Older builds copied third-party reference files into this directory.
const previousAssets = await readdir(path.join(out, 'studio-assets/assets')).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
if (previousAssets.length) throw new Error('Use a clean output directory without legacy studio-assets/assets.');
const origin = 'https://www.deliba-art.com';
const base = process.env.PAGES_BASE_PATH || '';
if (base && !/^\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(base)) throw new Error('Invalid Pages project path');
const externalContact = base ? origin + '/#contact' : '';
const {items, ui, translations} = catalog;
const locales = Object.keys(ui);
const jazz = items.filter(art => art.category === 'jazz');
const xml = value => String(value).replace(/[&<>"']/g, c =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const local = (lang, route = '/') => (lang === 'en' ? '' : '/' + lang) + route;
const artRoute = art => '/artwork/' + art.slug + '/';
const jazzRoute = art => '/gallery/jazz/' + art.slug + '/';
const thumb = art => art.legacy.replace(/\.jpg$/, '-tn.jpg');
const small = art => '/previews/' + art.id + '-320.jpg';
const social = [
  ['Instagram', 'https://www.instagram.com/geladeliba1/'],
  ['Facebook', 'https://www.facebook.com/gela.deliba'],
  ['PLARTFORM', 'https://plartform.net/artist/gela-delibashvili/1#artist-artworks'],
];
const medium = {
  en: 'Oil and acrylic on canvas', fr: 'Huile et acrylique sur toile', de: 'Öl und Acryl auf Leinwand',
  it: 'Olio e acrilico su tela', da: 'Olie og akryl på lærred', es: 'Óleo y acrílico sobre lienzo',
  pl: 'Olej i akryl na płótnie', cs: 'Olej a akryl na plátně', hr: 'Ulje i akril na platnu',
  ka: 'ზეთი და აკრილი ტილოზე', uk: 'Олія й акрил на полотні',
};
const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
const alternate = (lang, route) => origin + local(lang, route);
const href = (lang, route) => xml(base + local(lang, route));

async function write(target, data) {
  const file = path.join(out, target);
  await mkdir(path.dirname(file), {recursive: true});
  await writeFile(file, data);
}
async function copy(source, target) {
  const file = path.join(out, target);
  await mkdir(path.dirname(file), {recursive: true});
  await copyFile(path.join(root, source), file);
}

function languageMenu(lang, route) {
  const t = ui[lang];
  return `<details class="language">
    <summary aria-label="${xml(t.language.label)}: ${xml(labels[lang].language)}">${lang.toUpperCase()}</summary>
    <ul>${locales.map(code => `<li><a href="${href(code, route)}" hreflang="${code}" lang="${code}"${code === lang ? ' aria-current="page"' : ''}>${xml(labels[code].language)}</a></li>`).join('')}</ul>
  </details>`;
}

function frame(lang, route, {title, description, art, page, scripts = [], canonicalRoute = route, studio = false}) {
  const t = ui[lang];
  const l = labels[lang];
  const canonical = alternate(lang, canonicalRoute);
  const image = origin + (art || items[0]).legacy;
  const person = {'@type': 'Person', name: 'Gela Delibashvili', alternateName: 'Gella Deliba',
    url: origin + '/', sameAs: social.map(([, url]) => url)};
  const schema = art ? {'@type': 'VisualArtwork', name: translations[lang][art.id].title,
    description, image, creator: person, artMedium: medium[lang], url: canonical, inLanguage: lang} :
    route === '/' ? person : null;
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="${base ? 'noindex,follow' : 'index,follow,max-image-preview:large'}">
  <title>${xml(title)}</title>
  <meta name="description" content="${xml(description)}">
  <link rel="canonical" href="${xml(canonical)}">
  ${[...locales, 'x-default'].map(code => `<link rel="alternate" hreflang="${code}" href="${xml(alternate(code === 'x-default' ? 'en' : code, canonicalRoute))}">`).join('\n  ')}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Deliba Art">
  <meta property="og:title" content="${xml(title)}">
  <meta property="og:description" content="${xml(description)}">
  <meta property="og:url" content="${xml(canonical)}">
  <meta property="og:image" content="${xml(image)}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${base}/favicon.svg" type="image/svg+xml">
  ${studio ? `<meta name="theme-color" content="#ffffff">
  <link rel="stylesheet" href="${base}/studio-assets/styles.css">
  <link rel="stylesheet" href="${base}/studio-assets/integration.css">
  <script>try{document.documentElement.dataset.theme=localStorage.getItem('studio-theme')==='dark'?'dark':'light'}catch{}</script>
  <script type="importmap">{"imports":{"three":"${base}/studio-assets/vendor/three.module.js"}}</script>` : `<link rel="stylesheet" href="${base}/site.css">`}
  <link rel="stylesheet" href="${base}/artwork-crop.css">
  ${schema ? `<script type="application/ld+json">${json({'@context': 'https://schema.org', ...schema})}</script>` : ''}
</head>
<body>
  ${studio ? page : `<a class="skip" href="#main">${xml(l.skip)}</a>
  <header class="header shell">
    <a class="brand" href="${href(lang, '/')}">Deliba<span> Art</span></a>
    <nav class="main-nav" aria-label="Deliba Art">
      <a href="${href(lang, '/gallery/')}"${route.startsWith('/gallery/') ? ' aria-current="page"' : ''}>${xml(t.nav.gallery)}</a>
      <a href="${href(lang, '/#about')}">${xml(t.nav.artist)}</a>
      <a href="${href(lang, '/#contact')}">${xml(t.nav.contact)}</a>
    </nav>
    ${languageMenu(lang, route)}
  </header>
  <main id="main" class="shell" tabindex="-1">${page}</main>
  <footer class="footer shell">
    <span>Deliba Art <span class="dot">·</span> Gela Delibashvili</span>
    <a href="${href(lang, '/')}">${xml(l.studio)} <span aria-hidden="true">↗</span></a>
    <div class="social">${social.map(([name, url]) => `<a href="${xml(url)}" rel="me">${name}</a>`).join('')}</div>
  </footer>
  ${scripts.map(script => `<script type="module" src="${base}/${script}"></script>`).join('\n  ')}`}
</body>
</html>\n`;
}

function preview(art, title, {first = false} = {}) {
  const candidates = [base + small(art) + ' 320w', base + thumb(art) + ' ' + art.thumbnailWidth + 'w'];
  return framedPhoto(art, true, `<img src="${xml(base + thumb(art))}" srcset="${xml(candidates.join(', '))}"
    sizes="(max-width: 380px) 90vw, (max-width: 700px) 44vw, (max-width: 1000px) 29vw, 260px"
    width="${art.thumbnailWidth}" height="${art.thumbnailHeight}" alt="${xml(title)}"
    decoding="async"${first ? '' : ' loading="lazy"'}>`);
}

function grid(lang, works, isJazz = false) {
  return `<div class="grid">${works.map((art, index) => {
    const {title, theme} = translations[lang][art.id];
    return `<article class="card"><a href="${href(lang, isJazz ? jazzRoute(art) : artRoute(art))}" aria-label="${xml(title)}">
      <div class="card-image">${preview(art, title, {first: index < 2})}</div>
      <p class="eyebrow">${xml(theme)}</p><h2>${xml(title)}</h2>
    </a></article>`;
  }).join('')}</div>`;
}

function contactForm(lang, route, art, cssClass, selectable = false) {
  const t = ui[lang];
  const l = labels[lang];
  if (externalContact) return `<a class="action" href="${externalContact}">${xml(t.contact.title)} ↗</a>`;
  return `<form${cssClass ? ` class="${cssClass}"` : ''} method="post" action="/api/contact" data-contact-form data-sending="${xml(t.statusSending)}" data-success="${xml(t.statusSuccess)}" data-failure="${xml(t.statusError)}">
      <input type="hidden" name="lang" value="${lang}">
      <input type="hidden" name="returnTo" value="${href(lang, route)}">
      ${art || selectable ? `<input type="hidden" name="artworkId" value="${art?.id || ''}">` : ''}
      <div hidden><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
      <label>${xml(t.form.name)}<input name="name" autocomplete="name" required maxlength="120"></label>
      <label>${xml(t.form.email)}<input name="email" type="email" autocomplete="email" required maxlength="254"></label>
      <label>${xml(t.form.message)}<textarea name="message" rows="5" required minlength="5" maxlength="3000"></textarea></label>
      <p class="${cssClass ? 'enquiry-note' : 'fine'}">${xml(l.telegram)}</p>
      <button class="${cssClass ? 'pill' : 'action'}" type="submit">${xml(t.form.submit)} <span aria-hidden="true">↗</span></button>
      <p class="form-status" role="status"></p>
    </form>`;
}

function contact(lang, route, art) {
  const t = ui[lang];
  const l = labels[lang];
  return `<section class="contact" id="contact">
    <div><p class="eyebrow">${xml(t.contact.eyebrow)}</p>
    <h2>${xml(art ? l.enquire : t.contact.title)}</h2>
    <p>${xml(art ? translations[lang][art.id].title : t.contact.text)}</p></div>
    ${contactForm(lang, route, art)}
  </section>`;
}

function neighbors(lang, art, works, isJazz = false) {
  const index = works.indexOf(art);
  const move = offset => works[(index + offset + works.length) % works.length];
  const l = labels[lang];
  const link = (work, label, symbol) => `<a href="${href(lang, isJazz ? jazzRoute(work) : artRoute(work))}"><span>${symbol} ${xml(label)}</span><strong>${xml(translations[lang][work.id].title)}</strong></a>`;
  return `<nav class="work-nav" aria-label="${xml(isJazz ? 'Jazz' : l.allWork)}">
    ${link(move(-1), l.previous, '←')}
    <a href="${href(lang, isJazz ? '/gallery/jazz/' : '/gallery/')}">${xml(isJazz ? 'Jazz' : l.allWork)}</a>
    ${link(move(1), l.next, '→')}
  </nav>`;
}

const routes = ['/', '/gallery/', '/gallery/jazz/', ...items.map(artRoute)];
for (const lang of locales) {
  const t = ui[lang];
  const l = labels[lang];
  const works = items.map(art => ({...translations[lang][art.id], id: art.id, slug: art.slug,
    thumbnail: base + thumb(art), full: base + art.legacy, width: art.width, height: art.height,
    thumbnailWidth: art.thumbnailWidth, thumbnailHeight: art.thumbnailHeight,
    href: base + local(lang, artRoute(art)), medium: medium[lang]}));
  const home = studioHome({lang, t, l, works,
    settings: {base, externalContact, home: base + local(lang), gallery: base + local(lang, '/gallery/')},
    form: (css, selectable) => contactForm(lang, '/', null, css, selectable),
    language: languageMenu(lang, '/'), socials: social, escape: xml, json});
  const studioPage = frame(lang, '/', {title: t.pageTitle, description: t.pageDescription, page: home, studio: true});
  await write(local(lang) + 'index.html', studioPage);
  await write(local(lang, '/studio/') + 'index.html', studioPage);
  for (const [route, list] of [['/gallery/', items], ['/gallery/jazz/', jazz]]) {
    const filtered = list === jazz;
    const heading = filtered ? 'Jazz' : l.all;
    const gallery = `<div class="page-head"><a class="text-link studio-back" href="${href(lang, '/')}">← ${xml(l.studio)}</a>
      <p class="eyebrow">${xml(t.gallery.eyebrow)}</p><h1>${xml(heading)}</h1></div>
      <nav class="filters" aria-label="${xml(t.nav.gallery)}"><a href="${href(lang, '/gallery/')}"${filtered ? '' : ' aria-current="page"'}>${xml(l.allWork)} <small>${items.length}</small></a>
      <a href="${href(lang, '/gallery/jazz/')}"${filtered ? ' aria-current="page"' : ''}>Jazz <small>${jazz.length}</small></a></nav>
      ${grid(lang, list, filtered)}`;
    await write(local(lang, route) + 'index.html', frame(lang, route, {title: heading + ' | Deliba Art',
      description: t.pageDescription, page: gallery}));
  }
  for (const art of items) {
    const canonicalRoute = artRoute(art);
    const {title, theme, description} = translations[lang][art.id];
    for (const isJazz of (art.category === 'jazz' ? [false, true] : [false])) {
      const route = isJazz ? jazzRoute(art) : canonicalRoute;
      const page = `<div class="artwork">
        <figure><a href="${xml(base + art.legacy)}">${framedPhoto(art, false, `<img src="${xml(base + art.legacy)}" width="${art.width}" height="${art.height}" alt="${xml(title)}" fetchpriority="high">`)}</a></figure>
        <div class="artwork-copy">
          <a class="text-link" href="${href(lang, isJazz ? '/gallery/jazz/' : '/gallery/')}">← ${xml(isJazz ? 'Jazz' : t.nav.gallery)}</a>
          <p class="eyebrow">${xml(theme)}</p><h1>${xml(title)}</h1>
          <p class="fine">Gela Delibashvili · ${xml(medium[lang])}</p>
          <p class="lede">${xml(description)}</p>
          <a class="action" href="${externalContact || '#contact'}">${xml(l.enquire)} <span aria-hidden="true">↗</span></a>
          <a class="action secondary" href="${href(lang, '/?painting=' + art.slug)}">${xml(l.studio)} <span aria-hidden="true">↗</span></a>
        </div>
      </div>
      ${neighbors(lang, art, isJazz ? jazz : items, isJazz)}
      ${contact(lang, route, art)}`;
      await write(local(lang, route) + 'index.html', frame(lang, route, {title: title + ' | Deliba Art',
        description, canonicalRoute, art, page, scripts: base ? [] : ['contact.js']}));
    }
  }
}

for (const art of items) {
  await copy('david-lee-studio/dist' + art.image, art.legacy);
  await copy('david-lee-studio/dist' + art.thumbnail, thumb(art));
  await copy('content' + small(art), small(art));
}
await copy('content/legacy/logo1.svg', 'img/logo1.svg');
await copy('content/legacy/google2aa1bfaf2965fa05.html', 'google2aa1bfaf2965fa05.html');
for (const asset of ['site.css', 'contact.js', 'favicon.svg', 'robots.txt']) {
  await copy('site/' + asset, asset);
}
const original = 'david-lee-studio/dist/';
await copy(original + 'artwork-crop.css', 'artwork-crop.css');
for (const module of ['studio.js', 'atelier.js', 'furniture.js', 'alazani.js', 'data.js', 'artwork-crop.js', 'physics.js', 'wordmark-gesture.js',
  'coastal-audio.js', 'window-view.js', 'coast-world.js', 'coast-terrain.js', 'coast-gulls.js',
  'coast-dune-details.js', 'coast-planting.js']) {
  await copy(original + module, 'studio-assets/' + module);
}
for (const relative of ['three.module.js', 'BufferGeometryUtils.js', 'cannon-es.js',
  'THREE-LICENSE.txt', 'CANNON-LICENSE.txt', 'LICENSES.txt']) {
  await copy(original + 'vendor/' + relative, 'studio-assets/vendor/' + relative);
}
await copy(original + 'styles.css', 'studio-assets/styles.css');
await copy('site/studio-app.js', 'studio-assets/app.js');
await copy('site/studio-integration.css', 'studio-assets/integration.css');
const siteMap = routes.flatMap(route => locales.map(lang => `  <url>
    <loc>${xml(alternate(lang, route))}</loc>
    ${[...locales, 'x-default'].map(code => `<xhtml:link rel="alternate" hreflang="${code}" href="${xml(alternate(code === 'x-default' ? 'en' : code, route))}" />`).join('\n    ')}
  </url>`)).join('\n');
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${siteMap}
</urlset>\n`);

console.log(`Built ${routes.length * locales.length} canonical pages, ${jazz.length * locales.length} jazz views and ${locales.length} studio aliases in ${out}`);
