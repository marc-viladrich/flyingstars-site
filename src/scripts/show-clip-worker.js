import { unpackClip } from './show-data.js';
import { paceSegments } from './show-sequence-pace.mjs';

// Mit gaps (Showfolge, show-sequence.js) kommen die Abschnitte des Highlight-Takts gleich mit (clip.pace): Das Entpacken
// läuft hier ohnehin, und der Frame-Callback des Players liest sie nur noch.
self.onmessage = ({ data: { id, buffer, gaps } }) => {
  try {
    const clip = unpackClip(buffer);
    if (gaps) clip.pace = paceSegments(clip, gaps);
    self.postMessage({ id, clip }, [clip.pos.buffer, clip.col.buffer]);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
