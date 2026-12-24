const assetBase = new URL('.', document.currentScript.src);
const redraws = [];
const root = document.documentElement;
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const motionStopped = () => motionPreference.matches || root.dataset.paused === 'true';

// Navigation
const header = document.querySelector('.site-header');
const menuButton = header.querySelector('.menu-toggle');
function setMenu(open) {
  header.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
}
menuButton.addEventListener('click', () => setMenu(!header.classList.contains('is-open')));
header.querySelector('.nav-links').addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
document.addEventListener('click', event => { if (!header.contains(event.target)) setMenu(false); });
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !header.classList.contains('is-open')) return;
  setMenu(false);
  menuButton.focus();
});
matchMedia('(min-width: 901px)').addEventListener('change', () => setMenu(false));
// Films recorded in the real app. Only what is on screen plays.
// Phones get the taller cut of the call
if (matchMedia('(max-width: 760px)').matches) for (const film of document.querySelectorAll('[data-phone]')) {
  film.src = new URL(`assets/app/${film.dataset.phone}.mp4`, assetBase).href;
  film.poster = new URL(`assets/app/${film.dataset.phone}.webp`, assetBase).href;
}
const films = [...document.querySelectorAll('[data-film]')];
const filmsSeen = new Set();
const dialog = document.querySelector('.screenshot-dialog');
const dialogFilm = dialog.querySelector('video');
function filmTurn(film) {
  return !film.dataset.view || film.classList.contains('is-active');
}
function syncFilms() {
  const stopped = motionStopped() || document.hidden || dialog.open;
  for (const film of films) {
    // Without motion, the poster shows how the scene ends.
    if (motionStopped() && !film.currentTime && film.dataset.still) film.poster = film.dataset.still;
    if (!stopped && filmsSeen.has(film) && filmTurn(film)) { if (film.paused) film.play().catch(() => { /* the poster stays */ }); }
    else if (!film.paused) film.pause();
  }
}
const filmWatcher = new IntersectionObserver(entries => {
  for (const entry of entries) entry.isIntersecting ? filmsSeen.add(entry.target) : filmsSeen.delete(entry.target);
  syncFilms();
}, { threshold: .15 });
films.forEach(film => filmWatcher.observe(film));
redraws.push(syncFilms);
function rewind(film) { if (film.currentTime) film.currentTime = 0; }

// Tour: each tab plays its scene and hands over to the next one
const tour = document.querySelector('.tour');
const tabs = [...tour.querySelectorAll('[data-capture]')];
const panel = document.querySelector('#capture-panel');
const views = [...panel.querySelectorAll('[data-view]')];
const currentView = () => views.find(view => view.classList.contains('is-active'));
function selectCapture(tab) {
  panel.setAttribute('aria-labelledby', tab.id);
  for (const view of views) {
    const chosen = view.dataset.view === tab.dataset.capture;
    if (chosen) rewind(view);
    view.classList.toggle('is-active', chosen);
  }
  for (const item of tabs) {
    item.setAttribute('aria-selected', String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
  }
  tour.style.setProperty('--age', '0');
  syncFilms();
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectCapture(tab));
  tab.addEventListener('keydown', event => {
    const next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectCapture(tabs[next]);
    tabs[next].focus();
  });
});
views.forEach((view, index) => {
  view.addEventListener('timeupdate', () => { if (view === currentView() && view.duration) tour.style.setProperty('--age', String(view.currentTime / view.duration)); });
  // Someone reading or using the tour keeps the same scene.
  view.addEventListener('ended', () => selectCapture(tabs[tour.matches(':hover, :focus-within') ? index : (index + 1) % tabs.length]));
});
document.querySelector('.expand-capture').addEventListener('click', () => {
  const view = currentView(), from = view.currentTime;
  dialogFilm.poster = view.dataset.still;
  dialogFilm.src = view.src;
  dialogFilm.setAttribute('aria-label', view.getAttribute('aria-label'));
  dialogFilm.addEventListener('loadedmetadata', () => { dialogFilm.currentTime = from; }, { once: true });
  dialog.showModal();
  syncFilms();
  if (!motionStopped()) dialogFilm.play().catch(() => { /* the controls stay */ });
});
dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => { dialogFilm.pause(); syncFilms(); });

// Live profile, embedded from the real application component
const liveProfile = document.querySelector('#live-profile');
const replay = document.querySelector('.replay-profile');
const profileStatus = document.querySelector('.profile-live-status');
let profileVisible = false, profileAnimated;
function syncProfile(force = false) {
  const animated = profileVisible && !document.hidden && !motionStopped();
  replay.disabled = !animated;
  profileStatus.textContent = motionStopped() ? 'Perfil de demonstração, pausado' : 'Perfil de demonstração';
  if (!force && profileAnimated === animated) return;
  liveProfile.contentWindow?.postMessage({ type: 'lume-profile-control', animated }, location.origin);
  profileAnimated = animated;
}
new IntersectionObserver(([entry]) => {
  profileVisible = entry.intersectionRatio >= .35;
  syncProfile();
}, { threshold: [0, .35] }).observe(liveProfile);
liveProfile.addEventListener('load', () => syncProfile(true));
addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== liveProfile.contentWindow) return;
  if (event.data?.type === 'lume-profile-ready') syncProfile(true);
  if (event.data?.type !== 'lume-profile-size') return;
  const height = event.data.height;
  if (Number.isFinite(height) && height >= 120 && height <= 1600) liveProfile.style.height = Math.ceil(height) + 'px';
});
replay.addEventListener('click', () => {
  if (profileAnimated) liveProfile.contentWindow?.postMessage({ type: 'lume-profile-control', animated: true, replay: true }, location.origin);
});

// One control pauses every film on the page
const motionButton = document.querySelector('.motion-control');
function setMotion(paused) {
  root.dataset.paused = String(paused);
  motionButton.setAttribute('aria-pressed', String(paused));
  motionButton.classList.toggle('is-paused', paused);
  syncMotion();
}
function syncMotion() {
  motionButton.hidden = motionPreference.matches;
  syncProfile();
  redraws.forEach(redraw => redraw());
}
motionButton.addEventListener('click', () => setMotion(root.dataset.paused !== 'true'));
motionPreference.addEventListener('change', syncMotion);
document.addEventListener('visibilitychange', syncMotion);
syncMotion();

// Sky chosen by the visitor
const skyButtons = [...document.querySelectorAll('[data-sky-choice]')];
function setSky(name, remember) {
  root.dataset.sky = name;
  for (const button of skyButtons) button.setAttribute('aria-pressed', String(button.dataset.skyChoice === name));
  if (remember) try { localStorage.setItem('lume-ceu', name); } catch { /* storage may be blocked */ }
}
let savedSky = null;
try { savedSky = localStorage.getItem('lume-ceu'); } catch { /* storage may be blocked */ }
if (skyButtons.some(button => button.dataset.skyChoice === savedSky)) setSky(savedSky, false);
for (const button of skyButtons) button.addEventListener('click', () => setSky(button.dataset.skyChoice, true));

// Everything tied to the scroll position
const tracked = [...document.querySelectorAll('[data-track]')];
const shout = [...document.querySelectorAll('.shout .poster span')];
const words = document.querySelector('[data-words]');
const wordItems = [...words.querySelectorAll('article')];
const within = value => Math.min(1, Math.max(0, value));
function followScroll() {
  const height = innerHeight, still = motionPreference.matches;
  header.classList.toggle('is-scrolled', scrollY > height * .6);
  for (const item of tracked) {
    const box = item.getBoundingClientRect();
    item.style.setProperty('--p', String(still ? .5 : within((height - box.top) / (height + box.height))));
  }
  for (const line of shout) line.style.setProperty('--r', String(still ? 1 : within((height * .98 - line.getBoundingClientRect().top) / (height * .42))));
  const box = words.getBoundingClientRect(), progress = within(-box.top / Math.max(1, box.height - height)) * wordItems.length;
  wordItems.forEach((item, index) => {
    // Each word enters from below, holds, then leaves upward.
    const local = progress - index;
    const enter = index ? within((local + .22) / .22) : 1, leave = index < wordItems.length - 1 ? within((local - .78) / .22) : 0;
    item.style.opacity = String(still ? 1 : enter * (1 - leave));
    item.style.translate = still ? 'none' : `0 ${(1 - enter) * 90 - leave * 90}px`;
  });
}
addEventListener('scroll', followScroll, { passive: true });
addEventListener('resize', followScroll);
motionPreference.addEventListener('change', followScroll);
followScroll();

// Typed prompt and changing phrase run only on screen
const live = new Set();
const liveWatcher = new IntersectionObserver(entries => {
  for (const entry of entries) entry.isIntersecting ? live.add(entry.target) : live.delete(entry.target);
}, { threshold: .1 });
// Prompt and stage phrases
const steps = [...document.querySelectorAll('[data-step]')];
const prompt = document.querySelector('[data-prompt]');
const stageLine = document.querySelector('[data-reel]');
const prompts = ['Chamar a turma pra jogar', 'Entrar na call de hoje', 'Trocar o banner do perfil'];
const phrases = ['a call que vira a noite', 'a partida que todo mundo vê', 'tudo que a sua turma faz'];
[steps[0].parentElement, stageLine].forEach(element => liveWatcher.observe(element));
let stepIndex = 0, stepAge = 0, phraseIndex = 0, phraseAge = 0;
const beat = 50;
setInterval(() => {
  if (document.hidden || motionStopped()) return;
  if (live.has(steps[0].parentElement)) {
    stepAge += beat;
    if (stepAge >= 4200) {
      stepAge = 0;
      stepIndex = (stepIndex + 1) % steps.length;
      steps.forEach((step, index) => step.classList.toggle('is-active', index === stepIndex));
    }
    const shown = prompts[stepIndex].slice(0, Math.ceil((stepAge + beat) / 38));
    if (prompt.textContent !== shown) prompt.textContent = shown;
  }
  if (live.has(stageLine) && (phraseAge += beat) >= 3600) {
    phraseAge = 0;
    phraseIndex = (phraseIndex + 1) % phrases.length;
    stageLine.textContent = phrases[phraseIndex];
    stageLine.animate?.([{ opacity: 0, translate: '0 .25em', filter: 'blur(10px)' }, { opacity: 1, translate: '0 0', filter: 'blur(0)' }], { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}, beat);

(() => {
  const paused = motionStopped;
  // One light sampled at 30 and at 60 frames per second. The trail keeps the
  // difference visible even when motion is paused.
  const demo = document.querySelector('#fps-demo');
  const context = demo.getContext('2d');
  let demoVisible = false, demoHandle = 0, demoPrevious = 0, demoTime = 1.05;
  function drawDemo() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    const width = demo.clientWidth, height = demo.clientHeight;
    if (!width) return;
    if (demo.width !== Math.round(width * scale) || demo.height !== Math.round(height * scale)) {
      demo.width = Math.round(width * scale);
      demo.height = Math.round(height * scale);
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    const radius = Math.min(26, width * .04), inset = radius * 1.3, span = width - inset * 2;
    const place = t => inset + span * (.5 - .5 * Math.cos(t * 2.1));
    for (const [rate, lane, shade] of [[30, .36, '#8fb4cf'], [60, .84, '#6be6ff']]) {
      const now = Math.floor(demoTime * rate) / rate, samples = Math.round(rate * .34);
      context.fillStyle = shade;
      for (let i = samples; i >= 0; i--) {
        const strength = Math.pow(1 - i / (samples + 1), 1.8);
        context.globalAlpha = i ? strength * .4 : 1;
        context.beginPath();
        context.arc(place(now - i / rate), height * lane, i ? radius * (.3 + .55 * strength) : radius, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }
  function demoTick(now) {
    demoHandle = 0;
    if (!demoVisible || document.hidden || paused()) { demoPrevious = 0; return; }
    if (demoPrevious) demoTime += Math.min(.1, (now - demoPrevious) / 1000);
    demoPrevious = now;
    drawDemo();
    demoHandle = requestAnimationFrame(demoTick);
  }
  function syncDemo() {
    cancelAnimationFrame(demoHandle);
    demoPrevious = 0;
    if (demoVisible && !document.hidden && !paused()) demoHandle = requestAnimationFrame(demoTick);
    else drawDemo();
  }
  new ResizeObserver(drawDemo).observe(demo);
  new IntersectionObserver(([entry]) => { demoVisible = entry.isIntersecting; syncDemo(); }).observe(demo);
  redraws.push(syncDemo);
  document.addEventListener('visibilitychange', syncDemo);
})();

const promo = document.querySelector('.promo');
try { promo.hidden = localStorage.getItem('lume-aviso-beta') === 'fechado'; } catch { /* storage may be blocked */ }
promo.querySelector('[data-promo-close]').addEventListener('click', () => {
  promo.hidden = true;
  try { localStorage.setItem('lume-aviso-beta', 'fechado'); } catch { /* storage may be blocked */ }
});
