(() => {
  const panel = document.querySelector('.fgn-floating-controls');
  if (!panel) return;

  const backToTop = panel.querySelector('.fgn-back-to-top');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const updateTop = () => {
    backToTop.hidden = window.scrollY < Math.min(320, window.innerHeight * 0.45);
  };
  backToTop.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.scrollTo({top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth'});
  });
  window.addEventListener('scroll', updateTop, {passive: true});
  window.addEventListener('resize', updateTop, {passive: true});
  window.addEventListener('pageshow', updateTop);
  updateTop();

  const film = document.querySelector('#production-video video');
  const sound = panel.querySelector('.fgn-film-sound');
  if (!film || !sound) return;

  const updateSound = () => {
    const soundOn = !film.muted && film.volume > 0;
    sound.textContent = soundOn ? 'Выключить звук' : 'Включить звук';
  };

  sound.addEventListener('click', () => {
    if (!film.muted && film.volume > 0) {
      film.muted = true;
      return;
    }

    const bounds = film.getBoundingClientRect();
    const visibleHeight = Math.min(bounds.bottom, innerHeight) - Math.max(bounds.top, 0);
    if (visibleHeight < bounds.height * 0.55) {
      film.scrollIntoView({block: 'center', behavior: reducedMotion.matches ? 'instant' : 'smooth'});
    }
    film.muted = false;
    if (film.volume === 0) film.volume = 1;
    if (film.paused) film.play().catch(() => {
      // The native controls remain available if playback cannot start.
    });
  });
  film.addEventListener('volumechange', updateSound);
  updateSound();
  sound.hidden = false;
})();
