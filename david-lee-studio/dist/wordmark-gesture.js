const tapsRequired = 3;
const roomTaps = 5;
const holdsRequired = 3;
const tapLimit = 280;
const tapGap = 450;
const holdMinimum = 320;
const holdGap = 4500;
const movementLimit = 26;

const modified = event => event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
const moved = (press, event) => Math.hypot(event.clientX - press.x, event.clientY - press.y) > movementLimit;

export function bindWordmarkGesture(wordmark, hint, {unlock, close, rearrange, getScroll, holdLabel = 'HOLD', closeLabel = 'Gella Deliba, close coastal view'}) {
  const homeLabel = wordmark.getAttribute('aria-label');
  let step = 0;
  let quickTaps = 0;
  let lastRelease = 0;
  let startScroll = 0;
  let press = null;
  let consumeClick = false;
  let unlocked = false;
  let hintTimer;

  function showHint(holding = false) {
    hint.hidden = unlocked || step < tapsRequired;
    hint.classList.toggle('holding', holding);
    if (!hint.hidden) hint.textContent = `${holdLabel} 0.4s · ${step - tapsRequired}/${holdsRequired}`;
  }

  function reset() {
    clearTimeout(hintTimer);
    step = 0;
    quickTaps = 0;
    press = null;
    consumeClick = false;
    showHint();
  }

  function waitForHold() {
    clearTimeout(hintTimer);
    showHint();
    hintTimer = setTimeout(reset, holdGap);
  }

  window.addEventListener('pointerdown', event => {
    consumeClick = false;
    if (unlocked) return;
    if (!event.isPrimary || event.button !== 0 || modified(event) || !wordmark.contains(event.target)) {
      reset();
      return;
    }
    const gap = step < tapsRequired ? tapGap : holdGap;
    if (step && event.timeStamp - lastRelease > gap) reset();
    if (!step) startScroll = getScroll();
    if (event.timeStamp - lastRelease > tapGap) quickTaps = 0;
    press = {id: event.pointerId, time: event.timeStamp, x: event.clientX, y: event.clientY, type: event.pointerType};
    if (step >= tapsRequired) {
      clearTimeout(hintTimer);
      event.preventDefault();
      wordmark.setPointerCapture?.(event.pointerId);
      showHint(true);
    }
  });

  window.addEventListener('pointermove', event => {
    if (press?.id === event.pointerId && moved(press, event)) reset();
  }, {passive:true});

  window.addEventListener('pointerup', event => {
    if (press?.id !== event.pointerId) return;
    if (modified(event) || !wordmark.contains(event.target) || moved(press, event)) {
      reset();
      return;
    }
    const duration = event.timeStamp - press.time;
    press = null;
    lastRelease = event.timeStamp;
    // Five quick taps open the room. Three taps followed by holds still reveal the coast.
    quickTaps = duration <= tapLimit ? quickTaps + 1 : 0;
    if (quickTaps === roomTaps) {
      reset();
      consumeClick = true;
      rearrange(startScroll);
      return;
    }
    if (step >= tapsRequired) {
      consumeClick = true;
      if (duration >= holdMinimum) step++;
      if (step === tapsRequired + holdsRequired) {
        unlocked = true;
        wordmark.setAttribute('aria-label', closeLabel);
        showHint();
        unlock(startScroll);
      } else {
        waitForHold();
      }
    } else if (duration <= tapLimit) {
      step++;
      if (step === tapsRequired) waitForHold();
    } else {
      reset();
    }
  });

  wordmark.addEventListener('click', event => {
    const completesHold = consumeClick && event.detail !== 0;
    if (!completesHold && (!unlocked || modified(event))) return;
    consumeClick = false;
    event.preventDefault();
    event.stopPropagation();
    if (completesHold) return;
    unlocked = false;
    wordmark.setAttribute('aria-label', homeLabel);
    reset();
    close();
  });
  wordmark.addEventListener('contextmenu', event => {
    if (press?.type === 'touch' && step >= tapsRequired) event.preventDefault();
  });
  wordmark.addEventListener('dragstart', event => event.preventDefault());
  window.addEventListener('pointercancel', reset);
  window.addEventListener('blur', reset);
}
