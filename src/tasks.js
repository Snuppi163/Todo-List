export const MAX_TITLE_LENGTH = 160;

export function titleError(value) {
  const title = value.trim();
  if (!title) return 'Введите название задачи.';
  if (title.length > MAX_TITLE_LENGTH) return `Сократите название до ${MAX_TITLE_LENGTH} символов.`;
  return '';
}

function normalizedTitle(value) {
  const error = titleError(value);
  if (error) throw new RangeError(error);
  return value.trim();
}

export function addTask(tasks, value, id) {
  return [{ id, title: normalizedTitle(value), completed: false }, ...tasks];
}

export function renameTask(tasks, id, value) {
  const title = normalizedTitle(value);
  return tasks.map(task => task.id === id ? { ...task, title } : task);
}

export function setCompleted(tasks, id, completed) {
  return tasks.map(task => task.id === id ? { ...task, completed } : task);
}

export function deleteTask(tasks, id) {
  return tasks.filter(task => task.id !== id);
}

export function clearCompleted(tasks) {
  return tasks.filter(task => !task.completed);
}

export function visibleTasks(tasks, filter) {
  if (filter === 'active') return tasks.filter(task => !task.completed);
  if (filter === 'completed') return tasks.filter(task => task.completed);
  return tasks;
}

export function taskStats(tasks) {
  const total = tasks.length;
  const completed = tasks.reduce((count, task) => count + Number(task.completed), 0);
  return { total, completed, active: total - completed, percent: total ? Math.round(completed / total * 100) : 0 };
}
