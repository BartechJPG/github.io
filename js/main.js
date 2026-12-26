const polish = document.documentElement.lang === 'pl';
const label = document.querySelector('.names > span');
const names = [label.textContent, 'Bartech.jpg'];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let current = 0;

async function changeName() {
  const slide = !reducedMotion.matches && typeof label.animate === 'function';
  const frames = [{ transform: 'translateX(0)' }, { transform: 'translateX(-105%)' }];

  let exit;
  if (slide) {
    exit = label.animate(frames, { duration: 320, easing: 'ease-in', fill: 'forwards' });
    await exit.finished;
  }

  current = 1 - current;
  label.textContent = names[current];

  if (slide) {
    exit.cancel();
    await label.animate(frames.reverse(), {
      delay: 120, duration: 320, easing: 'ease-out', fill: 'backwards'
    }).finished;
  }
  setTimeout(changeName, slide ? 3240 : 4000);
}

setTimeout(changeName, 4000);

// Alternate sides of the original radius to avoid nearly static transitions.
function animateOval() {
  const timers = [];
  function update() {
    timers.forEach(clearInterval);
    timers.length = 0;
    for (const [axis, period] of [['--oval-x', 4000], ['--oval-y', 5000], ['--drift', 6000]]) {
      const style = document.body.style;
      if (reducedMotion.matches || document.hidden) {
        style.removeProperty(axis);
        continue;
      }
      let direction = axis === '--oval-x' ? 1 : -1;
      const vary = () => {
        const drift = axis === '--drift';
        const amount = drift ? 0.75 + Math.random() * 0.25 : 0.16 + Math.random() * 0.06;
        style.setProperty(axis, String((drift ? 0 : 1) + direction * amount));
        direction *= -1;
      };
      vary();
      timers.push(setInterval(vary, period));
    }
  }
  reducedMotion.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  update();
}

const photos = document.querySelector('.photos .slide-track');
const projects = document.querySelector('.projects .slide-track');
// Carry the entry animation across navigation, including local file previews.
document.querySelectorAll('.project-link[href$=".html"]').forEach(link => {
  link.addEventListener('click', event => {
    if (reducedMotion.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    location.assign(link.href + '#from-carousel');
  });
});

const projectHero = document.querySelector('.project-page .photos');
if (projectHero && location.hash === '#from-carousel') {
  history.replaceState(history.state, '', location.href.split('#')[0]);
  if (!reducedMotion.matches) {
    projectHero.classList.add('from-carousel');
    projectHero.style.animationPlayState = 'paused';
    const startSlide = () => { projectHero.style.animationPlayState = 'running'; };
    projectHero.querySelector('img').decode().then(startSlide, startSlide);
  }
}

const indicators = document.querySelector('.slide-dots');
const slideOrder = projects ? Array.from(projects.children) : [];
let switching = false;

function updateIndicators() {
  const active = slideOrder.indexOf(projects.firstElementChild);
  Array.from(indicators.children).forEach((dot, index) => {
    if (index === active) dot.setAttribute('aria-current', 'true');
    else dot.removeAttribute('aria-current');
  });
  indicators.setAttribute('aria-label', polish ? `Slajd ${active + 1} z ${slideOrder.length}` : `Slide ${active + 1} of ${slideOrder.length}`);
}

let carouselTimer;
function restartCarousel() {
  clearInterval(carouselTimer);
  if (!document.hidden) {
    carouselTimer = setInterval(() => {
      if (!projects.contains(document.activeElement)) changeProject(false);
    }, 15000);
  }
}

async function changeProject(backward, drag = null) {
  if (switching) return;
  switching = true;
  projects.dispatchEvent(new Event('slidechange'));
  document.querySelectorAll('.slide-arrow').forEach(button => button.classList.remove('high-contrast'));
  const tracks = [photos, projects];
  const animations = [];
  const previous = projects.firstElementChild;
  try {
    const slide = backward ? photos.lastElementChild : photos.children[1];
    const image = slide.matches('img') ? slide : slide.querySelector('img');
    if (!image.complete) await image.decode();
    if (!image.naturalWidth) return;

    if (backward) {
      for (const track of tracks) track.prepend(track.lastElementChild);
    }
    if (!reducedMotion.matches && photos.animate) {
      for (const track of tracks) {
        animations.push(track.animate(
          [{ transform: `translateX(${(backward ? -100 : 0) + (drag ?? 0)}%)` },
           { transform: backward ? 'translateX(0)' : 'translateX(-100%)' }],
          { duration: drag !== null ? 280 : 900, easing: drag !== null ? 'ease-out' : 'cubic-bezier(.65, 0, .35, 1)',
            fill: 'both' }
        ));
      }
      await Promise.all(animations.map(animation => animation.finished));
    }
    if (!backward) {
      for (const track of tracks) track.append(track.firstElementChild);
    }
    previous.inert = true;
    projects.firstElementChild.inert = false;
    updateIndicators();
  } finally {
    animations.forEach(animation => animation.cancel());
    switching = false;
    checkArrowContrast();
  }
}

// Sample the visible crop under each chevron. Keep the shadow if pixel
// reads are blocked (for example, in some local file previews).
function checkArrowContrast() {
  if (switching) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 5;
  const ctx = canvas.getContext('2d');
  for (const button of document.querySelectorAll('.slide-arrow')) {
    button.classList.remove('high-contrast');
    const box = button.querySelector('svg').getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const slide = photos.firstElementChild;
    const img = slide.matches('img') ? slide : slide.querySelector('img');
    const rect = img.getBoundingClientRect();
    if (!ctx || !img.naturalWidth || x < rect.left || y > rect.bottom) continue;
    const scale = Math.max(img.width / img.naturalWidth, img.height / img.naturalHeight);
    const [px, py] = getComputedStyle(img).objectPosition.split(' ').map(v => parseFloat(v) / 100);
    const sx = ((x - rect.left) / rect.width * img.width + (img.naturalWidth * scale - img.width) * px) / scale;
    const sy = ((y - rect.top) / rect.height * img.height + (img.naturalHeight * scale - img.height) * py) / scale;
    try {
      ctx.drawImage(img, sx - 7 / scale, sy - 12 / scale, 14 / scale, 24 / scale, 0, 0, 5, 5);
      const data = ctx.getImageData(0, 0, 5, 5).data;
      let bright = false;
      for (let i = 0; i < data.length; i += 4) {
        if (0.213 * data[i] + 0.715 * data[i+1] + 0.072 * data[i+2] > 130) bright = true;
      }
      button.classList.toggle('high-contrast', !bright);
    } catch { /* Retain the CSS shadow for unreadable images. */ }
  }
}

if (document.querySelector('.photos') && window.CSS && CSS.registerProperty) animateOval();

if (photos && projects) {
  window.addEventListener('load', checkArrowContrast);
  window.addEventListener('resize', checkArrowContrast);
  slideOrder.forEach(() => indicators.append(document.createElement('span')));
  updateIndicators();
  document.querySelectorAll('.slide-arrow').forEach(button => {
    button.addEventListener('click', () => {
      restartCarousel();
      changeProject(button.classList.contains('previous'));
    });
  });
  const carousel = projects.closest('.landing-carousel');
  const tracks = [photos, projects];
  let swipe;

  function previewDrag(percent) {
    for (const track of tracks) {
      // Reveal the previous slide to the left without moving focus or changing order.
      track.lastElementChild.style.translate = percent > 0 ? `-${track.children.length * 100}% 0` : '';
      track.style.transform = percent ? `translateX(${percent}%)` : '';
    }
  }

  function finishSwipe(event, cancelled = false) {
    if (!swipe || event.pointerId !== swipe.id) return;
    const { x, y, drag } = swipe;
    swipe = null;
    previewDrag(0);
    restartCarousel();
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (cancelled || Math.abs(dx) < Math.max(26, Math.abs(dy) * 1.15)) return;
    changeProject(dx > 0, drag);
  }

  carousel.addEventListener('pointerdown', event => {
    if (swipe) {
      finishSwipe({ pointerId: swipe.id }, true);
      return;
    }
    if (!narrowScreen.matches || !event.isPrimary || event.button !== 0 ||
        switching || event.target.closest('header') || menuToggle?.getAttribute('aria-expanded') === 'true') return;
    clearInterval(carouselTimer);
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, drag: 0 };
  });
  carousel.addEventListener('pointermove', event => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x;
    if (!swipe.drag && (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(event.clientY - swipe.y))) return;
    carousel.setPointerCapture(event.pointerId);
    swipe.drag = Math.max(-100, Math.min(100, dx * 100 / carousel.clientWidth));
    if (!reducedMotion.matches) previewDrag(swipe.drag);
  });
  carousel.addEventListener('pointerup', event => finishSwipe(event));
  carousel.addEventListener('pointercancel', event => finishSwipe(event, true));
  carousel.addEventListener('lostpointercapture', event => {
    if (event.target === carousel) finishSwipe(event, true);
  });

  document.addEventListener('visibilitychange', restartCarousel);
  restartCarousel();
}

const menus = document.querySelectorAll('.project-menu');

function showMenu(active) {
  for (const menu of menus) {
    menu.querySelector('button').setAttribute('aria-expanded', String(menu === active));
    menu.querySelector('ul').inert = menu !== active;
  }
}

const menuToggle = document.querySelector('.menu-toggle');
const narrowScreen = matchMedia('(max-width: 800px)');
const mobileMenu = () => menuToggle && narrowScreen.matches;

function setNavigation(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  showMenu(null);
}

if (menuToggle) {
  const header = menuToggle.closest('header');
  menuToggle.addEventListener('click', () => {
    setNavigation(menuToggle.getAttribute('aria-expanded') !== 'true');
  });
  const closeOutside = event => {
    if (mobileMenu() && !header.contains(event.target)) setNavigation(false);
  };
  document.addEventListener('pointerdown', closeOutside);
  document.addEventListener('focusin', closeOutside);
  narrowScreen.addEventListener('change', () => setNavigation(false));
}

for (const menu of menus) {
  const button = menu.querySelector('button');
  const isOpen = () => button.getAttribute('aria-expanded') === 'true';
  menu.addEventListener('pointerenter', event => {
    if (!mobileMenu() && event.pointerType === 'mouse') showMenu(menu);
  });
  menu.addEventListener('pointerleave', event => {
    if (!mobileMenu() && event.pointerType === 'mouse' && isOpen() && !menu.querySelector('a:focus')) showMenu(null);
  });
  button.addEventListener('click', event => {
    const hover = !mobileMenu() && event.pointerType === 'mouse';
    showMenu(hover || !isOpen() ? menu : null);
  });
  menu.addEventListener('focusout', event => {
    if (!mobileMenu() && isOpen() && !menu.contains(event.relatedTarget)) showMenu(null);
  });
}

document.addEventListener('pointerdown', event => {
  if (!mobileMenu() && !event.target.closest('.project-menu')) showMenu(null);
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const button = document.querySelector('.project-menu button[aria-expanded="true"]');
  if (!button && mobileMenu() && menuToggle.getAttribute('aria-expanded') === 'true') {
    setNavigation(false);
    menuToggle.focus();
  }
  if (button?.parentElement.contains(document.activeElement)) button.focus();
  showMenu(null);
});

if (CSS.supports('selector(:has(*))') && CSS.supports('scale', '1')) {
  const dot = document.createElement('div');
  dot.className = 'cursor-dot';
  dot.setAttribute('aria-hidden', 'true');
  (document.querySelector('.landing-carousel') || document.body).append(dot);
  const surfaces = document.querySelectorAll(
    '.project-link, .contact-link, .project-menu button, .project-links, nav > a > span, .photos-page main, .site-footer, .viewer button, .viewer > span'
  );
  const copies = Array.from(surfaces, surface => {
    const clip = document.createElement(surface.matches('ul') ? 'li' : 'i');
    clip.className = 'cursor-clip';
    clip.setAttribute('aria-hidden', 'true');
    const copy = dot.cloneNode();
    clip.append(copy);
    surface.append(clip);
    return { clip, copy };
  });
  const root = document.documentElement;
  // Move the labels and project arrows so the hover targets and cursor clips stay fixed.
  const textTargets = '.project-menu button:enabled, nav > a[href], .project-link[href], .breadcrumbs a[href], .language-switch a[href]';
  for (const host of document.querySelectorAll(textTargets + ', nav > a > span')) {
    const text = Array.from(host.childNodes).find(node =>
      node.nodeType === Node.TEXT_NODE && node.textContent.trim()
    );
    if (!text) continue;
    const wrapper = document.createElement('span');
    wrapper.className = 'moving-text';
    text.replaceWith(wrapper);
    wrapper.append(text);
  }

  const magneticTargets = textTargets + ', .photo-trigger';
  const heroPhoto = projectHero?.firstElementChild;
  let activeMagnet;
  function followPointer(target) {
    const moving = target?.matches('.project-heading > .photo-trigger') ? heroPhoto : target;
    if (activeMagnet !== moving) {
      activeMagnet?.style.removeProperty('--magnetic-offset');
      activeMagnet = moving;
    }
    if (!target) return;
    const box = target.getBoundingClientRect();
    const dx = (x - box.left - box.width / 2) * 0.135;
    const dy = (y - box.top - box.height / 2) * 0.195;
    const limit = Math.max(1, Math.hypot(dx, dy) / 6);
    moving.style.setProperty('--magnetic-offset', `${dx / limit}px ${dy / limit}px`);
  }
  function hideDot() {
    root.classList.remove('cursor-active');
    followPointer(null);
  }

  let x, y, pendingFrame;
  function paintCursor() {
    pendingFrame = 0;
    if (!root.classList.contains('cursor-active')) return;
    const boxes = copies.map(({ clip }) => clip.getBoundingClientRect());
    followPointer(reducedMotion.matches ? null : document.elementFromPoint(x, y)?.closest(magneticTargets));
    // Keep every layer on the same center, even during growth at viewport edges.
    const cx = Math.max(17, Math.min(x, root.clientWidth - 17));
    const cy = Math.max(17, Math.min(y, root.clientHeight - 17));
    dot.style.translate = `${cx}px ${cy}px`;
    copies.forEach(({ copy }, i) => {
      copy.style.translate = `${cx - boxes[i].left}px ${cy - boxes[i].top}px`;
    });
    if (switching) scheduleCursor();
  }
  function scheduleCursor() {
    if (!pendingFrame) pendingFrame = requestAnimationFrame(paintCursor);
  }

  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return hideDot();
    x = event.clientX;
    y = event.clientY;
    root.classList.add('cursor-active');
    scheduleCursor();
  });
  document.querySelector('.viewer')?.addEventListener('toggle', scheduleCursor);
  window.addEventListener('resize', scheduleCursor);
  window.addEventListener('scroll', scheduleCursor);
  projects?.addEventListener('slidechange', scheduleCursor);
  document.addEventListener('pointerleave', hideDot);
  window.addEventListener('blur', hideDot);
  window.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse') hideDot();
  });
}

const viewer = document.querySelector('.viewer');
if (viewer) {
  const hero = document.querySelector('.project-heading');
  const images = [
    projectHero.querySelector('img'),
    ...document.querySelectorAll('.project-photo, .photo-pair img')
  ];
  const preview = viewer.querySelector('img');
  const counter = viewer.querySelector('span');
  const countText = document.createTextNode('');
  counter.prepend(countText);
  if (images.length === 1) {
    counter.hidden = true;
    viewer.querySelector('.viewer-prev').hidden = true;
    viewer.querySelector('.viewer-next').hidden = true;
  }
  const pointer = document.querySelector('body > .cursor-dot');
  let index = 0;

  function displayPhoto(number) {
    index = (number + images.length) % images.length;
    const source = images[index];
    preview.src = source.src;
    preview.alt = source.alt || (polish ? 'Cegielnia, Dhaka, Bangladesz' : 'Clay Factory, Dhaka, Bangladesh');
    countText.data = `${index + 1} / ${images.length}`;
  }

  images.forEach((image, number) => {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'photo-trigger';
    trigger.setAttribute('aria-label', polish ? `Otwórz zdjęcie ${number + 1} z ${images.length} na pełnym ekranie` : `Open photo ${number + 1} of ${images.length} full screen`);
    trigger.setAttribute('aria-haspopup', 'dialog');
    if (number === 0) {
      hero.prepend(trigger);
    } else {
      if (image.classList.contains('project-photo')) {
        image.classList.remove('project-photo');
        trigger.classList.add('project-photo');
      }
      image.replaceWith(trigger);
      trigger.append(image);
    }
    trigger.addEventListener('click', () => {
      displayPhoto(number);
      if (pointer) viewer.append(pointer);
      viewer.showModal();
    });
  });

  let backdropPress;
  viewer.addEventListener('pointerdown', event => {
    backdropPress = event.target === viewer ? [event.clientX, event.clientY] : null;
  });
  viewer.addEventListener('click', event => {
    if (event.target === viewer && backdropPress &&
        Math.hypot(event.clientX - backdropPress[0], event.clientY - backdropPress[1]) < 10) {
      viewer.close();
    }
    backdropPress = null;
  });
  viewer.querySelector('.viewer-close').onclick = () => viewer.close();
  viewer.querySelector('.viewer-prev').onclick = () => displayPhoto(index - 1);
  viewer.querySelector('.viewer-next').onclick = () => displayPhoto(index + 1);
  viewer.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    displayPhoto(index + (event.key === 'ArrowRight' ? 1 : -1));
  });
  viewer.addEventListener('close', () => {
    if (pointer) document.body.append(pointer);
    preview.removeAttribute('src');
  });

  let start;
  viewer.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  viewer.addEventListener('touchend', event => {
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(50, Math.abs(dy))) displayPhoto(index + (dx < 0 ? 1 : -1));
  });
}
