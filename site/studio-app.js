import {bindWordmarkGesture} from './wordmark-gesture.js';
import {createCoastalAudio} from './coastal-audio.js';
import {displayArtwork} from './artwork-crop.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const {works, labels} = JSON.parse($('#studio-data').textContent);
const painting = new URLSearchParams(location.search).get('painting');
const selected = works.find(art => art.slug === painting);
const studioWorks = (selected ? [selected, ...works.filter(art => art !== selected).slice(0, 6)] : works.slice(0, 7))
  .map((art, index) => ({...art, image: index === 0 ? art.full : art.thumbnail}));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const room = $('.scene-wrap');
const artistLink = $('#studio-artwork');
const artDialog = $('#art-dialog');
const enquiry = $('#enquiry-dialog');
const enquiryForm = enquiry.querySelector('form');
const wordmark = $('.wordmark');
const sound = $('.sound-toggle');
const audio = createCoastalAudio();
const status = $('#status-message');
let studio;
let artIndex;
let artTrigger;
let enquiryTrigger;
let roomActive = false;
let roomScroll = 0;
let coastOpenedRoom = false;
let coastRequested = false;
let coastalScroll = 0;
let coastVisible = false;
let soundEnabled = false;
let navigating = false;

function showArtworkLink(art, index, total) {
  artistLink.href = art.href;
  artistLink.textContent = art.title;
  if (total) $('#painting-position').textContent = [index + 1, total].map(n => String(n).padStart(2, '0')).join(' / ');
}
if (selected) {
  showArtworkLink(selected);
  const fallback = $('.fallback-picture img');
  displayArtwork(fallback, selected.thumbnail, selected);
  fallback.width = selected.thumbnailWidth;
  fallback.height = selected.thumbnailHeight;
}

const theme = () => document.documentElement.dataset.theme === 'dark';
function updateAudio(immediate = false) {
  const available = audio.supported && coastVisible;
  sound.hidden = !available;
  sound.textContent = soundEnabled ? labels.soundOn : labels.soundOff;
  sound.setAttribute('aria-pressed', String(soundEnabled));
  audio.setPlaying(available && soundEnabled && !document.hidden, theme(), immediate);
}
sound.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  updateAudio();
});

const toggleTheme = $('.theme-toggle');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = dark ? '#101010' : '#ffffff';
  toggleTheme.setAttribute('aria-label', dark ? labels.light : labels.dark);
  studio?.setDark(dark);
  updateAudio();
}
setTheme(theme());
toggleTheme.hidden = false;
toggleTheme.addEventListener('click', () => {
  setTheme(!theme());
  try { localStorage.setItem('studio-theme', theme() ? 'dark' : 'light'); } catch {}
});

function updateLock() {
  document.body.classList.toggle('locked', roomActive || artDialog.open || enquiry.open);
}
function setRoom(active) {
  if (!studio?.ready || roomActive === active) return;
  if (active) roomScroll = window.scrollY;
  else coastOpenedRoom = false;
  roomActive = active;
  document.body.classList.toggle('rearranging', active);
  updateLock();
  $('.main-nav').hidden = active;
  $('.rearrange-nav').hidden = !active;
  $('.rearrange-help').hidden = !active;
  $('.rearrange-button').setAttribute('aria-pressed', String(active));
  studio.setRearrange(active);
  if (active) $('#exit-room').focus();
  else {
    window.scrollTo({top: roomScroll, behavior: 'instant'});
    $('.rearrange-button').focus({preventScroll: true});
  }
}
$('.rearrange-button').addEventListener('click', () => setRoom(true));
$('#exit-room').addEventListener('click', () => setRoom(false));
$('#reset-room').addEventListener('click', () => {
  studio?.reset();
  status.textContent = labels.reset;
});
$('#previous-painting').addEventListener('click', () => studio?.changePainting(-1));
$('#change-painting').addEventListener('click', () => studio?.changePainting(1));
document.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.defaultPrevented ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      roomActive || artDialog.open || enquiry.open || !studio?.painting || window.scrollY > innerHeight * .8 ||
      event.target.closest('input, textarea, select, [contenteditable], details')) return;
  event.preventDefault();
  studio.changePainting(event.key === 'ArrowLeft' ? -1 : 1);
});
document.addEventListener('keydown', event => {
  if (!roomActive || artDialog.open || enquiry.open) return;
  if (event.key === 'Escape') setRoom(false);
  if (event.key.toLowerCase() === 'r' && !event.metaKey && !event.ctrlKey) studio?.reset();
});

function showCoast() {
  if (!coastRequested || !studio?.ready) return;
  if (!roomActive) {
    setRoom(true);
    coastOpenedRoom = true;
    roomScroll = coastalScroll;
  }
  studio.showWindowLandscape(() => {
    if (!coastRequested) return;
    coastVisible = true;
    status.textContent = labels.coast;
    updateAudio();
  });
}
bindWordmarkGesture(wordmark, $('.wordmark-gesture-hint'), {
  getScroll: () => window.scrollY,
  holdLabel: labels.hold,
  closeLabel: labels.close + ': ' + labels.coast,
  unlock(scroll) {
    coastalScroll = scroll;
    coastRequested = true;
    showCoast();
  },
  close() {
    coastRequested = coastVisible = false;
    studio?.hideWindowLandscape();
    if (coastOpenedRoom) setRoom(false);
    updateAudio();
  },
});

const track = $('#featured-track');
const trackCount = track.children.length;
const trackPrev = $('#works-prev');
const trackNext = $('#works-next');
const stepSize = () => track.children[1].offsetLeft - track.children[0].offsetLeft;
function moveTrack(direction) {
  track.scrollBy({left: stepSize() * direction, behavior: reducedMotion ? 'instant' : 'smooth'});
}
function trackPosition() {
  const max = track.scrollWidth - track.clientWidth;
  trackPrev.disabled = track.scrollLeft < 3;
  trackNext.disabled = track.scrollLeft >= max - 3;
  $('.track-line span').style.width = `${33 + 67 * (max > 0 ? track.scrollLeft / max : 0)}%`;
  const index = Math.min(trackCount, 1 + Math.round(track.scrollLeft / Math.max(1, stepSize())));
  $('#track-position').textContent = String(index).padStart(2, '0') + ' — ' + String(trackCount).padStart(2, '0');
}
trackPrev.addEventListener('click', () => moveTrack(-1));
trackNext.addEventListener('click', () => moveTrack(1));
track.addEventListener('scroll', trackPosition, {passive: true});
track.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  moveTrack(event.key === 'ArrowRight' ? 1 : -1);
});
$('.slider-controls').hidden = false;
window.addEventListener('resize', trackPosition);
trackPosition();

if (!reducedMotion && typeof IntersectionObserver === 'function') {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      entry.target.classList.add('in-view');
      observer.unobserve(entry.target);
    }
  }, {threshold: .12});
  document.body.classList.add('studio-reveal');
  for (const element of $$('.reveal')) observer.observe(element);
}

function renderArt() {
  const art = works[artIndex];
  const image = $('#dialog-image');
  displayArtwork(image, art.full, art);
  image.alt = art.title;
  $('#dialog-title').textContent = art.title;
  $('#dialog-theme').textContent = art.theme;
  $('#dialog-medium').textContent = art.medium;
  $('#dialog-description').textContent = art.description;
  $('#dialog-number').textContent = String(artIndex + 1).padStart(2, '0') + ' / ' + String(trackCount).padStart(2, '0');
  $('#full-art').href = art.href;
  $('#enquire-art').href = art.href + '#contact';
}
function moveArt(direction) {
  artIndex = (artIndex + direction + trackCount) % trackCount;
  renderArt();
  artDialog.scrollTop = 0;
}
$('#previous-art').addEventListener('click', () => moveArt(-1));
$('#next-art').addEventListener('click', () => moveArt(1));
artDialog.addEventListener('keydown', event => {
  if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !enquiry.open) {
    event.preventDefault();
    moveArt(event.key === 'ArrowRight' ? 1 : -1);
  }
});
$('#close-art').addEventListener('click', () => artDialog.close());
$('#close-enquiry').addEventListener('click', () => enquiry.close());
for (const dialog of [artDialog, enquiry]) {
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    updateLock();
    (dialog === artDialog ? artTrigger : enquiryTrigger)?.focus({preventScroll: true});
  });
}
function openEnquiry(trigger) {
  if (roomActive) setRoom(false);
  enquiryTrigger = trigger;
  const art = trigger.id === 'enquire-art' ? works[artIndex] : null;
  const selection = $('#enquiry-selection');
  if (!enquiryForm.hasAttribute('aria-busy')) {
    selection.hidden = !art;
    if (art) {
      displayArtwork($('#enquiry-image'), art.thumbnail, art);
      $('#enquiry-art-title').textContent = art.title;
      $('#enquiry-art-medium').textContent = art.medium;
    }
    enquiryForm.elements.artworkId.defaultValue = art?.id || '';
    enquiryForm.elements.artworkId.value = art?.id || '';
  }
  enquiry.showModal();
  updateLock();
  enquiryForm.elements.name.focus({preventScroll: true});
}
document.body.classList.toggle('studio-dialogs', typeof enquiry.showModal === 'function');

const wipe = $('.gallery-wipe');
const sheet = $('.gallery-wipe-sheet');
let animation;
function clearNavigation() {
  animation?.cancel();
  wipe.hidden = true;
  navigating = false;
  document.body.classList.remove('gallery-transitioning');
}
async function enterGallery(url) {
  navigating = true;
  studio?.hideCursor();
  document.body.classList.add('gallery-transitioning');
  wipe.hidden = false;
  animation = sheet.animate([{transform: 'translateY(100%)'}, {transform: 'translateY(0)'}], {
    duration: 360, easing: 'cubic-bezier(.7,0,.28,1)', fill: 'both',
  });
  try { await animation.finished; } catch { return; }
  location.assign(url);
}
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a');
  if (!link) return;
  if (link === wordmark) {
    event.preventDefault();
    if (roomActive) setRoom(false);
    window.scrollTo({top: 0, behavior: reducedMotion ? 'instant' : 'smooth'});
  } else if (link.hasAttribute('data-contact') && typeof enquiry.showModal === 'function') {
    event.preventDefault();
    if (!enquiry.open) openEnquiry(link);
  } else if (link.hasAttribute('data-art') && typeof artDialog.showModal === 'function') {
    event.preventDefault();
    artTrigger = link;
    artIndex = works.findIndex(art => art.id === link.dataset.art);
    renderArt();
    artDialog.showModal();
    artDialog.scrollTop = 0;
    updateLock();
    $('#close-art').focus();
  } else if (link.hasAttribute('data-gallery') && !reducedMotion && typeof sheet.animate === 'function') {
    event.preventDefault();
    if (!navigating) void enterGallery(link.href);
  }
});

const scrambleTimers = new WeakMap();
function scramble(element, text) {
  if (reducedMotion) return;
  clearInterval(scrambleTimers.get(element));
  const letters = Array.from(text);
  const alphabet = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789→↳');
  let step = 0;
  const timer = setInterval(() => {
    element.textContent = letters.map((char, index) => index < step || char === ' ' ? char :
      alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    if ((step += 1.4) >= letters.length) {
      clearInterval(timer);
      element.textContent = text;
    }
  }, 24);
  scrambleTimers.set(element, timer);
}
for (const element of $$('[data-scramble]')) {
  const target = element.closest('.pill, .wordmark') || element;
  const visible = element.textContent;
  target.addEventListener('mouseenter', () => scramble(element, visible));
  target.addEventListener('mouseleave', () => scramble(element, visible));
}
const [wordFirst, wordLast] = wordmark.querySelectorAll('span');
wordmark.addEventListener('mouseenter', () => { scramble(wordFirst, 'MY'); scramble(wordLast, 'ART←'); });
wordmark.addEventListener('mouseleave', () => { scramble(wordFirst, '→GELLA'); scramble(wordLast, 'DELIBA'); });

function failed(error) {
  studio?.pause();
  document.body.classList.add('scene-error');
  $('#studio-failure').hidden = false;
  if (error) console.warn('3D studio unavailable:', error.message);
}
const loadingDeadline = setTimeout(() => { $('#studio-failure').hidden = false; }, 12000);
try {
  const {Studio} = await import('./studio.js');
  studio = new Studio({
    dark: theme(),
    reducedMotion,
    artworks: studioWorks,
    onProgress: () => {},
    onReady() {
      clearTimeout(loadingDeadline);
      $('#studio-failure').hidden = true;
      room.classList.remove('studio-loading');
      $('.rearrange-button').hidden = false;
      $('.rearrange-button').disabled = false;
      $('.painting-steps').hidden = studio.textures.length < 2;
      showCoast();
    },
    onError(error) {
      clearTimeout(loadingDeadline);
      failed(error);
    },
    onPaintingChange: showArtworkLink,
  });
} catch (error) {
  clearTimeout(loadingDeadline);
  failed(error);
}
document.addEventListener('visibilitychange', () => updateAudio(document.hidden));
window.addEventListener('pagehide', () => {
  studio?.pause();
  audio.setPlaying(false, false, true);
});
window.addEventListener('pageshow', () => {
  clearNavigation();
  if (studio?.ready) studio.resume();
  updateAudio();
});
