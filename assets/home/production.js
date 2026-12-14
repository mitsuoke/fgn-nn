'use strict';

const heroProducts = document.querySelector('[data-hero-products]');
if (heroProducts) {
  const loading = heroProducts.querySelector('.maker-loading');
  const images = [...heroProducts.querySelectorAll('img')];
  if (loading && images.some(image => !image.complete)) {
    loading.hidden = false;
    const hideLoading = () => { loading.hidden = true; };
    const timeout = setTimeout(hideLoading, 2000);
    Promise.allSettled(images.map(image => image.decode())).then(() => {
      clearTimeout(timeout);
      hideLoading();
    });
  }
}

const rangeGrid = document.getElementById('range-grid');
const moreProducts = document.querySelector('[data-range-more]');
const visibleProducts = 6;
if (rangeGrid && moreProducts && rangeGrid.children.length > visibleProducts) {
  rangeGrid.classList.add('range-preview');
  const smallScreen = matchMedia('(max-width: 760px)');
  const syncMore = () => { moreProducts.hidden = !smallScreen.matches; };
  syncMore();
  smallScreen.addEventListener('change', syncMore);
  moreProducts.addEventListener('click', () => {
    const next = rangeGrid.querySelectorAll('.range-product:not([hidden])')[visibleProducts];
    smallScreen.removeEventListener('change', syncMore);
    rangeGrid.classList.remove('range-preview');
    next?.focus({preventScroll:true});
    next?.scrollIntoView({block:'nearest'});
    moreProducts.setAttribute('aria-expanded', 'true');
    moreProducts.hidden = true;
  });
}
const factoryGallery = document.getElementById('maker-gallery');
if (factoryGallery) {
  const controls = document.querySelector('.maker-gallery-controls');
  const previous = controls.querySelector('[data-maker-previous]');
  const next = controls.querySelector('[data-maker-next]');
  const [firstPhoto, secondPhoto] = factoryGallery.children;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function scrollGallery(direction) {
    const position = factoryGallery.scrollLeft;
    const end = factoryGallery.scrollWidth - factoryGallery.clientWidth;

    // At either end, wrap without scrolling through all the intervening photos.
    if (direction > 0 && position >= end - 2) {
      factoryGallery.scrollTo({left: 0, behavior: 'instant'});
      return;
    }
    if (direction < 0 && position <= 2) {
      factoryGallery.scrollTo({left: end, behavior: 'instant'});
      return;
    }

    const step = secondPhoto.getBoundingClientRect().left - firstPhoto.getBoundingClientRect().left;
    factoryGallery.scrollBy({left: direction * step, behavior: reducedMotion.matches ? 'instant' : 'smooth'});
  }

  previous.addEventListener('click', () => scrollGallery(-1));
  next.addEventListener('click', () => scrollGallery(1));
  controls.hidden = false;
}

const factoryDialog = document.getElementById('maker-photo-dialog');
if (factoryDialog && typeof factoryDialog.showModal === 'function') {
  const fullPhoto = factoryDialog.querySelector('img');
  const title = document.getElementById('maker-photo-title');
  const closePhoto = factoryDialog.querySelector('.maker-photo-close');

  for (const link of factoryGallery.querySelectorAll('.maker-photo-link')) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', factoryDialog.id);
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      fullPhoto.src = link.href;
      fullPhoto.alt = link.querySelector('img').alt;
      title.textContent = link.nextElementSibling.textContent;
      factoryDialog.showModal();
    });
  }
  closePhoto.addEventListener('click', () => factoryDialog.close());
  factoryDialog.addEventListener('click', event => {
    if (event.target !== factoryDialog) return;
    const bounds = factoryDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) {
      factoryDialog.close();
    }
  });
}

const factoryFilm = document.querySelector('#production-video video');
if (factoryFilm && 'IntersectionObserver' in window) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const filmObserver = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < 0.55) return;
    filmObserver.disconnect();
    if (!reducedMotion.matches && factoryFilm.paused && factoryFilm.muted && factoryFilm.currentTime === 0) {
      factoryFilm.play().catch(() => {
        // The native controls remain available if the browser blocks autoplay.
      });
    }
  }, {threshold: 0.55});
  filmObserver.observe(factoryFilm);
  factoryFilm.addEventListener('play', () => filmObserver.disconnect(), {once: true});
}

const requestFrame = document.querySelector('#request iframe');
if (requestFrame) {
  let example = '';
  function syncQuoteTopic() {
    requestFrame.contentWindow?.postMessage({type:'fgn:quote-example', example}, location.origin);
  }
  requestFrame.addEventListener('load', syncQuoteTopic);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href="#request"]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    example = link.dataset.quoteExample || '';
    syncQuoteTopic();
  });
}
