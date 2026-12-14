'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const mode = document.body.dataset.mode;
const menu = $('#mobile-nav');
const shopMenuButton = $('.menu-toggle');
function setMenu(open) {
  if (!menu || !shopMenuButton) return;
  menu.hidden = !open;
  shopMenuButton.setAttribute('aria-expanded', String(open));
  shopMenuButton.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
}
shopMenuButton?.addEventListener('click', () => setMenu(menu.hidden));
menu?.addEventListener('click', () => setMenu(false));
matchMedia('(min-width:801px)').addEventListener('change', () => setMenu(false));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu && !menu.hidden) {setMenu(false); shopMenuButton.focus();}
});
document.addEventListener('click', event => {
  const button = event.target.closest('button, a');
  if (!button) return;
  if (button.dataset.track) previewTrack(button.dataset.track, {placement:'hero'});
  if (button.matches('.mode-switch')) previewTrack('switch_home', {to:mode === 'shop' ? 'production' : 'shop'});
  const product = button.closest('[data-product]');
  if (product && button.tagName === 'A') previewTrack('select_item', {product:product.dataset.product});
});

const ticker = $('.ticker');
const pause = $('.ticker-toggle');
if (ticker && pause) {
  function pauseTicker(value) {
    ticker.classList.toggle('paused', value);
    pause.setAttribute('aria-pressed', String(value));
    pause.setAttribute('aria-label', value ? 'Продолжить строку' : 'Приостановить строку');
    $('path', pause).setAttribute('d', value ? 'm8 5 10 7-10 7Z' : 'M8 5v14m8-14v14');
  }
  pauseTicker(previewSession.read('fg-preview:paused') === 'yes');
  pause.addEventListener('click', () => {
    const next = !ticker.classList.contains('paused');
    pauseTicker(next);
    previewSession.write('fg-preview:paused', next ? 'yes' : 'no');
  });
}

const filters = $$('.filter-row [data-group]');
if (filters.length) {
  const cards = $$('.show-grid .product-card');
  const initialCount = 8;
  const more = $('#more');
  function render() {
    const url = new URL(location.href);
    const value = url.searchParams.get('category');
    const group = filters.some(f => f.dataset.group === value) ? value : 'all';
    const expanded = !!history.state?.fgExpanded;
    const matches = cards.filter(el => group === 'all' || el.dataset.category.split(' ').includes(group));
    const visible = expanded ? matches : matches.slice(0, initialCount);
    for (const card of cards) {
      card.hidden = !visible.includes(card);
    }
    for (const f of filters) {
      if (f.dataset.group === group) f.setAttribute('aria-current','true');
      else f.removeAttribute('aria-current');
    }
    $('.filter-status').textContent = 'Показано ' + visible.length + ' из ' + matches.length;
    more.hidden = visible.length === matches.length;
    return visible;
  }
  for (const f of filters) {
    f.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      const url = new URL(location.href);
      if (f.dataset.group === 'all') url.searchParams.delete('category');
      else url.searchParams.set('category',f.dataset.group);
      url.hash = 'showcase';
      history.pushState({fgExpanded:false}, '', url);
      render();
      previewTrack('view_item_list', {group:f.dataset.group});
    });
  }
  more.addEventListener('click', () => {
    const previouslyVisible = cards.filter(card => !card.hidden).length;
    history.replaceState({...history.state,fgExpanded:true},'');
    render()[previouslyVisible]?.querySelector('a')?.focus({preventScroll:true});
  });
  window.addEventListener('popstate', render);
  window.addEventListener('pageshow', render);
  render();
}

for (const form of $$('.quote-form[data-form="embedded"]')) {
  const urlId = new URL(location.href).searchParams.get('form');
  const formButtons = {
    '8': 'Отправить',
    '10': 'Отправить на расчёт',
    '16': 'Получить расчёт'
  };
  const formId = Object.hasOwn(formButtons, urlId) ? urlId : '16';
  const phone = form.elements.phone;
  for (const group of $$('[data-quote-fields]', form)) {
    const show = group.dataset.quoteFields === formId;
    group.hidden = !show;
    for (const field of $$('input, select', group)) field.disabled = !show;
  }
  for (const label of $$('[data-quote-button-text]', form)) label.textContent = formButtons[formId];

  if (window.parent !== window) {
    function reportHeight() {
      const height = Math.ceil(document.body.getBoundingClientRect().height);
      parent.postMessage({type: 'fgn-bitrix-height', form: formId, height}, location.origin);
    }
    new ResizeObserver(reportHeight).observe(document.body);
    window.addEventListener('load', reportHeight);
    const brief = form.elements.brief;
    const suggested = 'Хочу выпустить капсулы под своей маркой. Ориентир — ваш экстракт брокколи.';
    const serviceLabels = new Map([
      ['upakovka', 'Расчёт упаковки'],
      ['markirovka', 'Расчёт маркировки'],
      ['oformlenie-sgr', 'Оформление СГР'],
      ['podbor-syrya', 'Подбор сырья'],
      ['stm', 'Выпуск под собственной торговой маркой']
    ]);
    const serviceLabel = form.querySelector('[data-quote-service-label]');
    let edited = Boolean(brief.value);
    brief.addEventListener('input', () => { edited = true; });
    window.addEventListener('message', event => {
      if (event.origin !== location.origin || event.source !== parent) return;
      if (event.data?.type === 'fgn:quote-service' && formId === '16' && serviceLabel) {
        const label = serviceLabels.get(event.data.service);
        form.elements.service.value = label ? event.data.service : '';
        serviceLabel.textContent = label || '';
        serviceLabel.hidden = !label;
        return;
      }
      if (event.data?.type !== 'fgn:quote-example') return;
      if (event.data.example === 'brokkoli') {
        if (!edited && !brief.value) brief.value = suggested;
      } else if (!edited && brief.value === suggested) {
        brief.value = '';
      }
    });
  }
  function checkPhone() {
    const value = phone.value.trim();
    const digits = value.replace(/\D/g, '');
    const valid = /^\+?[0-9()\s-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
    phone.setCustomValidity(!value || valid ? '' : 'Введите телефон с кодом.');
  }
  phone.addEventListener('input', checkPhone);
  form.addEventListener('input', () => previewTrack('form_start', {formId}), {once:true});
  form.addEventListener('submit', event => {
    event.preventDefault();
    checkPhone();
    if (!form.reportValidity()) return;
    if (!form.elements.name.value.trim()) { form.elements.name.focus(); return; }
    $('.form-hint',form).textContent = 'Форма заполнена верно. Это локальный просмотр, заявка не отправлена.';
    const service = form.elements.service?.value || undefined;
    previewTrack('form_preview_validated', {formId, service});
  });
}
