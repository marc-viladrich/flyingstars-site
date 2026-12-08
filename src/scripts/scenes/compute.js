import { once } from './load-once.js';

const loadTasks = once(() => import('./compute-tasks.js'));
const jobs = new Map();
let worker;
let nextId = 0;
const locally = (task, args) => loadTasks().then(({ tasks }) => tasks[task](...args));

function stop() {
  worker?.terminate();
  worker = null;
  for (const { fallback } of jobs.values()) fallback();
  jobs.clear();
}

function start() {
  try {
    const thread = new Worker(new URL('./compute-worker.js', import.meta.url), { type: 'module' });
    thread.onmessage = ({ data: { id, value, error } }) => {
      const job = jobs.get(id);
      if (!job) return;
      jobs.delete(id);
      if (error !== undefined) job.reject(new Error(error));
      else job.resolve(value);
    };
    thread.onerror = stop;
    thread.onmessageerror = stop;
    return thread;
  } catch {
    return null;
  }
}

/** Gemeinsamer Worker für Geometrie, Szenenpläne und die vorberechneten Kundenlogos. */
export function compute(task, ...args) {
  if (worker === undefined) worker = start();
  if (!worker) return locally(task, args);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    const fallback = () => resolve(locally(task, args));
    try {
      worker.postMessage({ id, task, args });
      jobs.set(id, { resolve, reject, fallback });
    } catch {
      fallback();
    }
  });
}
