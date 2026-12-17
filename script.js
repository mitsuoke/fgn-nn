const header = document.querySelector('.site-header');
const menuButton = document.querySelector('.menu-button');
const mobileNav = document.querySelector('.mobile-nav');

const updateHeader = () => header?.classList.toggle('scrolled', window.scrollY > 20);
updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

function setMobileMenu(open) {
  if (!mobileNav) return;
  mobileNav.classList.toggle('open', open);
  menuButton?.classList.toggle('active', open);
  menuButton?.setAttribute('aria-expanded', String(open));
  menuButton?.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  document.body.classList.toggle('menu-open', open);
}

menuButton?.addEventListener('click', () => {
  setMobileMenu(!mobileNav?.classList.contains('open'));
});

mobileNav?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
  setMobileMenu(false);
}));

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.key !== 'Escape' || !mobileNav?.classList.contains('open')) return;
  event.preventDefault();
  setMobileMenu(false);
  menuButton?.focus({ preventScroll: true });
});

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  }), { threshold: 0.08, rootMargin: '0px 0px -40px' });
  document.querySelectorAll('.reveal').forEach((element) => observer.observe(element));
} else {
  document.querySelectorAll('.reveal').forEach((element) => element.classList.add('visible'));
}

const METRIKA_ID = 111744945;
const ANALYTICS_CONSENT_KEY = 'fgn_analytics_consent';
const ANALYTICS_CONSENT_TTL = 365 * 24 * 60 * 60 * 1000;
const QD_IDENTITY_STORAGE_KEY = 'fgn_qd_identity_v1';
const QD_ANALYTICS_STORAGE_KEYS = Object.freeze([
  QD_IDENTITY_STORAGE_KEY,
  'fgn_qd_pending_v1',
  'fgn_qd_completed_v1',
]);
const QD_REVOKE_BRIDGE_PATH = '/forms/qd-revoke.html';
const QD_IDENTITY_ID_PATTERN =
  /^fgnqd_id_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let metrikaLoading = false;
let qdRevokeBridge = null;
let qdRevokeBridgeReady = false;
let pendingQdRevokeIdentity = null;

const reachGoal = (goal) => {
  if (
    analyticsConsent === 'granted' &&
    typeof window.ym === 'function'
  ) {
    window.ym(METRIKA_ID, 'reachGoal', goal);
  }
};

const loadMetrika = () => {
  if (metrikaLoading || typeof window.ym === 'function') return;
  metrikaLoading = true;

  window.ym = window.ym || function metrikaQueue() {
    (window.ym.a = window.ym.a || []).push(arguments);
  };
  window.ym.l = Date.now();

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://mc.yandex.ru/metrika/tag.js?id=${METRIKA_ID}`;
  document.head.appendChild(script);

  window.ym(METRIKA_ID, 'init', {
    clickmap: true,
    accurateTrackBounce: true,
    trackLinks: true,
  });
};

const readAnalyticsChoice = () => {
  try {
    const stored = localStorage.getItem(ANALYTICS_CONSENT_KEY);
    if (!stored) return null;
    const choice = JSON.parse(stored);
    if (!['granted', 'denied'].includes(choice.status) || !Number.isFinite(choice.expiresAt) || choice.expiresAt <= Date.now()) {
      localStorage.removeItem(ANALYTICS_CONSENT_KEY);
      QD_ANALYTICS_STORAGE_KEYS.forEach((key) =>
        localStorage.removeItem(key)
      );
      return null;
    }
    return choice.status;
  } catch (error) {
    try {
      localStorage.removeItem(ANALYTICS_CONSENT_KEY);
      QD_ANALYTICS_STORAGE_KEYS.forEach((key) =>
        localStorage.removeItem(key)
      );
    } catch (storageError) {
      // Storage is unavailable; the visitor will be asked again next time.
    }
    return null;
  }
};

let analyticsConsent = readAnalyticsChoice();

if (analyticsConsent === 'granted') loadMetrika();

const cookieNotice = document.querySelector('#cookie-notice');
const analyticsAccept = document.querySelector('#cookie-analytics-accept');
const analyticsDecline = document.querySelector('#cookie-analytics-decline');
const cookieSettingsButtons = document.querySelectorAll('[data-cookie-settings]');

const showCookieNotice = () => {
  if (!cookieNotice) return;
  cookieNotice.hidden = false;
  requestAnimationFrame(() => cookieNotice.classList.add('shown'));
};

const hideCookieNotice = () => {
  cookieNotice?.classList.remove('shown');
  setTimeout(() => {
    if (cookieNotice) cookieNotice.hidden = true;
  }, 250);
};

if (analyticsConsent !== 'granted' && analyticsConsent !== 'denied') showCookieNotice();

const readQualifiedDemandIdentity = () => {
  try {
    const identityRef = localStorage.getItem(
      QD_IDENTITY_STORAGE_KEY
    );
    return QD_IDENTITY_ID_PATTERN.test(identityRef || '')
      ? identityRef
      : null;
  } catch {
    return null;
  }
};

const ensureQualifiedDemandRevokeBridge = () => {
  if (qdRevokeBridge?.isConnected) {
    return qdRevokeBridge;
  }

  const frame = document.createElement('iframe');
  frame.src = QD_REVOKE_BRIDGE_PATH;
  frame.hidden = true;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('title', 'FGN analytics erasure bridge');
  frame.dataset.qdRevokeBridge = '';
  document.body.appendChild(frame);

  qdRevokeBridge = frame;
  qdRevokeBridgeReady = false;

  return frame;
};

const postQualifiedDemandRevoke = (identityRef) => {
  const frame = ensureQualifiedDemandRevokeBridge();

  if (!qdRevokeBridgeReady) {
    pendingQdRevokeIdentity = identityRef;
    return;
  }

  pendingQdRevokeIdentity = null;

  try {
    frame.contentWindow?.postMessage({
      type: 'fgn-qd-revoke',
      identityRef
    }, window.location.origin);
  } catch {
    // Revocation is best-effort and must never affect site UX.
  }
};

window.addEventListener('message', (event) => {
  if (
    event.origin !== window.location.origin ||
    !qdRevokeBridge ||
    event.source !== qdRevokeBridge.contentWindow
  ) {
    return;
  }

  const data = event.data;

  if (!data || typeof data !== 'object') {
    return;
  }

  if (data.type === 'fgn-qd-revoke-ready') {
    qdRevokeBridgeReady = true;

    if (pendingQdRevokeIdentity) {
      postQualifiedDemandRevoke(
        pendingQdRevokeIdentity
      );
    }

    return;
  }

  if (data.type === 'fgn-qd-revoke-complete') {
    pendingQdRevokeIdentity = null;
  }
});

const clearMetrikaStorage = () => {
  document.cookie.split(';').forEach((part) => {
    const name = part.split('=')[0].trim();
    if (name.startsWith('_ym_')) {
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
    }
  });
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('_ym'))
      .forEach((key) => localStorage.removeItem(key));
    QD_ANALYTICS_STORAGE_KEYS.forEach((key) =>
      localStorage.removeItem(key)
    );
  } catch (error) {
    // First-party analytics storage may be unavailable or already empty.
  }
};

const stopMetrika = () => {
  if (typeof window.ym === 'function') {
    try {
      window.ym(METRIKA_ID, 'destruct');
    } catch (error) {
      // The counter may still be loading; clearing first-party storage is sufficient here.
    }
  }
  clearMetrikaStorage();
};

const saveAnalyticsChoice = (choice) => {
  const now = Date.now();
  try {
    localStorage.setItem(ANALYTICS_CONSENT_KEY, JSON.stringify({
      status: choice,
      decidedAt: now,
      expiresAt: now + ANALYTICS_CONSENT_TTL,
    }));
    localStorage.removeItem('fgn_cookie_notice');
  } catch (error) {
    // The choice remains active for the current page if storage is unavailable.
  }
  analyticsConsent = choice;
  hideCookieNotice();
};

analyticsAccept?.addEventListener('click', () => {
  saveAnalyticsChoice('granted');
  loadMetrika();
});

analyticsDecline?.addEventListener('click', () => {
  const qdIdentityRef = readQualifiedDemandIdentity();

  saveAnalyticsChoice('denied');
  stopMetrika();

  if (qdIdentityRef) {
    postQualifiedDemandRevoke(qdIdentityRef);
  }
});

cookieSettingsButtons.forEach((button) => button.addEventListener('click', showCookieNotice));

document.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link) return;
  const href = link.getAttribute('href') || '';
  const path = (() => {
    try { return new URL(link.href, window.location.href).pathname.replace(/\/{2,}/g, '/'); }
    catch { return ''; }
  })();
  if (href.startsWith('tel:')) reachGoal('phone_click');
  else if (href.includes('max.ru/')) reachGoal('max_click');
  else if (href.startsWith('mailto:')) reachGoal('email_click');
  else if (/\/start\.html$/.test(path)) reachGoal('start_product_click');
  else if (/\/products\/?$/.test(path)) reachGoal('catalog_click');
  else if (/\/products\/[^/]+\/?$/.test(path)) reachGoal('product_card_click');
});


const BITRIX_SUCCESS_GOALS = Object.freeze({
  '8': 'B24_FORM_8_END',
  '10': 'B24_FORM_10_END',
  '16': 'B24_FORM_16_END',
});

// Watch from the host page so a failed iframe document or bootstrap can recover too.
function monitorBitrixForm(frame) {
  const originalUrl = frame.src;
  let timer;
  let ready = false;
  const notice = document.createElement('div');
  notice.setAttribute('role', 'status');
  notice.className = 'crm-load-status';

  function checkReady() {
    if (ready) return true;
    const control = frame.contentDocument?.querySelector(
      '.b24-form-wrapper :is(input:not([type="hidden"]), textarea, select), .quote-form[data-form="embedded"]'
    );
    if (!control) return false;
    ready = true;
    clearTimeout(timer);
    notice.remove();
    frame.style.removeProperty('display');
    return true;
  }

  function showContacts() {
    if (checkReady()) return;
    frame.style.display = 'none';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'button button-primary';
    retry.textContent = 'Загрузить форму ещё раз';
    retry.addEventListener('click', reloadEmptyFrame);
    const phone = document.createElement('a');
    phone.href = 'tel:+79065787413';
    phone.textContent = '+7 906 578-74-13';
    const message = document.createElement('p');
    message.append('Форма пока недоступна. Позвоните нам по номеру ', phone, '.');
    notice.replaceChildren(message, retry);
  }

  function reloadEmptyFrame() {
    if (checkReady()) return;
    const url = new URL(originalUrl);
    url.searchParams.set('retry', Date.now());
    notice.textContent = 'Повторно загружаем форму…';
    frame.before(notice);
    frame.style.removeProperty('display');
    frame.src = url.href;
    timer = setTimeout(showContacts, 10000);
  }

  frame.addEventListener('load', checkReady);
  timer = setTimeout(reloadEmptyFrame, 8000);
  return checkReady;
}

const bitrixFrames = new Map();
for (const frame of document.querySelectorAll('iframe[data-bitrix-form-frame]')) {
  bitrixFrames.set(frame.dataset.bitrixFormFrame, { frame, checkReady: monitorBitrixForm(frame) });
}

window.addEventListener('message', (event) => {
  if (event.origin !== window.location.origin) return;

  const data = event.data;
  if (!data || typeof data !== 'object') return;

  const formId = String(data.form || '');
  const embed = bitrixFrames.get(formId);
  if (!embed) return;
  const { frame, checkReady } = embed;
  if (event.source !== frame.contentWindow) return;

  if (data.type === 'fgn-bitrix-height') {
    const height = Number(data.height);
    if (!Number.isFinite(height) || height < 100 || height > 5000) return;

    frame.style.height = `${Math.ceil(height)}px`;
    checkReady();
    return;
  }

  if (data.type === 'fgn-bitrix-success') {
    const goal = BITRIX_SUCCESS_GOALS[formId];
    if (!goal) return;

    reachGoal('request_submit');
    reachGoal(goal);
  }
});

const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();
