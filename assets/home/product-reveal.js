(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || !('IntersectionObserver' in window)) return;

  for (const group of document.querySelectorAll('[data-product-reveal]')) {
    const items = Array.from(group.children);
    const observer = new IntersectionObserver(entries => {
      const rowCounts = new Map();
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const item = entry.target;
        const row = getComputedStyle(group).display === 'grid' ? item.offsetTop : 0;
        const column = rowCounts.get(row) || 0;
        rowCounts.set(row, column + 1);
        item.style.setProperty('--product-delay', (column * 150) + 'ms');
        item.classList.remove('reveal-pending');
        item.classList.add('product-arriving');
        item.addEventListener('animationend', () => item.classList.remove('product-arriving'), {once:true});
        observer.unobserve(item);
      }
    }, {threshold:0.14});
    for (const item of items) {
      item.classList.add('reveal-pending');
      observer.observe(item);
    }
    motion.addEventListener('change', event => {
      if (!event.matches) return;
      observer.disconnect();
      for (const item of items) item.classList.remove('reveal-pending','product-arriving');
    }, {once:true});
  }
})();
