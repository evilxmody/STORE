(function () {
  var html = document.documentElement;

  function reveal() {
    html.classList.add("hero-revealed");
  }

  if (document.readyState === "complete") {
    reveal();
  } else {
    window.addEventListener("load", reveal, { once: true });
  }
})();


(function () {
  var frame = document.querySelector(".hero-media-frame");
  var img = frame && frame.querySelector(".hero-media-img");
  if (!frame || !img) return;

  function markLoaded() {
    frame.classList.add("is-loaded");
  }

  if (img.complete && img.naturalWidth > 0) {
    markLoaded();
  } else {
    img.addEventListener("load", markLoaded, { once: true });
    img.addEventListener("error", markLoaded, { once: true });
  }
})();

(function () {
  var hero = document.querySelector(".hero");
  var media = hero && hero.querySelector("[data-hero-parallax]");
  if (!hero || !media) return;

  var reduceMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return;

  // Only enable on pointer-fine devices (skip touch/mobile).
  var canHover =
    window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!canHover) return;

  var MAX_SHIFT = 10; // px — kept very subtle on purpose
  var targetX = 0;
  var targetY = 0;
  var currentX = 0;
  var currentY = 0;
  var ticking = false;

  function onPointerMove(e) {
    var rect = hero.getBoundingClientRect();
    var relX = (e.clientX - rect.left) / rect.width - 0.5; // -0.5..0.5
    var relY = (e.clientY - rect.top) / rect.height - 0.5;
    targetX = relX * MAX_SHIFT * -2;
    targetY = relY * MAX_SHIFT;
    requestTick();
  }

  function onPointerLeave() {
    targetX = 0;
    targetY = 0;
    requestTick();
  }

  function requestTick() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }

  function update() {
    // Ease toward the target for a smooth, non-jittery feel.
    currentX += (targetX - currentX) * 0.08;
    currentY += (targetY - currentY) * 0.08;
    media.style.transform =
      "translate3d(" + currentX.toFixed(2) + "px," + currentY.toFixed(2) + "px,0)";

    if (Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05) {
      requestAnimationFrame(update);
    } else {
      ticking = false;
    }
  }

  hero.addEventListener("pointermove", onPointerMove, { passive: true });
  hero.addEventListener("pointerleave", onPointerLeave, { passive: true });
})();

(function () {
  function optimizeImages() {
    var images = document.querySelectorAll("img");
    images.forEach(function (img) {
      if (!img.hasAttribute("decoding")) img.setAttribute("decoding", "async");
      if (img.classList.contains("hero-media-img")) {
        img.setAttribute("loading", "eager");
        img.setAttribute("fetchpriority", "high");
        return;
      }
      if (img.closest(".site-header, header, .brand, .brand-logo")) return;
      if (!img.hasAttribute("loading")) img.setAttribute("loading", "lazy");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", optimizeImages, { once: true });
  } else {
    optimizeImages();
  }
})();
