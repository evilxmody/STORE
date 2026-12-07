"use strict";

(function () {


  document.documentElement.classList.add("js");

  var motionQuery = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

  function prefersReducedMotion() {
    return !!(motionQuery && motionQuery.matches);
  }

  var supportsIO = "IntersectionObserver" in window;
  var supportsMO = "MutationObserver" in window;

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn, { once: true });
    } else {
      fn();
    }
  }
  function clearWillChangeSoon(el) {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        el.style.willChange = "";
      });
    });
  }




  var REVEAL_SELECTOR =
    ".reveal, .reveal-up, .reveal-down, .reveal-left, .reveal-right, .reveal-scale, [data-animate]";

  var revealObserver = null;

  function getRevealObserver() {
    if (revealObserver || !supportsIO) return revealObserver;

    revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        });
      },
      {
        threshold: 0.15,
        rootMargin: "0px 0px -10% 0px"
      }
    );

    return revealObserver;
  }

  function observeReveal(el) {
    if (!el || el.classList.contains("is-visible")) return;

    if (prefersReducedMotion() || !supportsIO) {
      el.classList.add("is-visible");
      return;
    }

    var observer = getRevealObserver();
    observer.observe(el);
  }


  function scanForReveal(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll
      ? scope.querySelectorAll(REVEAL_SELECTOR)
      : [];
    Array.prototype.forEach.call(nodes, observeReveal);
  }

  function initScrollReveal() {
    scanForReveal(document);
  }




  function applyStagger(container, capAt) {
    if (!container) return;
    container.setAttribute("data-stagger", "");

    var cap = capAt || 8;
    Array.prototype.forEach.call(container.children, function (child, i) {
      child.style.setProperty("--stagger-index", i % cap);
    });
  }




  var HERO_SELECTOR =
    ".hero-eyebrow, .hero-title-line, .hero-rule, .hero-text, .hero-actions, .hero-media-frame, .hero-card";

  function initHeroSequence() {
    var heroEls = document.querySelectorAll(HERO_SELECTOR);
    if (!heroEls.length) return;

    Array.prototype.forEach.call(heroEls, function (el, i) {
      el.style.setProperty("--stagger-index", i);
    });

    if (prefersReducedMotion()) {
      Array.prototype.forEach.call(heroEls, function (el) {
        el.classList.add("is-visible");
      });
      return;
    }

   
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        Array.prototype.forEach.call(heroEls, function (el) {
          el.classList.add("is-visible");
        });
      });
    });

  
    initHeroParallax();
  }

  function initHeroParallax() {
    var targets = document.querySelectorAll("[data-hero-parallax]");
    if (!targets.length || prefersReducedMotion()) return;

    var ticking = false;

    function apply() {
      var y = window.scrollY || window.pageYOffset || 0;
      Array.prototype.forEach.call(targets, function (el) {
        // Very subtle: capped so it never reads as "scrolling
        // faster/slower than the page", just a soft drift.
        var offset = Math.max(-1, Math.min(1, y / 800)) * 18; // ~var(--anim-parallax-strength)
        el.style.transform = "translate3d(0, " + offset.toFixed(2) + "px, 0)";
      });
      ticking = false;
    }

    window.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(apply);
      },
      { passive: true }
    );
  }




  var GRID_SELECTOR = ".products-grid, .categories-grid";

  function tagAndReveal(card) {
    if (!card || card.classList.contains("reveal-up") || card.hasAttribute("data-animate")) {
      // Already opted into a reveal style elsewhere — just observe it.
      observeReveal(card);
      return;
    }
    card.classList.add("reveal-up");
    observeReveal(card);
  }

  function primeGrid(grid) {
    if (!grid) return;
    applyStagger(grid, 6);
    Array.prototype.forEach.call(grid.children, tagAndReveal);
  }

  function initProductAndCategoryCards() {
    var grids = document.querySelectorAll(GRID_SELECTOR);
    if (!grids.length) return;

    Array.prototype.forEach.call(grids, function (grid) {
      primeGrid(grid);

      if (!supportsMO) return;

    
      var observer = new MutationObserver(function () {
        primeGrid(grid);
      });
      observer.observe(grid, { childList: true });
    });
  }




  function initFooterReveal() {
    var footer = document.querySelector("footer.footer, .footer");
    if (!footer) return;

    var groups = [
      footer.querySelector(".footer-container"),
      footer.querySelector(".footer-bottom")
    ].filter(Boolean);

    if (!groups.length) return;

    groups.forEach(function (group) {
      applyStagger(group, 8);
    });

    if (prefersReducedMotion() || !supportsIO) {
      groups.forEach(function (group) {
        Array.prototype.forEach.call(group.children, function (child) {
          child.classList.add("is-visible");
        });
      });
      return;
    }

    var footerObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          Array.prototype.forEach.call(entry.target.children, function (child) {
            child.classList.add("is-visible");
          });
          footerObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.1 }
    );

    groups.forEach(function (group) {
      footerObserver.observe(group);
    });
  }




  var MOTION_SELECTOR = ".drawer, .drawer-overlay, .modal, .modal-card";

  function initMotionCleanup() {
    document.addEventListener(
      "transitionstart",
      function (e) {
        if (e.target.matches && e.target.matches(MOTION_SELECTOR)) {
          e.target.style.willChange = "transform, opacity";
        }
      },
      true
    );

    document.addEventListener(
      "transitionend",
      function (e) {
        if (e.target.matches && e.target.matches(MOTION_SELECTOR)) {
          clearWillChangeSoon(e.target);
        }
      },
      true
    );

    document.addEventListener(
      "animationend",
      function (e) {
        if (e.target.matches && e.target.matches(".modal-card")) {
          clearWillChangeSoon(e.target);
        }
      },
      true
    );
  }


  /* ==========================================================
      BOOTSTRAP
     ========================================================== */

  function init() {
    initHeroSequence();
    initScrollReveal();
    initProductAndCategoryCards();
    initFooterReveal();
    initMotionCleanup();
  }

  ready(init);

  // Small public surface, in case a future page needs to re-scan
  // after injecting its own content (kept intentionally tiny).
  window.MoodyAnimations = {
    scanForReveal: scanForReveal,
    applyStagger: applyStagger
  };

})();
