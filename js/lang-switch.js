/* ==========================================================================
   lang-switch.js — site-wide language switcher logic.
   Vanilla JS, no dependencies. Does not touch store-core.js, theme.js, or
   any business logic. Include this once on every page (English and
   Arabic) alongside css/components/lang-switch.css.

   What it does:
   - Detects the current page's language from the filename (…-ar.html = AR).
   - Computes the correct counterpart URL for every "-ar" file pair
     (index/index-ar, about/about-ar, shop/shop-ar, product/product-ar,
     contact/contact-ar, track/track-ar, privacy/privacy-ar, terms/terms-ar,
     faq/faq-ar, and any future page following the same "-ar" convention).
   - Fills in href + marks the current language as active/aria-current on
     every element carrying [data-lang-switch] (desktop AND mobile copies).
   ========================================================================== */

(function () {
  'use strict';

  function getCurrentFile() {
    var path = window.location.pathname;
    var file = path.substring(path.lastIndexOf('/') + 1);
    return file || 'index.html';
  }

  function resolvePair(file) {
    var isArabic = /-ar\.html?$/i.test(file);
    var enFile, arFile;

    if (isArabic) {
      enFile = file.replace(/-ar(\.html?)$/i, '$1');
      arFile = file;
    } else {
      enFile = file;
      arFile = file.replace(/(\.html?)$/i, '-ar$1');
    }

    return { isArabic: isArabic, enFile: enFile, arFile: arFile };
  }

  function initLangSwitchers() {
    var file = getCurrentFile();
    var pair = resolvePair(file);
    var groups = document.querySelectorAll('[data-lang-switch]');

    groups.forEach(function (group) {
      var enLink = group.querySelector('[data-lang="en"]');
      var arLink = group.querySelector('[data-lang="ar"]');

      if (enLink) {
        enLink.setAttribute('href', pair.enFile);
        enLink.classList.toggle('is-active', !pair.isArabic);
        if (!pair.isArabic) {
          enLink.setAttribute('aria-current', 'page');
        } else {
          enLink.removeAttribute('aria-current');
        }
      }

      if (arLink) {
        arLink.setAttribute('href', pair.arFile);
        arLink.classList.toggle('is-active', pair.isArabic);
        if (pair.isArabic) {
          arLink.setAttribute('aria-current', 'page');
        } else {
          arLink.removeAttribute('aria-current');
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLangSwitchers);
  } else {
    initLangSwitchers();
  }
})();
