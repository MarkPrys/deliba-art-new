import {studioLabels} from '../content/studio-interface.mjs';
import {framedPhoto} from '../david-lee-studio/dist/artwork-crop.js';

const themeIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M9 18h6M10 21h4M9 15c0-3-3-3-3-7a6 6 0 0 1 12 0c0 4-3 5-3 7v1H9z"/><path d="M12 0v2M3 3l2 2M19 5l2-2M0 10h3M21 10h3"/></svg>';
const dots = '<svg aria-hidden="true" class="dots" viewBox="0 0 16 16" fill="currentColor"><circle cx="3" cy="3" r="1.5"/><circle cx="12" cy="4" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="3" cy="13" r="1.5"/><circle cx="13" cy="13" r="1.5"/></svg>';

export function studioHome({lang, t, l, works, settings, form, language, socials, escape: e, json}) {
  const s = studioLabels[lang];
  const {home, gallery} = settings;
  const first = works[0];
  const picture = (art, lazy = true) => framedPhoto(art, true,
    `<img src="${e(art.thumbnail)}" width="${art.thumbnailWidth}" height="${art.thumbnailHeight}" alt=""${lazy ? ' loading="lazy" decoding="async"' : ''}>`);
  const icon = (value, css = '') => `<span aria-hidden="true"${css ? ` class="${css}"` : ''}>${value}</span>`;
  const button = (text, id, extra = '') => `<button type="button" class="pill" id="${id}">${e(text)} ${icon(extra)}</button>`;
  const link = (url, text, attributes = '') => `<a class="pill" href="${e(url)}"${attributes}>${e(text)} ${icon('→', 'arrow')}</a>`;
  const cards = works.slice(0, 6).map((art, index) => `<a class="art-card" href="${e(art.href)}" data-art="${art.id}" aria-label="${e(art.title)}">
    <div class="art-card-head"><span>${e(art.title)}</span><span>${String(index + 1).padStart(2, '0')}</span></div>
    <div class="art-image">${picture(art)}
      <span class="view-label">${e(t.hero.ctaPrimary)} ↗</span></div>
    <div class="art-card-foot"><span>${e(art.theme)}</span><span>${e(art.medium)}</span></div>
  </a>`).join('');
  const discover = [
    [gallery, t.nav.gallery, t.gallery.title, works[0], ' data-gallery'],
    ['#about', t.nav.artist, 'Gela Delibashvili', works[1], ''],
    ['#contact', t.nav.contact, t.contact.title, works[2], ''],
  ];
  return `
  <a class="skip-link" href="#main">${e(l.skip)}</a>
  <div class="scene-wrap studio-loading" aria-hidden="true">
    <canvas id="studio-canvas"></canvas>
    <div class="scene-fallback"><div class="fallback-picture">${picture(first, false)}</div></div>
  </div>
  <header class="hud">
    <a class="wordmark" href="${e(home)}" aria-label="Gella Deliba"><span data-scramble="→GELLA">→GELLA</span><span data-scramble="DELIBA">DELIBA</span><small class="wordmark-gesture-hint" role="status" hidden></small></a>
    <div class="hud-top"><span class="studio-location">${e(t.nav.artist)}</span>
      <a href="#contact" data-contact class="email-link" data-scramble="${e(t.contact.title)}">${e(t.contact.title)}</a>
      <div class="hud-controls">${language}<button type="button" class="sound-toggle" aria-pressed="false" hidden>${e(s.soundOff)}</button>
      <button type="button" class="theme-toggle" aria-label="${e(s.dark)}" hidden>${themeIcon}</button></div>
    </div>
    <a class="scroll-cue" href="#about">${e(s.scroll)} ${icon('↓')}</a>
    <nav class="main-nav" aria-label="Deliba Art">
      <button type="button" class="pill rearrange-button" aria-label="${e(s.rearrange)}" aria-pressed="false" disabled hidden><span data-scramble="${e(s.rearrange)}">${e(s.rearrange)}</span>${dots}</button>
      <a class="pill" href="#gallery"><span data-scramble="${e(t.gallery.title)}">${e(t.nav.gallery)}</span>${icon('→', 'arrow')}</a>
      <a class="pill" href="#exhibitions"><span data-scramble="${e(s.explore)}">${e(s.explore)}</span>${icon('→', 'arrow')}</a>
      <a class="pill" href="#contact"><span data-scramble="${e(t.nav.contact)}">${e(t.nav.contact)}</span>${icon('→', 'arrow')}</a>
    </nav>
    <div class="rearrange-nav" hidden>${button(s.reset, 'reset-room', '↺')}${button(s.exit, 'exit-room', '→')}</div>
  </header>
  <main id="main" tabindex="-1">
    <section class="hero" aria-labelledby="hero-heading">
      <div class="hero-copy"><h1 id="hero-heading">↳ ${e(s.welcome)}</h1>${link(gallery, t.nav.gallery, ' data-gallery')}</div>
      <div class="studio-art-controls">
        <a id="studio-artwork" href="${e(first.href)}" aria-live="polite">${e(first.title)}</a>
        <div class="painting-steps" role="group" aria-label="${e(s.change)}" hidden>
          <button type="button" id="previous-painting" aria-label="${e(l.previous)}" aria-keyshortcuts="ArrowLeft">←</button>
          <span id="painting-position" aria-hidden="true"></span>
          <button type="button" id="change-painting" aria-label="${e(l.next)}" aria-keyshortcuts="ArrowRight">→</button>
        </div>
        <p id="studio-failure" hidden>${e(s.fallback)}</p>
      </div>
    </section>
    <section class="intro section" id="about">
      <p class="statement reveal">↳ ${e(t.hero.title)}</p>
      <div class="artist-profile reveal"><span>${e(t.nav.artist)}</span><div><h2>GELA DELIBASHVILI</h2><p>${e(t.hero.text)}</p>
        ${link('#contact', t.contact.title, ' data-contact')}</div></div>
    </section>
    <section id="works" class="works section" aria-labelledby="works-heading">
      <span id="gallery"></span>
      <div class="section-heading reveal"><h2 id="works-heading">${e(t.gallery.title)}</h2>
        <div class="slider-controls" hidden><button type="button" id="works-prev" aria-label="${e(l.previous)}">←</button><button type="button" id="works-next" aria-label="${e(l.next)}">→</button></div>
        ${link(gallery, l.allWork, ' data-gallery')}</div>
      <div class="art-track" id="featured-track" tabindex="0" aria-label="${e(t.gallery.title)}">${cards}</div>
      <div class="track-footer"><span id="track-position">01 — 06</span><div class="track-line"><span></span></div><span>${e(t.gallery.title)}</span></div>
    </section>
    <section id="exhibitions" class="exhibitions section" aria-labelledby="exhibitions-heading">
      <div class="exhibition-intro reveal"><h2 id="exhibitions-heading">${e(s.explore)}</h2><p>↳ ${e(t.pageDescription)}</p></div>
      <div class="exhibition-list">${discover.map(([url, category, title, image, attr]) => `<article class="exhibition-row">
        <a href="${e(url)}"${attr}><span class="ex-location">${e(category)}</span><h3 class="ex-name">${e(title)}</h3><span class="visit">${e(s.explore)} →</span></a>
        <div class="ex-preview" aria-hidden="true">${picture(image)}</div></article>`).join('')}</div>
    </section>
    <footer id="contact" class="contact section">
      <div class="contact-main reveal"><h2>${e(t.contact.title)}</h2>
        <div class="contact-links"><a href="#contact-form" data-contact>↳ ${e(t.contact.title)}</a><a href="#about">↳ ${e(t.nav.artist)}</a></div>
        <div class="socials">${socials.map(([name, url]) => link(url, name, ' rel="me"')).join('')}</div>
        <div class="newsletter"><h3>↳ ${e(t.contact.eyebrow)}</h3><p>${e(t.contact.text)}</p></div>
        <div id="contact-form">${form('enquiry-form')}</div>
      </div>
      <div class="footer-bottom"><span>© <span id="year">${new Date().getFullYear()}</span> DELIBA ART</span><a href="#main">↑ DELIBA ART</a></div>
    </footer>
  </main>
  <div class="rearrange-help" hidden><span>${e(s.rearrange)}</span><p>${e(s.drag)}</p><span class="help-small">Esc · R</span></div>
  <div class="gallery-wipe" aria-hidden="true" hidden><div class="gallery-wipe-sheet"></div></div>
  <p class="sr-only" role="status" id="status-message"></p>
  <dialog id="art-dialog" aria-labelledby="dialog-title">
    <div class="modal-top">${e(t.gallery.title)}</div><button type="button" id="close-art" class="modal-close">${e(s.close)} <small>Esc</small></button>
    <div class="modal-body"><div class="modal-image-wrap"><img id="dialog-image" alt=""></div>
      <div class="modal-info"><span id="dialog-number"></span><h2 id="dialog-title"></h2><p id="dialog-theme"></p><p id="dialog-medium"></p>
        <p id="dialog-description" class="artwork-description"></p>
        ${link(first.href, t.popupSummary, ' id="full-art"')}${link(first.href + '#contact', l.enquire, ' id="enquire-art" data-contact')}</div>
    </div>
    <div class="modal-bottom"><button type="button" id="previous-art">← ${e(l.previous)}</button><button type="button" id="next-art">${e(l.next)} →</button></div>
  </dialog>
  <dialog id="enquiry-dialog" class="enquiry-dialog" aria-labelledby="enquiry-heading">
    <button type="button" id="close-enquiry" class="enquiry-close">${e(s.close)} <small>Esc</small></button>
    <div class="enquiry-layout">
      <div class="enquiry-context"><span>DELIBA ART</span><h2 id="enquiry-heading">${e(t.contact.title)}</h2>
        <p>${e(t.contact.text)}</p><div id="enquiry-selection" hidden><img id="enquiry-image" alt=""><h3 id="enquiry-art-title"></h3><p id="enquiry-art-medium"></p></div></div>
      ${form('enquiry-form', true)}
    </div>
  </dialog>
  <script type="application/json" id="studio-data">${json({works, labels: s})}</script>
  <script type="module" src="/contact.js"></script>
  <script type="module" src="/studio-assets/app.js"></script>`;
}
