import { expect, test } from '@playwright/test';

const examples = [
  'Собрать материалы для портфолио',
  'Уточнить время встречи с командой',
  'Добавить заметки после встречи',
  'Проверить правки в макете',
  'Отправить файлы на ревью',
];

for (const screen of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'empty', width: 1440, height: 900 },
]) {
  test(`скриншот — ${screen.name}`, async ({ page }) => {
    await page.setViewportSize({ width: screen.width, height: screen.height });
    await page.clock.setFixedTime(new Date('2026-03-16T12:00:00Z'));
    await page.goto('./');
    if (screen.name !== 'empty') {
      const input = page.getByRole('textbox', { name: 'Новая задача' });
      for (const title of [...examples].reverse()) {
        await input.fill(title);
        await input.press('Enter');
      }
      for (const title of examples.slice(-2)) await page.getByRole('checkbox', { name: title }).check();
      await page.locator(':focus').blur();
      await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '2 из 5 выполнено');
    } else {
      await expect(page.getByRole('heading', { name: 'Пока нет задач' })).toBeVisible();
    }
    await page.screenshot({ path: `docs/screenshots/${screen.name}.png`, fullPage: true, animations: 'disabled' });
  });
}
