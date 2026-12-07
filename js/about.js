(function () {
  'use strict';

  var root = document.querySelector('.about-page');
  if (!root) return;

  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  (function initReveal() {
    var targets = root.querySelectorAll('[data-reveal]');
    if (!targets.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      targets.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -60px 0px' });

    targets.forEach(function (el) { observer.observe(el); });
  })();

  /* ------------------------------------------------------------------
     ANIMATED STAT COUNTERS
     ------------------------------------------------------------------ */
  (function initCounters() {
    var counters = root.querySelectorAll('[data-count-to]');
    if (!counters.length) return;

    function animateCounter(el) {
      var target = parseInt(el.getAttribute('data-count-to'), 10) || 0;
      var prefix = el.getAttribute('data-prefix') || '';
      var suffix = el.getAttribute('data-suffix') || '';
      var duration = 1600;
      var startTime = null;

      if (prefersReducedMotion) {
        el.textContent = prefix + target + suffix;
        return;
      }

      function step(timestamp) {
        if (!startTime) startTime = timestamp;
        var progress = Math.min((timestamp - startTime) / duration, 1);
        var eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
        var value = Math.floor(eased * target);
        el.textContent = prefix + value + suffix;
        if (progress < 1) {
          window.requestAnimationFrame(step);
        } else {
          el.textContent = prefix + target + suffix;
        }
      }
      window.requestAnimationFrame(step);
    }

    if (!('IntersectionObserver' in window)) {
      counters.forEach(animateCounter);
      return;
    }

    var counterObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          counterObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });

    counters.forEach(function (el) { counterObserver.observe(el); });
  })();

  /* ------------------------------------------------------------------
    HERO 
     ------------------------------------------------------------------ */
  (function initHeroParallax() {
    var hero = root.querySelector('.ab-hero');
    var img = root.querySelector('.ab-hero__img');
    var glow = root.querySelector('.ab-hero__glow');
    if (!hero || prefersReducedMotion) return;

    var ticking = false;
    var mx = 50, my = 40;

    hero.addEventListener('pointermove', function (e) {
      var rect = hero.getBoundingClientRect();
      var px = (e.clientX - rect.left) / rect.width;
      var py = (e.clientY - rect.top) / rect.height;

      mx = (px * 100).toFixed(1);
      my = (py * 100).toFixed(1);

      if (!ticking) {
        window.requestAnimationFrame(function () {
          if (glow) {
            glow.style.setProperty('--ab-mx', mx + '%');
            glow.style.setProperty('--ab-my', my + '%');
          }
          if (img) {
            var shiftX = (px - 0.5) * 14;
            var shiftY = (py - 0.5) * 10;
            img.style.transform =
              'translate3d(' + shiftX + 'px,' + shiftY + 'px,0) scale(1.06)';
          }
          ticking = false;
        });
        ticking = true;
      }
    });

    hero.addEventListener('pointerleave', function () {
      if (img) img.style.transform = 'translate3d(0,0,0) scale(1.06)';
    });

    /* subtle scroll-based parallax as a fallback / complement */
    window.addEventListener('scroll', function () {
      if (!img) return;
      var offset = window.scrollY;
      if (offset > hero.offsetHeight) return;
      img.style.transform =
        'translate3d(0,' + (offset * 0.15) + 'px,0) scale(1.06)';
    }, { passive: true });
  })();

})();
