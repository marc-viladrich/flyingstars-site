// Der Klick ist die Einwilligung für YouTube (Zwei-Klick-Lösung), gemerkt für weitere Videos; der Hinweis bleibt trotzdem stehen.
// Geladen wird trotzdem erst auf Klick (kein Abruf bei YouTube ohne Anlass). Markup: src/components/youtube-embed.mjs.
const KEY = 'flyingstars:youtube';
const agreed = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
document.querySelectorAll<HTMLElement>('[data-yt]').forEach((box) => {
  if (agreed()) box.classList.add('is-agreed');
  box.querySelector<HTMLAnchorElement>('[data-yt-play]')?.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    try { localStorage.setItem(KEY, '1'); } catch { /* ohne Speicher gilt die Einwilligung nur für diesen Klick */ }
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${box.dataset.yt}?autoplay=1&rel=0&playsinline=1`;
    frame.title = box.dataset.ytTitle ?? '';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    box.classList.add('is-playing');
    box.querySelector('.yt-poster')?.replaceWith(frame);
    frame.focus();
  });
});
