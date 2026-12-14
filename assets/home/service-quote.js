'use strict';

const serviceQuoteTitle = document.querySelector('[data-service-quote-title]');
const serviceQuoteFrame = document.querySelector('#contact iframe[data-bitrix-form-frame]');
const serviceQuoteTitles = new Map([
  ['upakovka', 'Рассчитать упаковку'],
  ['markirovka', 'Рассчитать маркировку'],
  ['oformlenie-sgr', 'Обсудить оформление СГР'],
  ['podbor-syrya', 'Подобрать сырьё'],
  ['stm', 'Рассчитать выпуск под вашей маркой']
]);

const defaultServiceQuoteTitle = serviceQuoteTitle.textContent;
let quoteService = '';

function updateServiceQuote() {
  const fragment = location.hash.slice(1);
  if (fragment !== 'contact') {
    const service = fragment.replace(/^contact-/, '');
    quoteService = serviceQuoteTitles.has(service) ? service : '';
  }
  serviceQuoteTitle.textContent = serviceQuoteTitles.get(quoteService) || defaultServiceQuoteTitle;
  serviceQuoteFrame.contentWindow?.postMessage({
    type: 'fgn:quote-service',
    service: quoteService
  }, location.origin);
}

window.addEventListener('hashchange', updateServiceQuote);
serviceQuoteFrame.addEventListener('load', updateServiceQuote);
updateServiceQuote();
