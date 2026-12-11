import { addTask, clearCompleted, deleteTask, renameTask, setCompleted, taskStats, titleError, visibleTasks } from './tasks.js';
import { loadTasks, saveTasks } from './storage.js';

const byId = id => document.getElementById(id);
const ui = {
  addForm: byId('add-form'),
  title: byId('new-title'),
  addError: byId('add-error'),
  filters: document.querySelectorAll('[data-filter]'),
  list: byId('task-list'),
  task: byId('task-template'),
  editor: byId('editor-template'),
  empty: byId('empty'),
  footer: byId('list-footer'),
  clear: byId('clear-completed'),
  dialog: byId('clear-dialog'),
  notice: byId('storage-notice'),
  status: byId('status'),
};

const getStorage = () => window.localStorage;
const initial = loadTasks(getStorage);
let tasks = initial.tasks;
let filter = 'all';
let editingId = null;

const emptyState = {
  all: ['Пока нет задач', 'Добавьте задачу, чтобы начать.'],
  active: ['Активных задач нет', 'Добавьте новую или откройте весь список.'],
  completed: ['Выполненных задач нет', 'Отмеченные задачи появятся здесь.'],
};

const plurals = new Intl.PluralRules('ru');
const activeWords = { one: 'активная задача', few: 'активные задачи', many: 'активных задач' };
const completedWords = { one: 'выполненная задача', few: 'выполненные задачи', many: 'выполненных задач' };
const taskWords = { one: 'задача', few: 'задачи', many: 'задач' };

function storageNotice(text) {
  ui.notice.textContent = text;
  ui.notice.hidden = !text;
}

function persist(next, message) {
  tasks = next;
  const saved = saveTasks(getStorage, tasks);
  storageNotice(saved ? '' : 'Не удалось сохранить задачи. Изменения доступны до закрытия или перезагрузки страницы.');
  ui.status.textContent = message;
  render();
}

function setError(input, error, message) {
  error.textContent = message;
  error.hidden = !message;
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    ui.status.textContent = message;
  } else {
    input.removeAttribute('aria-invalid');
  }
}

function createId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint32Array(4))].map(value => value.toString(16).padStart(8, '0')).join('');
}

function createRow(task) {
  const template = task.id === editingId ? ui.editor : ui.task;
  const row = template.content.firstElementChild.cloneNode(true);
  row.dataset.id = task.id;

  if (template === ui.editor) {
    row.querySelector('input').value = task.title;
  } else {
    const checkbox = row.querySelector('input');
    checkbox.checked = task.completed;
    checkbox.setAttribute('aria-label', task.title);
    row.classList.toggle('is-completed', task.completed);
    row.querySelector('.task-title').textContent = task.title;
    row.querySelector('[data-action="edit"]').setAttribute('aria-label', `Редактировать: ${task.title}`);
    row.querySelector('[data-action="delete"]').setAttribute('aria-label', `Удалить: ${task.title}`);
  }
  return row;
}

function render() {
  const stats = taskStats(tasks);
  const progress = byId('progress');
  progress.max = stats.total || 1;
  progress.value = stats.completed;
  const progressText = `${stats.completed} из ${stats.total} выполнено`;
  byId('progress-count').textContent = progressText;
  progress.setAttribute('aria-valuetext', progressText);
  byId('progress-percent').textContent = `${stats.percent}%`;
  const count = filter === 'completed' ? stats.completed : stats.active;
  const words = filter === 'completed' ? completedWords : activeWords;
  byId('active-count').textContent = `${count} ${words[plurals.select(count)]}`;
  ui.filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));

  const visible = visibleTasks(tasks, filter);
  const [title, description] = emptyState[filter];
  byId('empty-title').textContent = title;
  byId('empty-description').textContent = description;
  ui.empty.hidden = visible.length > 0;
  ui.footer.hidden = !stats.completed;

  const editor = ui.list.querySelector('.editor input');
  const draft = editor?.closest('li').dataset.id === editingId ? {
    value: editor.value,
    error: byId('edit-error').textContent,
  } : null;

  const rows = document.createDocumentFragment();
  for (const task of visible) rows.append(createRow(task));
  ui.list.replaceChildren(rows);
  if (draft) {
    const input = ui.list.querySelector('.editor input');
    input.value = draft.value;
    if (draft.error) {
      input.setAttribute('aria-invalid', 'true');
      const message = byId('edit-error');
      message.textContent = draft.error;
      message.hidden = false;
    }
  }
}

function focusFilter() {
  [...ui.filters].find(button => button.dataset.filter === filter).focus({ preventScroll: true });
}

function focusRow(id, selector, index) {
  const row = [...ui.list.children].find(item => item.dataset.id === id);
  const target = row?.querySelector(selector) ??
    ui.list.children[Math.min(index, ui.list.children.length - 1)]?.querySelector(selector);
  if (target) target.focus({ preventScroll: true });
  else focusFilter();
}

function closeEditor(id) {
  editingId = null;
  render();
  focusRow(id, '[data-action="edit"]', 0);
}

ui.addForm.addEventListener('submit', event => {
  event.preventDefault();
  const error = titleError(ui.title.value);
  setError(ui.title, ui.addError, error);
  if (error) return;

  if (filter === 'completed') filter = 'all';
  persist(addTask(tasks, ui.title.value, createId()), 'Задача добавлена.');
  ui.addForm.reset();
  ui.title.focus();
});

ui.title.addEventListener('input', () => setError(ui.title, ui.addError, ''));

for (const button of ui.filters) {
  button.addEventListener('click', () => {
    if (filter === button.dataset.filter) return;
    filter = button.dataset.filter;
    editingId = null;
    render();
  });
}

ui.list.addEventListener('change', event => {
  const checkbox = event.target;
  if (!checkbox.matches('.task-checkbox')) return;
  const row = checkbox.closest('li');
  const index = [...ui.list.children].indexOf(row);
  persist(setCompleted(tasks, row.dataset.id, checkbox.checked), checkbox.checked ? 'Задача выполнена.' : 'Задача снова активна.');
  focusRow(row.dataset.id, '.task-checkbox', index);
});

ui.list.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const row = button.closest('li');
  const id = row.dataset.id;

  if (button.dataset.action === 'edit') {
    editingId = id;
    render();
    const input = byId('edit-title');
    input.focus();
    input.select();
  } else if (button.dataset.action === 'cancel') {
    closeEditor(id);
  } else if (button.dataset.action === 'delete') {
    const index = [...ui.list.children].indexOf(row);
    persist(deleteTask(tasks, id), 'Задача удалена.');
    focusRow(id, '[data-action="delete"]', index);
  }
});

ui.list.addEventListener('submit', event => {
  event.preventDefault();
  if (!event.target.matches('.editor')) return;
  const input = byId('edit-title');
  const error = titleError(input.value);
  setError(input, byId('edit-error'), error);
  if (error) return;

  const id = editingId;
  editingId = null;
  persist(renameTask(tasks, id, input.value), 'Задача обновлена.');
  focusRow(id, '[data-action="edit"]', 0);
});

ui.list.addEventListener('input', event => {
  if (event.target.id === 'edit-title') setError(event.target, byId('edit-error'), '');
});

ui.list.addEventListener('keydown', event => {
  if (event.key === 'Escape' && event.target.closest('.editor')) closeEditor(editingId);
});

ui.clear.addEventListener('click', () => {
  const { completed } = taskStats(tasks);
  byId('clear-description').textContent = `Из списка исчезнет: ${completed} ${taskWords[plurals.select(completed)]}.`;
  ui.dialog.returnValue = 'cancel';
  ui.dialog.showModal();
});

ui.dialog.addEventListener('close', () => {
  if (ui.dialog.returnValue === 'confirm') {
    if (tasks.some(task => task.id === editingId && task.completed)) editingId = null;
    persist(clearCompleted(tasks), 'Выполненные задачи удалены.');
    focusFilter();
  } else {
    ui.clear.focus({ preventScroll: true });
  }
});

const date = new Date();
const today = byId('today');
today.dateTime = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short' }).format(date);
today.textContent = new Intl.DateTimeFormat('ru', { weekday: 'long', month: 'long', day: 'numeric' }).format(date);

if (initial.issue === 'damaged') {
  storageNotice('Часть сохранённых данных не удалось прочитать. Можно продолжить работу со списком.');
} else if (initial.issue === 'unavailable') {
  storageNotice('Хранилище недоступно. Задачи доступны до закрытия или перезагрузки страницы.');
}

render();
