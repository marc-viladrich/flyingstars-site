import { tasks } from './compute-tasks.js';

self.onmessage = async ({ data: { id, task, args } }) => {
  try {
    const value = await tasks[task](...args);
    const buffers = new Set();
    function collect(data) {
      if (ArrayBuffer.isView(data)) buffers.add(data.buffer);
      else if (data && typeof data === 'object') Object.values(data).forEach(collect);
    }
    collect(value);
    self.postMessage({ id, value }, [...buffers]);
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
