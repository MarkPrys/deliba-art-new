import {artist,artworks as initialArtworks,exhibitions,wrapIndex} from './data.js';
import {displayArtwork} from './artwork-crop.js';
import {bindWordmarkGesture} from './wordmark-gesture.js';
import {createCoastalAudio} from './coastal-audio.js';

const $ = (selector, context=document) => context.querySelector(selector);
const $$ = (selector, context=document) => [...context.querySelectorAll(selector)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {get(key){try{return localStorage.getItem(key)}catch{return null}},set(key,value){try{localStorage.setItem(key,value)}catch{}}};
const loader = $('.loader');
loader.dataset.progress = '00%';
let studio;
let loadingDone = false;
let roomActive = false;
let savedScroll = 0;
let isGallery = false;
let returnScroll = 0;
let landscapeUnlocked = false;
let landscapeRevealed = false;
let landscapeOpenedRoom = false;
let landscapeStartScroll = 0;
let coastalMuted = false;
const coastalAudio = createCoastalAudio();
const soundToggle = $('.sound-toggle');
const status = $('#status-message');
const priceFormat = new Intl.NumberFormat('en', {style:'currency',currency:'EUR',maximumFractionDigits:2,minimumFractionDigits:0});
const dimensionsOf = art => art.width != null && art.height != null ? `${art.width} × ${art.height} cm` : '';
const priceOf = art => art.price == null ? '' : priceFormat.format(art.price);
let catalogueUnavailable = false;

async function loadArtworks(){
  try {
    const response=await fetch('/api/artworks',{signal:AbortSignal.timeout(3000)});
    if(response.status===404)return initialArtworks;
    if(!response.ok)throw new Error('Catalogue unavailable');
    if(!response.headers.get('content-type')?.includes('application/json'))return initialArtworks;
    const items=await response.json();
    if(!Array.isArray(items))throw new Error('Invalid catalogue');
    return items;
  } catch {
    catalogueUnavailable=true;
    return [];
  }
}

const artworks=await loadArtworks();
const featuredArtworks=artworks.slice(0,6);
if(artworks[0]){
  displayArtwork($('#fallback-artwork'),artworks[0].image);
}else{
  $('#change-painting').hidden=true;
}

function finishLoading(){
  if(loadingDone)return;
  loadingDone=true;
  loader.dataset.progress='100%';
  loader.classList.add('done');
  $$('.hero .reveal').forEach((el,i)=>setTimeout(()=>el.classList.add('in-view'),i*120));
  setTimeout(()=>{if(!store.get('studio-notice'))$('.cookie-notice').hidden=false},1600);
}
// The rest of the site stays available if WebGL or a decoder is unsupported.
const loadingTimeout=setTimeout(finishLoading,12000);

function card(art,index){
  const button=document.createElement('button');
  button.className='art-card';
  button.type='button';
  button.dataset.art=String(index);
  button.setAttribute('aria-label',`View ${art.title} by ${artist.name}`);
  button.innerHTML='<div class="art-card-head"><span></span><span></span></div><div class="art-image"><img loading="lazy" decoding="async"><span class="view-label">VIEW WORK ↗</span></div><div class="art-card-foot"><span class="art-state"></span><span></span></div>';
  const [title,number]=$$('.art-card-head span',button);
  title.textContent=art.title;
  number.textContent=String(index+1).padStart(2,'0');
  const image=$('img',button);
  displayArtwork(image,art.thumbnail);
  image.alt=`${art.title} by ${artist.name}`;
  const [details,price]=$$('.art-card-foot span',button);
  details.textContent=dimensionsOf(art)||art.theme||'Original painting';
  price.textContent=priceOf(art)||art.medium||'';
  return button;
}
$('#featured-track').replaceChildren(...featuredArtworks.map(card));
$('#featured-empty').hidden=featuredArtworks.length>0;
if(catalogueUnavailable)$('#featured-empty').textContent='The catalogue is temporarily unavailable.';
function renderGallery(filter='all'){
  const items=artworks.flatMap((art,i)=>filter==='all'||art.category===filter?[card(art,i)]:[]);
  $('#gallery-grid').replaceChildren(...items);
  const empty=$('#gallery-empty');
  empty.hidden=items.length>0;
  empty.textContent= catalogueUnavailable ? 'The catalogue is temporarily unavailable.' :
    filter==='all' ? 'No paintings in the catalogue yet.' : 'No paintings in this category yet.';
  return items.length;
}
renderGallery();
$$('[data-filter]').forEach(button=>{
  const total=artworks.filter(art=>button.dataset.filter==='all'||art.category===button.dataset.filter).length;
  $('span',button).textContent=String(total).padStart(2,'0');
});
$('#exhibition-list').innerHTML=exhibitions.map((ex,i)=>`<article class="exhibition-row"><a href="${ex.url}" ${ex.url==='/gallery'?'data-gallery':ex.url==='#contact'?'data-contact':''} aria-label="Explore ${ex.name}"><span class="ex-location">${ex.location}</span><h3 class="ex-name">${ex.name}</h3><span class="ex-dates">${ex.dates}</span><span class="visit">EXPLORE →</span></a>${artworks[i]?`<div class="ex-preview" aria-hidden="true"><img src="${artworks[i].thumbnail}" alt="" loading="lazy"></div>`:''}</article>`).join('');
$$('.ex-preview img').forEach(image=>displayArtwork(image,image.getAttribute('src')));
$('#artist-biography').textContent=artist.biography;

const track=$('#featured-track');
function trackStep(){
  const [first,second]=track.children;
  return second ? second.offsetLeft-first.offsetLeft : 0;
}
function moveTrack(direction){track.scrollBy({left:trackStep()*direction,behavior:reducedMotion?'instant':'smooth'})}
$('#works-prev').addEventListener('click',()=>moveTrack(-1));
$('#works-next').addEventListener('click',()=>moveTrack(1));
function trackPosition(){
  const max=track.scrollWidth-track.clientWidth;
  const pct=max>0?track.scrollLeft/max:0;
  $('#works-prev').disabled=track.scrollLeft<3;
  $('#works-next').disabled=track.scrollLeft>=max-3;
  $('.track-line span').style.width=`${33+pct*67}%`;
  const index=Math.min(featuredArtworks.length,Math.round(track.scrollLeft/Math.max(1,trackStep()))+1);
  $('.track-footer').hidden=featuredArtworks.length===0;
  $('#track-position').textContent=`${String(index).padStart(2,'0')} — ${String(featuredArtworks.length).padStart(2,'0')}`;
}
track.addEventListener('scroll',trackPosition,{passive:true});
track.addEventListener('keydown',event=>{if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();moveTrack(event.key==='ArrowRight'?1:-1)}});
window.addEventListener('resize',trackPosition,{passive:true});
trackPosition();

const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('in-view');observer.unobserve(entry.target)}}),{threshold:.12});
$$('.reveal').forEach(el=>observer.observe(el));

function showGallery(open, push=true){
  if(roomActive)toggleRoom(false);
  if(open&&!isGallery)returnScroll=window.scrollY;
  isGallery=open;
  $('#gallery-view').hidden=!open;
  $('#home-view').hidden=open;
  document.body.classList.toggle('gallery-open',open);
  document.title=open?`All Work — ${artist.name}`:`${artist.name} — Artist & Studio`;
  if(push)history.pushState({gallery:open},'',open?'/gallery':'/');
  window.scrollTo({top:open?0:returnScroll,behavior:'instant'});
  if(push)(open?$('#gallery-heading'):$('#hero-heading')).focus({preventScroll:true});
  studio?.setGallery(open);
  updateCoastalAudio();
}

const galleryWipe=$('.gallery-wipe');
const gallerySheet=$('.gallery-wipe-sheet',galleryWipe);
let galleryTransition=null;

function stopGalleryTransition(){
  const transition=galleryTransition;
  galleryTransition=null;
  transition?.animation?.cancel();
  galleryWipe.hidden=true;
  document.body.classList.remove('gallery-transitioning');
}

async function enterGallery(){
  if(isGallery||galleryTransition)return;
  if(reducedMotion||typeof gallerySheet.animate!=='function'){
    showGallery(true);
    return;
  }
  const transition={animation:null};
  galleryTransition=transition;
  studio?.hideCursor();
  galleryWipe.hidden=false;
  document.body.classList.add('gallery-transitioning');

  try{
    const cover=gallerySheet.animate(
      [{transform:'translateY(100%)'},{transform:'translateY(0%)'}],
      {duration:420,easing:'cubic-bezier(.7,0,.28,1)',fill:'both'},
    );
    transition.animation=cover;
    await cover.finished;
    if(galleryTransition!==transition)return;

    showGallery(true);
    transition.animation=gallerySheet.animate(
      [{transform:'translateY(0%)'},{transform:'translateY(-100%)'}],
      {duration:540,easing:'cubic-bezier(.77,0,.24,1)',fill:'both'},
    );
    cover.cancel();
    await transition.animation.finished;
  }catch{
    if(galleryTransition===transition&&!isGallery)showGallery(true);
  }finally{
    if(galleryTransition===transition)stopGalleryTransition();
  }
}

$('#gallery-heading').tabIndex=-1;
$('#hero-heading').tabIndex=-1;
document.addEventListener('click',event=>{
  if(galleryTransition){event.preventDefault();return}
  if(event.target.closest('[data-contact]')){event.preventDefault();openEnquiry();return}
  const gallery=event.target.closest('[data-gallery]');
  const home=event.target.closest('[data-home], .wordmark');
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  if(gallery){event.preventDefault();void enterGallery();return}
  if(home){event.preventDefault();if(isGallery)showGallery(false);else window.scrollTo({top:0,behavior:reducedMotion?'instant':'smooth'})}
  const nav=event.target.closest('.main-nav a, .scroll-cue');
  if(nav){if(isGallery){showGallery(false);returnScroll=0}if(roomActive)toggleRoom(false)}
  const art=event.target.closest('[data-art]');
  if(art)openArtwork(Number(art.dataset.art),art);
});
window.addEventListener('popstate',()=>{
  if(galleryTransition)stopGalleryTransition();
  showGallery(location.pathname.replace(/\/$/,'')==='/gallery',false);
});
if(location.pathname.replace(/\/$/,'')==='/gallery')showGallery(true,false);
$$('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
  $$('[data-filter]').forEach(el=>{el.classList.toggle('active',el===button);el.setAttribute('aria-pressed',String(el===button))});
  status.textContent=`${renderGallery(button.dataset.filter)} artworks shown.`;
}));

const dialog=$('#art-dialog');
let artIndex=0;
let previousFocus;
const closeButton=$('#close-art');
closeButton.setAttribute('aria-label','Close artwork');
closeButton.innerHTML='CLOSE (×) <small>(ESC)</small>';
dialog.setAttribute('aria-labelledby','dialog-title');
dialog.setAttribute('aria-describedby','dialog-dimensions');
function renderArtwork(){
  const art=artworks[artIndex];
  displayArtwork($('#dialog-image'),art.image);
  $('#dialog-image').alt=art.title+' by '+artist.name;
  $('#dialog-title').textContent=art.title;
  $('#dialog-dimensions').textContent=dimensionsOf(art)||art.theme||'';
  $('#dialog-medium').textContent=art.medium||'';
  $('#dialog-description').textContent=art.description||'';
  $('#dialog-price').textContent=priceOf(art);
  $('#dialog-price').hidden=art.price==null;
  $('#dialog-number').textContent=`WORK ${String(artIndex+1).padStart(2,'0')} / ${String(artworks.length).padStart(2,'0')}`;
}
function openArtwork(index,trigger){
  artIndex=wrapIndex(index,artworks.length);
  previousFocus=trigger||document.activeElement;
  renderArtwork();
  dialog.showModal();
  dialog.scrollTop=0;
  document.body.classList.add('locked');
  closeButton.focus();
}
function closeArtwork(){dialog.close()}
function nextArtwork(direction){
  if(artworks.length<2)return;
  artIndex=wrapIndex(artIndex+direction,artworks.length);
  renderArtwork();
  dialog.scrollTop=0;
}
closeButton.addEventListener('click',closeArtwork);
$('#previous-art').addEventListener('click',()=>nextArtwork(-1));
$('#next-art').addEventListener('click',()=>nextArtwork(1));
$('#previous-art').disabled=$('#next-art').disabled=artworks.length<2;
dialog.addEventListener('click',event=>{if(event.target===dialog)closeArtwork()});
dialog.addEventListener('close',()=>{document.body.classList.toggle('locked',roomActive||$('#enquiry-dialog').open);previousFocus?.focus({preventScroll:true})});
dialog.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();nextArtwork(event.key==='ArrowRight'?1:-1)}});

const enquiryDialog=$('#enquiry-dialog');
const enquiryForm=$('#enquiry-form');
const enquiryStatus=$('#enquiry-status');
const sendEnquiry=$('#send-enquiry');
let enquiryArtwork=null;
let enquiryFocus;
let enquiryPending=false;

function openEnquiry(art=null){
  if(roomActive)toggleRoom(false);
  enquiryFocus=document.activeElement;
  if(!enquiryPending){
    enquiryArtwork=art;
    enquiryStatus.textContent='';
    enquiryStatus.dataset.state='';
    $('#enquiry-selection').hidden=!art;
    if(art){
      displayArtwork($('#enquiry-image'),art.thumbnail);
      $('#enquiry-image').alt=art.title;
      $('#enquiry-art-title').textContent=art.title;
      $('#enquiry-art-medium').textContent=[dimensionsOf(art)||art.medium,priceOf(art)].filter(Boolean).join(' · ');
    }
    $('#enquiry-message').value=art?`Hello, I would like to know more about “${art.title}”.`:'';
  }
  enquiryDialog.showModal();
  document.body.classList.add('locked');
  $('#enquiry-name').focus({preventScroll:true});
}
$('#enquire-art').addEventListener('click',()=>openEnquiry(artworks[artIndex]));
$('#close-enquiry').addEventListener('click',()=>enquiryDialog.close());
enquiryDialog.addEventListener('click',event=>{if(event.target===enquiryDialog)enquiryDialog.close()});
enquiryDialog.addEventListener('close',()=>{
  document.body.classList.toggle('locked',roomActive||dialog.open);
  enquiryFocus?.focus({preventScroll:true});
});
enquiryForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(enquiryPending||!enquiryForm.reportValidity())return;
  enquiryPending=true;
  sendEnquiry.disabled=true;
  enquiryForm.setAttribute('aria-busy','true');
  enquiryStatus.textContent='SENDING YOUR ENQUIRY…';
  enquiryStatus.dataset.state='pending';
  try{
    const response=await fetch('/api/contact',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      signal:AbortSignal.timeout(20000),
      body:JSON.stringify({name:$('#enquiry-name').value.trim(),email:$('#enquiry-email').value.trim(),message:$('#enquiry-message').value.trim(),artworkId:enquiryArtwork?.id||null}),
    });
    const result=await response.json();
    if(!response.ok||result.ok!==true)throw new Error('Enquiry not accepted');
    enquiryStatus.textContent='THANK YOU. YOUR ENQUIRY HAS BEEN SENT.';
    enquiryStatus.dataset.state='success';
    enquiryForm.reset();
  }catch{
    enquiryStatus.textContent='YOUR MESSAGE COULD NOT BE SENT. PLEASE TRY AGAIN. YOUR TEXT HAS BEEN KEPT.';
    enquiryStatus.dataset.state='error';
  }finally{
    enquiryPending=false;
    sendEnquiry.disabled=false;
    enquiryForm.removeAttribute('aria-busy');
  }
});

function updateCoastalAudio(immediate=false){
  const available=coastalAudio.supported&&landscapeRevealed&&!isGallery;
  soundToggle.hidden=!available;
  soundToggle.setAttribute('aria-pressed',String(!coastalMuted));
  soundToggle.textContent=coastalMuted?'SOUND OFF':'SOUND ON';
  if(landscapeUnlocked&&!landscapeRevealed&&!coastalMuted&&!isGallery&&!document.hidden){
    coastalAudio.prepare();
    return;
  }
  coastalAudio.setPlaying(
    Boolean(available&&!coastalMuted&&!document.hidden),
    document.documentElement.dataset.theme==='dark',
    immediate,
  );
}
soundToggle.addEventListener('click',()=>{
  coastalMuted=!coastalMuted;
  updateCoastalAudio();
});

function setTheme(dark){
  document.documentElement.dataset.theme=dark?'dark':'light';
  store.set('studio-theme',dark?'dark':'light');
  $('.theme-toggle').setAttribute('aria-label',`Switch to ${dark?'light':'dark'} theme`);
  $('meta[name="theme-color"]').content=dark?'#101010':'#ffffff';
  studio?.setDark(dark);
  updateCoastalAudio();
}
$('.theme-toggle').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme!=='dark'));
setTheme(document.documentElement.dataset.theme==='dark');
$('#dismiss-notice').addEventListener('click',()=>{store.set('studio-notice','accepted');$('.cookie-notice').hidden=true});

function toggleRoom(force){
  if(!studio?.ready){status.textContent='The interactive studio is still loading.';return}
  const next=typeof force==='boolean'?force:!roomActive;
  if(next===roomActive)return;
  roomActive=next;
  if(next)savedScroll=window.scrollY;
  else landscapeOpenedRoom=false;
  document.body.classList.toggle('rearranging',next);
  document.body.classList.toggle('locked',next);
  $('.main-nav').hidden=next;
  $('.rearrange-nav').hidden=!next;
  $('.rearrange-help').hidden=!next;
  $('.cookie-notice').hidden=true;
  studio.setRearrange(next);
  if(!next){window.scrollTo({top:savedScroll,behavior:'instant'});$('.wordmark').focus({preventScroll:true})}
  else $('#exit-room').focus();
}

function revealLandscape(){
  if(!landscapeUnlocked||!studio?.ready)return;
  if(isGallery)showGallery(false);
  if(!roomActive){
    toggleRoom(true);
    landscapeOpenedRoom=true;
    savedScroll=landscapeStartScroll;
  }
  studio.showWindowLandscape(()=>{
    landscapeRevealed=true;
    updateCoastalAudio();
    status.textContent='The coastal view is now visible.';
  });
}
bindWordmarkGesture($('.wordmark'),$('.wordmark-gesture-hint'),{
  getScroll:()=>isGallery?returnScroll:window.scrollY,
  rearrange(scroll){
    if(isGallery)showGallery(false);
    toggleRoom(true);
    if(roomActive)savedScroll=scroll;
  },
  unlock(scroll){
    landscapeStartScroll=scroll;
    landscapeUnlocked=true;
    updateCoastalAudio();
    revealLandscape();
  },
  close(){
    landscapeUnlocked=false;
    landscapeRevealed=false;
    studio?.hideWindowLandscape();
    if(isGallery)showGallery(false);
    else if(landscapeOpenedRoom)toggleRoom(false);
    updateCoastalAudio();
    status.textContent='The coastal view is now hidden.';
  },
});

$('#exit-room').addEventListener('click',()=>toggleRoom(false));
$('#reset-room').addEventListener('click',()=>{studio?.reset();status.textContent='Studio reset to its original arrangement.'});
$('#change-painting').addEventListener('click',()=>studio?.changePainting());
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&roomActive)toggleRoom(false);
  if(roomActive&&event.key.toLowerCase()==='r'&&!event.metaKey&&!event.ctrlKey)studio?.reset();
});

const characters='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789→↳';
const activeScrambles=new WeakMap();
function scramble(element,text){
  if(reducedMotion){element.textContent=text;return}
  clearInterval(activeScrambles.get(element));
  let step=0;
  const timer=setInterval(()=>{
    element.textContent=[...text].map((letter,i)=>i<step||letter===' '?letter:characters[Math.floor(Math.random()*characters.length)]).join('');
    step+=.7;
    if(step>=text.length){clearInterval(timer);element.textContent=text}
  },30);
  activeScrambles.set(element,timer);
}
$$('[data-scramble]').forEach(el=>{
  const hover=el.closest('.pill, .wordmark')||el;
  hover.addEventListener('mouseenter',()=>scramble(el,el.dataset.scramble));
  hover.addEventListener('focus',()=>scramble(el,el.dataset.scramble));
});
$('.wordmark').addEventListener('mouseenter',()=>{const spans=$$('span',$('.wordmark'));scramble(spans[0],'MY');scramble(spans[1],'ART←')});
$('.wordmark').addEventListener('mouseleave',()=>$$('span',$('.wordmark')).forEach(el=>scramble(el,el.dataset.scramble)));

try{
  const {Studio}=await import('./studio.js');
  studio=new Studio({
    reducedMotion,
    gallery:isGallery,
    artworks:artworks.map((art,i)=>({...art,image:i===0?art.image:art.thumbnail})),
    dark:document.documentElement.dataset.theme==='dark',
    onProgress:value=>{if(!loadingDone)loader.dataset.progress=String(Math.round(value*100)).padStart(2,'0')+'%'},
    onReady:()=>{clearTimeout(loadingTimeout);finishLoading();revealLandscape()},
    onError:error=>{console.error('Studio could not load:',error);document.body.classList.add('scene-error');finishLoading()},
  });
  studio.setGallery(isGallery);
}catch(error){
  console.error('Studio could not initialize:',error);
  document.body.classList.add('scene-error');
  finishLoading();
}
document.addEventListener('visibilitychange',()=>updateCoastalAudio(document.hidden));
window.addEventListener('pagehide',()=>{
  studio?.pause();
  coastalAudio.setPlaying(false,false,true);
});
window.addEventListener('pageshow',()=>{
  studio?.resume();
  updateCoastalAudio();
});
