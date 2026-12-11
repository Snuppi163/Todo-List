import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTasks, saveTasks, STORAGE_KEY } from '../src/storage.js';

const record = { id: 'a', title: 'Проверить почту', completed: true };

function memoryStorage(initialValue = null) {
  let value = initialValue;
  return () => ({
    getItem(key) {
      assert.equal(key, STORAGE_KEY);
      return value;
    },
    setItem(key, text) {
      assert.equal(key, STORAGE_KEY);
      value = text;
    },
  });
}

test('чистое хранилище считается нормальным пустым состоянием', () => {
  assert.deepEqual(loadTasks(memoryStorage()), { tasks: [], issue: null });
});

test('сохраняет и восстанавливает все поля в исходном порядке', () => {
  const storage = memoryStorage();
  const tasks = [record, { ...record, id: 'b', completed: false }];
  assert.equal(saveTasks(storage, tasks), true);
  assert.deepEqual(loadTasks(storage), { tasks, issue: null });
  assert.equal(JSON.parse(storage().getItem(STORAGE_KEY)).version, 1);
});

test('повреждённый JSON открывает пустой список и остаётся доступен до записи', () => {
  const storage = memoryStorage('{');
  assert.deepEqual(loadTasks(storage), { tasks: [], issue: 'damaged' });
  assert.equal(storage().getItem(STORAGE_KEY), '{');
});

test('неизвестную версию и неправильную структуру хранилища можно обнаружить', () => {
  for (const data of [null, [], { version: 2, tasks: [record] }, { version: 1, tasks: {} }]) {
    assert.deepEqual(loadTasks(memoryStorage(JSON.stringify(data))), { tasks: [], issue: 'damaged' });
  }
});

test('валидные записи восстанавливаются после частичного повреждения', () => {
  const storage = memoryStorage(JSON.stringify({
    version: 1,
    tasks: [false, record, { ...record, title: 'Дубликат' }, { ...record, id: 'b', completed: 'true' },
      { ...record, id: 'c', title: ' ' }, { ...record, id: 'd', title: 'я'.repeat(161) }, { ...record, id: 'e', title: '  Позвонить ' }],
  }));
  assert.deepEqual(loadTasks(storage), { tasks: [record, { ...record, id: 'e', title: 'Позвонить' }], issue: 'damaged' });
});

test('недоступность самого localStorage обрабатывается при чтении и записи', () => {
  const denied = () => { throw new DOMException('Denied', 'SecurityError'); };
  assert.deepEqual(loadTasks(denied), { tasks: [], issue: 'unavailable' });
  assert.equal(saveTasks(denied, [record]), false);
});

test('при превышении квоты возвращается ошибка, предыдущая запись остаётся', () => {
  const raw = JSON.stringify({ version: 1, tasks: [record] });
  const quota = () => ({
    getItem: () => raw,
    setItem() { throw new DOMException('Full', 'QuotaExceededError'); },
  });
  assert.equal(saveTasks(quota, []), false);
  assert.deepEqual(loadTasks(quota), { tasks: [record], issue: null });
});
