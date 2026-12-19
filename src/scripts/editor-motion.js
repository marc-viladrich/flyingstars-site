// Nur im Editor-Vorschaubuild (AFE_MODE=editor, Base.astro). Im Bearbeiten-Rahmen des Editors stehen Schwarm, Chopper,
// Showfolgen und ihre Worker still (html.motion-paused, dieselbe Pause wie der Bewegungsschalter der Site); in der
// Vorschau des Editors laufen sie wie für Besucher*innen. Der Rahmen von astro-frontend-editor setzt dafür
// html.native-editor-preview (web/frame.js); in der Vorschau gilt die Wahl des Bewegungsschalters bzw. reduzierte Bewegung.
(function () {
  var root = document.documentElement, framed;
  try { framed = window.self !== window.top; } catch (e) { framed = true; }
  if (!framed && !/[?&]editor(?:[=&]|$)/.test(location.search)) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function stored() { try { return sessionStorage.getItem('flyingstars:motion'); } catch (e) { return null; } }
  function paused() {
    if (!root.classList.contains('native-editor-preview')) return true;
    var choice = stored();
    return choice ? choice === 'paused' : reduce.matches;
  }
  function apply() {
    var editing = !root.classList.contains('native-editor-preview');
    var wasStatic = root.hasAttribute('data-static-scenes');
    root.toggleAttribute('data-static-scenes', editing);
    if (!editing && wasStatic) document.dispatchEvent(new Event('flyingstars:scenes-live'));
    var want = paused();
    if (root.classList.contains('motion-paused') === want) return;
    root.classList.toggle('motion-paused', want);
    if (want) root.classList.remove('reveal');
    document.dispatchEvent(new Event('flyingstars:motion-change'));
  }
  apply();
  // 0.10 patches do not dispatch the presentation lifecycle yet.
  var pending;
  new MutationObserver(function (mutations) {
    if (!root.hasAttribute('data-static-scenes') || !window.flyingStarsPosters) return;
    if (!mutations.some(function (m) { return m.type === 'attributes' || Array.from(m.addedNodes).some(function (n) {
      return n.matches?.('[data-scene-poster]') || n.querySelector?.('[data-scene-poster]');
    }); })) return;
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(function () { window.flyingStarsPosters().catch(console.warn); });
  }).observe(root, {subtree:true, childList:true, attributes:true, attributeFilter:['data-himmel-figure','data-reel-order']});
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['class'] });
})();
