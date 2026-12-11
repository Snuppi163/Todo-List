import { titleError } from './tasks.js';

export const STORAGE_KEY = 'ritm.tasks';
const STORAGE_VERSION = 1;

export function loadTasks(getStorage) {
  let raw;
  try {
    raw = getStorage().getItem(STORAGE_KEY);
  } catch {
    return { tasks: [], issue: 'unavailable' };
  }

  if (raw === null) return { tasks: [], issue: null };

  try {
    const data = JSON.parse(raw);
    if (data?.version !== STORAGE_VERSION || !Array.isArray(data.tasks)) {
      return { tasks: [], issue: 'damaged' };
    }

    const seenIds = new Set();
    const tasks = [];
    for (const task of data.tasks) {
      if (typeof task?.id !== 'string' || !task.id || seenIds.has(task.id) ||
          typeof task.title !== 'string' || titleError(task.title) ||
          typeof task.completed !== 'boolean') continue;

      seenIds.add(task.id);
      tasks.push({ id: task.id, title: task.title.trim(), completed: task.completed });
    }

    return { tasks, issue: tasks.length === data.tasks.length ? null : 'damaged' };
  } catch {
    return { tasks: [], issue: 'damaged' };
  }
}

export function saveTasks(getStorage, tasks) {
  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, tasks }));
    return true;
  } catch {
    return false;
  }
}
