import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addTask, clearCompleted, deleteTask, MAX_TITLE_LENGTH, renameTask, setCompleted, taskStats, titleError, visibleTasks } from '../src/tasks.js';

const active = Object.freeze({ id: 'a', title: 'Проверить почту', completed: false });
const completed = Object.freeze({ id: 'b', title: 'Отправить отчёт', completed: true });
const tasks = Object.freeze([active, completed]);

test('добавление обрезает пробелы, ставит задачу первой и сохраняет старые записи', () => {
  assert.deepEqual(addTask(tasks, '  Заполнить форму  ', 'c'), [
    { id: 'c', title: 'Заполнить форму', completed: false },
    ...tasks,
  ]);
  assert.equal(tasks.length, 2);
});

test('пробельные и пустые названия запрещены', () => {
  for (const title of ['', ' \t\n\u00a0']) {
    assert.ok(titleError(title));
    assert.throws(() => addTask(tasks, title, 'x'), RangeError);
    assert.throws(() => renameTask(tasks, 'a', title), RangeError);
  }
});

test('название на пределе длины допустимо, сверх предела отклоняется', () => {
  const limit = 'а'.repeat(MAX_TITLE_LENGTH);
  assert.equal(titleError(` ${limit} `), '');
  assert.ok(titleError(limit + 'а'));
  assert.throws(() => addTask(tasks, limit + 'а', 'x'), RangeError);
});

test('редактирование сохраняет id, статус и порядок', () => {
  const next = renameTask(tasks, 'b', '  Сдать отчёт ');
  assert.deepEqual(next, [active, { ...completed, title: 'Сдать отчёт' }]);
  assert.equal(completed.title, 'Отправить отчёт');
});

test('одноимённые задачи различаются по id', () => {
  const next = addTask(tasks, active.title, 'c');
  assert.deepEqual(deleteTask(next, 'c'), tasks);
});

test('статус меняется в обе стороны', () => {
  const next = setCompleted(tasks, 'a', true);
  assert.equal(next[0].completed, true);
  assert.deepEqual(setCompleted(next, 'a', false), tasks);
});

test('удаление по id сохраняет остальные записи', () => {
  assert.deepEqual(deleteTask(tasks, 'a'), [completed]);
  assert.deepEqual(deleteTask(tasks, 'missing'), tasks);
});

test('очистка удаляет только выполненные задачи', () => {
  assert.deepEqual(clearCompleted(tasks), [active]);
  assert.deepEqual(clearCompleted([completed]), []);
});

test('фильтры возвращают записи в исходном порядке', () => {
  assert.deepEqual(visibleTasks(tasks, 'all'), tasks);
  assert.deepEqual(visibleTasks(tasks, 'active'), [active]);
  assert.deepEqual(visibleTasks(tasks, 'completed'), [completed]);
});

test('статистика округляет долю и обрабатывает пустой список', () => {
  assert.deepEqual(taskStats([active, { ...active, id: 'c' }, completed]), { total: 3, completed: 1, active: 2, percent: 33 });
  assert.deepEqual(taskStats([]), { total: 0, completed: 0, active: 0, percent: 0 });
});
