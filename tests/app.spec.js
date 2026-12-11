import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { STORAGE_KEY } from '../src/storage.js';
import { MAX_TITLE_LENGTH } from '../src/tasks.js';

const require = createRequire(import.meta.url);
const errors = new WeakMap();

test.beforeEach(({ page }) => {
  const pageErrors = [];
  errors.set(page, pageErrors);
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });
});

test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

const titleInput = page => page.getByRole('textbox', { name: 'Новая задача' });
const tasks = page => page.getByRole('list', { name: 'Задачи' }).getByRole('listitem');
const checkbox = (page, name) => page.getByRole('checkbox', { name, exact: true });
const selectFilter = (page, name) => page.getByRole('button', { name, exact: true }).click();

async function add(page, title) {
  await titleInput(page).fill(title);
  await titleInput(page).press('Enter');
}

async function seed(page, raw) {
  await page.addInitScript(({ key, value }) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(key, value);
      sessionStorage.setItem('seeded', 'true');
    }
  }, { key: STORAGE_KEY, value: raw });
}

test('открывается осмысленное пустое состояние', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Ритм — мои задачи');
  await expect(page.getByRole('heading', { name: 'Пока нет задач' })).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '0 из 0 выполнено');
  await expect(page.locator('#storage-notice')).toBeHidden();
});

test('кнопка и Enter добавляют задачи, пробелы по краям удаляются', async ({ page }) => {
  await page.goto('./');
  await titleInput(page).fill('  Заполнить анкету  ');
  await page.getByRole('button', { name: 'Добавить' }).click();
  await add(page, 'Сверить список');
  await expect(tasks(page)).toHaveText(['Сверить список', 'Заполнить анкету']);
  await expect(titleInput(page)).toBeFocused();
  await expect(titleInput(page)).toHaveValue('');
});

test('выполнение и отмена обновляют прогресс и счётчик', async ({ page }) => {
  await page.goto('./');
  await add(page, 'Первая');
  await add(page, 'Вторая');
  await checkbox(page, 'Первая').check();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '1 из 2 выполнено');
  await expect(page.getByText('1 активная задача')).toBeVisible();
  await expect(page.getByText('50%', { exact: true })).toBeVisible();
  await expect(checkbox(page, 'Первая')).toBeFocused();
  await checkbox(page, 'Первая').uncheck();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '0 из 2 выполнено');
});

test('редактирование с Enter сохраняет статус и возвращает фокус', async ({ page }) => {
  await page.goto('./');
  await add(page, 'Черновик');
  await checkbox(page, 'Черновик').check();
  await page.getByRole('button', { name: 'Редактировать: Черновик' }).click();
  const editor = page.getByRole('textbox', { name: 'Текст задачи' });
  await expect(editor).toBeFocused();
  await editor.fill('Готовый текст');
  await editor.press('Enter');
  await expect(checkbox(page, 'Готовый текст')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Редактировать: Готовый текст' })).toBeFocused();
});

test('Escape отменяет редактирование с клавиатуры', async ({ page }) => {
  await page.goto('./');
  await add(page, 'Сохранённое название');
  const edit = page.getByRole('button', { name: 'Редактировать: Сохранённое название' });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(checkbox(page, 'Сохранённое название')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(edit).toBeFocused();
  await page.keyboard.press('Enter');
  const editor = page.getByRole('textbox', { name: 'Текст задачи' });
  await editor.fill('Черновые изменения');
  await editor.press('Escape');
  await expect(checkbox(page, 'Сохранённое название')).toBeVisible();
  await expect(edit).toBeFocused();
});

test('удаление одной задачи не затрагивает остальные и переживает перезагрузку', async ({ page }) => {
  await page.goto('./');
  await add(page, 'Оставить');
  await add(page, 'Удалить');
  await page.getByRole('button', { name: 'Удалить: Удалить' }).click();
  await expect(tasks(page)).toHaveText(['Оставить']);
  await expect(page.getByRole('button', { name: 'Удалить: Оставить' })).toBeFocused();
  await page.reload();
  await expect(tasks(page)).toHaveText(['Оставить']);
});

test('название и статус восстанавливаются после перезагрузки', async ({ page }) => {
  await page.goto('./');
  await add(page, 'Локальная задача');
  await checkbox(page, 'Локальная задача').check();
  await page.getByRole('button', { name: 'Редактировать: Локальная задача' }).click();
  await page.getByRole('textbox', { name: 'Текст задачи' }).fill('Сохранённая задача');
  await page.getByRole('button', { name: 'Сохранить изменения' }).click();
  await page.reload();
  await expect(checkbox(page, 'Сохранённая задача')).toBeChecked();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '1 из 1 выполнено');
});

test('все фильтры работают, новая задача видна при добавлении из выполненных', async ({ page }) => {
  await page.goto('./');
  await add(page, 'Первая');
  await add(page, 'Вторая');
  await checkbox(page, 'Первая').check();
  await selectFilter(page, 'Активные');
  await expect(tasks(page)).toHaveText(['Вторая']);
  await selectFilter(page, 'Выполненные');
  await expect(tasks(page)).toHaveText(['Первая']);
  await selectFilter(page, 'Все');
  await expect(tasks(page)).toHaveCount(2);
  await selectFilter(page, 'Выполненные');
  await add(page, 'Третья');
  await expect(page.getByRole('button', { name: 'Все', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(tasks(page)).toHaveText(['Третья', 'Вторая', 'Первая']);
});

test('изменение статуса сразу убирает строку из активного фильтра', async ({ page }) => {
  await page.goto('./');
  await add(page, 'Одно дело');
  await selectFilter(page, 'Активные');
  await checkbox(page, 'Одно дело').click();
  await expect(page.getByRole('heading', { name: 'Активных задач нет' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Активные', exact: true })).toBeFocused();
});

test('подтверждение очистки работает, Escape и «Отмена» сохраняют задачи', async ({ page }) => {
  await page.goto('./');
  for (const title of ['Оставить', 'Сделано раньше', 'Сделано только что']) await add(page, title);
  await checkbox(page, 'Сделано раньше').check();
  await checkbox(page, 'Сделано только что').check();
  const clear = page.getByRole('button', { name: 'Удалить выполненные' });
  const dialog = page.getByRole('dialog');
  await clear.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Отмена' })).toBeFocused();
  await expect(dialog.getByText('Из списка исчезнет: 2 задачи.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(clear).toBeFocused();
  await expect(tasks(page)).toHaveCount(3);
  await clear.click();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(tasks(page)).toHaveCount(3);
  await clear.click();
  await dialog.getByRole('button', { name: 'Удалить' }).click();
  await expect(tasks(page)).toHaveText(['Оставить']);
  await page.reload();
  await expect(tasks(page)).toHaveText(['Оставить']);
});

test('пустой и пробельный ввод не меняет список', async ({ page }) => {
  await page.goto('./');
  await add(page, '');
  await expect(titleInput(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#add-error')).toHaveText('Введите название задачи.');
  await add(page, '   ');
  await expect(tasks(page)).toHaveCount(0);
});

test('слишком длинный ввод отклоняется при добавлении и редактировании', async ({ page }) => {
  await page.goto('./');
  const atLimit = 'я'.repeat(MAX_TITLE_LENGTH);
  await add(page, atLimit + 'я');
  await expect(page.locator('#add-error')).toContainText('160');
  await expect(tasks(page)).toHaveCount(0);
  await add(page, atLimit);
  await expect(tasks(page)).toHaveCount(1);
  await page.getByRole('button', { name: `Редактировать: ${atLimit}` }).click();
  const editor = page.getByRole('textbox', { name: 'Текст задачи' });
  await editor.fill(atLimit + 'я');
  await editor.press('Enter');
  await expect(page.locator('#edit-error')).toContainText('160');
  await editor.press('Escape');
  await expect(checkbox(page, atLimit)).toBeVisible();
});

test('невалидный JSON не вызывает ошибки и заменяется при следующем сохранении', async ({ page }) => {
  await seed(page, '{"неполная запись":');
  await page.goto('./');
  await expect(page.locator('#storage-notice')).toContainText('не удалось прочитать');
  await expect(tasks(page)).toHaveCount(0);
  await add(page, 'Новая запись');
  await expect(page.locator('#storage-notice')).toBeHidden();
  await page.reload();
  await expect(checkbox(page, 'Новая запись')).toBeVisible();
});

test('при ошибке записи задачи остаются доступными в памяти', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  });
  await page.goto('./');
  await add(page, 'В этой вкладке');
  await expect(page.locator('#storage-notice')).toContainText('Не удалось сохранить задачи');
  await checkbox(page, 'В этой вкладке').check();
  await expect(checkbox(page, 'В этой вкладке')).toBeChecked();
  await page.reload();
  await expect(tasks(page)).toHaveCount(0);
});

test('HTML из ввода и хранилища отображается только как текст', async ({ page }) => {
  const markup = '<img src=x onerror="window.executed=1"><script>window.executed=1</script>';
  const storedMarkup = '<svg onload="window.executed=1"></svg>';
  await seed(page, JSON.stringify({ version: 1, tasks: [{ id: 'legacy', title: storedMarkup, completed: false }] }));
  await page.goto('./');
  await add(page, markup);
  await expect(tasks(page)).toHaveText([markup, storedMarkup]);
  await page.reload();
  await expect(tasks(page)).toHaveText([markup, storedMarkup]);
  await expect(tasks(page).locator('img, script, svg[onload]')).toHaveCount(0);
  expect(await page.evaluate(() => window.executed)).toBeUndefined();
});

for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
  test(`нет горизонтальной прокрутки, цели нажатия доступны на ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('./');
    await add(page, 'Д'.repeat(MAX_TITLE_LENGTH));
    await expect(tasks(page)).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    for (const button of await page.getByRole('button').all()) {
      if (!await button.isVisible()) continue;
      const bounds = await button.boundingBox();
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    }
    await checkbox(page, 'Д'.repeat(MAX_TITLE_LENGTH)).check();
    await expect(page.getByRole('button', { name: 'Удалить выполненные' })).toBeVisible();
  });
}

test('axe проверяет список и модальное подтверждение по WCAG 2.2 AA', async ({ page }) => {
  await page.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
  await page.goto('./');
  await add(page, 'Сделанное дело');
  await checkbox(page, 'Сделанное дело').check();

  for (const dialogOpen of [false, true]) {
    if (dialogOpen) await page.getByRole('button', { name: 'Удалить выполненные' }).click();
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run({
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      });
      return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }));
    });
    expect(violations).toEqual([]);
  }
});

test.describe('сенсорный экран', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('задача добавляется, отмечается и фильтруется касаниями', async ({ page }) => {
    await page.goto('./');
    await titleInput(page).fill('Задача с телефона');
    await page.getByRole('button', { name: 'Добавить' }).tap();
    await checkbox(page, 'Задача с телефона').tap();
    await page.getByRole('button', { name: 'Выполненные', exact: true }).tap();
    await expect(checkbox(page, 'Задача с телефона')).toBeChecked();
    await expect(page.getByRole('progressbar', { name: 'Прогресс выполнения' })).toHaveAttribute('aria-valuetext', '1 из 1 выполнено');
  });
});


test('счётчик соответствует фильтру и склоняется при изменении числа задач', async ({ page }) => {
  await page.goto('./');
  const count = page.locator('#active-count');
  await selectFilter(page, 'Выполненные');
  await expect(count).toHaveText('0 выполненных задач');
  for (const title of ['Один', 'Два', 'Три', 'Четыре', 'Пять', 'Шесть']) await add(page, title);
  await checkbox(page, 'Один').check();
  await selectFilter(page, 'Выполненные');
  await expect(count).toHaveText('1 выполненная задача');
  await selectFilter(page, 'Активные');
  await expect(count).toHaveText('5 активных задач');
  await checkbox(page, 'Два').click();
  await expect(checkbox(page, 'Два')).toHaveCount(0);
  await expect(count).toHaveText('4 активные задачи');
  await selectFilter(page, 'Выполненные');
  await expect(checkbox(page, 'Два')).toBeChecked();
  await expect(count).toHaveText('2 выполненные задачи');
  await checkbox(page, 'Два').click();
  await expect(checkbox(page, 'Два')).toHaveCount(0);
  await expect(count).toHaveText('1 выполненная задача');
  await selectFilter(page, 'Все');
  for (const title of ['Два', 'Три', 'Четыре', 'Пять']) await checkbox(page, title).check();
  await selectFilter(page, 'Выполненные');
  await expect(count).toHaveText('5 выполненных задач');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '5 из 6 выполнено');
  await selectFilter(page, 'Все');
  await expect(count).toHaveText('1 активная задача');
});
