'use strict';

const isLocalPreview = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);

const previewSession = {
  read(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
  write(key, value) { try { sessionStorage.setItem(key, value); } catch {} },
  clear(key) { try { sessionStorage.removeItem(key); } catch {} }
};

// Test counters are opt-in, tab-local, and never contain form contents.
function previewTrack(name, details = {}) {
  if (!isLocalPreview) return;
  if (previewSession.read('fg-preview:analytics') !== 'yes') return;
  let rows = [];
  try { rows = JSON.parse(previewSession.read('fg-preview:events') || '[]'); } catch {}
  if (!Array.isArray(rows)) rows = [];
  rows.push({ name, mode:location.pathname.startsWith("/products/") || location.pathname.startsWith("/shop/") ? "shop" : "production", test:true, ...details });
  previewSession.write('fg-preview:events', JSON.stringify(rows.slice(-100)));
}

document.addEventListener('click', event => {
  if (!isLocalPreview) return;
  const button = event.target.closest('button, a');
  if (!button) return;
  if (button.id === 'cookie-analytics-accept') previewSession.write('fg-preview:analytics', 'yes');
  if (button.id === 'cookie-analytics-decline') {
    previewSession.write('fg-preview:analytics', 'no');
    previewSession.clear('fg-preview:events');
  }
  if (button.matches('[data-ozon-link]')) {
    const slug = location.pathname.split('/').filter(Boolean)[1];
    if (slug) previewTrack('marketplace_click', {product:slug, destination:'ozon'});
  }
  if (button.matches('.fg-shop-entry')) previewTrack('switch_home', {to:'shop'});
  const serviceNav = button.closest('.maker-formats, .services-group');
  if (serviceNav && button.matches('a[href]')) {
    const url = new URL(button.href);
    const service = url.hash.slice(1) || url.pathname.split('/').filter(Boolean).at(-1);
    const placement = serviceNav.matches('.maker-formats') ? 'hero_services' : 'production_services';
    previewTrack('service_open', {service, placement});
  }
  if (button.matches('.maker-actions a[href="#request"], .services-actions a[href="#request"], .home-mobile-quick a[href="#request"]')) {
    const surface = button.closest('.maker-actions, .services-actions, .home-mobile-quick');
    const placement = {
      'maker-actions': 'hero',
      'services-actions': 'production_services',
      'home-mobile-quick': 'mobile_quick'
    }[surface.className];
    previewTrack('quote_click', {placement});
  }
});
