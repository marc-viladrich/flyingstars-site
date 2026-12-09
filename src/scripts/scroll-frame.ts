type Write = () => void;
type Read = () => Write | void;

// Each reader is queued at most once. Apply changes only after every reader has run.
export function createScrollFrame(request: (callback: () => void) => void) {
  let pending = new Set<Read>();
  let scheduled = false;
  function flush() {
    scheduled = false;
    const batch = pending;
    pending = new Set();
    const writes: Write[] = [];
    for (const read of batch) {
      const write = read();
      if (write) writes.push(write);
    }
    for (const write of writes) write();
  }
  return (read: Read) => {
    pending.add(read);
    if (scheduled) return;
    scheduled = true;
    request(flush);
  };
}

export const inScrollFrame = createScrollFrame(callback => requestAnimationFrame(callback));

interface PageScroll {
  y: number;
  maxY: number;
  layoutChanged: boolean;
  scrolled: boolean;
}
type PageRead = (state: PageScroll) => Write | void;

const pageReaders = new Set<PageRead>();
let timeline: ScrollTimeline | undefined;
let maxY = 0, fallbackY = 0, pageLayoutChanged = true, scrolled = false, layoutBound = false;

const readPage = () => {
  const layoutChanged = pageLayoutChanged;
  if (layoutChanged) {
    const root = document.documentElement;
    maxY = Math.max(0, root.scrollHeight - root.clientHeight);
    fallbackY = window.scrollY;
    pageLayoutChanged = false;
  }
  // The animation-frame snapshot is already current here. Reading scrollY here
  // would synchronously resolve pending style/layout work in both engines.
  const progress = timeline?.currentTime as CSSUnitValue | null | undefined;
  let y = fallbackY;
  if (!layoutChanged && progress?.unit === 'percent') {
    const offset = progress.value / 100 * maxY;
    // Avoid crossing the 8px gesture boundary through floating-point roundoff.
    y = Math.round(offset * 1000) / 1000;
  } else if (!layoutChanged && timeline && maxY) {
    y = window.scrollY;
  }
  const state = { y, maxY, layoutChanged, scrolled };
  scrolled = false;
  const writes: Write[] = [];
  for (const read of pageReaders) {
    const write = read(state);
    if (write) writes.push(write);
  }
  return () => { for (const write of writes) write(); };
};

const capturePageScroll = () => {
  // Safari 18 and other browsers without a scroll timeline still share one
  // passive position read. Only resize/font notifications invalidate sizes.
  if (!timeline) fallbackY = window.scrollY;
  scrolled = true;
  inScrollFrame(readPage);
};

export function onPageScroll(read: PageRead) {
  if (!pageReaders.size) {
    if (typeof ScrollTimeline === 'function') timeline = new ScrollTimeline({ axis: 'y' });
    window.addEventListener('scroll', capturePageScroll, { passive: true });
  }
  pageReaders.add(read);
  if (!layoutBound) {
    layoutBound = true;
    onPageLayout(() => { pageLayoutChanged = true; inScrollFrame(readPage); });
  }
  inScrollFrame(readPage);
  return () => {
    pageReaders.delete(read);
    if (!pageReaders.size) {
      window.removeEventListener('scroll', capturePageScroll);
      timeline = undefined;
    }
  };
}

const layoutListeners = new Set<() => void>();
const invalidateLayout = () => {
  for (const invalidate of layoutListeners) invalidate();
};

export function onPageLayout(invalidate: () => void) {
  if (!layoutListeners.size) {
    // document.fonts.ready rechnet in Chromium beim Zugriff Stil und Layout (in WebKit document.fonts.status). Beim Start
    // eines Moduls zog das das erste Layout der Seite in das Skript; im ersten ResizeObserver-Aufruf steht es schon.
    let fontsWatched = false;
    const observer = new ResizeObserver(() => {
      invalidateLayout();
      if (fontsWatched) return;
      fontsWatched = true;
      document.fonts.ready.then(invalidateLayout);
    });
    observer.observe(document.documentElement);
    observer.observe(document.body);
    window.addEventListener('resize', invalidateLayout, { passive: true });
    window.addEventListener('pageshow', invalidateLayout);
    document.fonts.addEventListener('loadingdone', invalidateLayout);
  }
  layoutListeners.add(invalidate);
  invalidate();
}
