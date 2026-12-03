import { unpackClip } from './show-data.js';

self.onmessage = ({ data: { id, buffer } }) => {
  try {
    const clip = unpackClip(buffer);
    self.postMessage({ id, clip }, [clip.pos.buffer, clip.col.buffer]);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
