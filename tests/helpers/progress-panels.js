import { expect } from '@playwright/test';

export async function openProgressPanel(page, name) {
  const toggle = page.getByRole('button', {name, exact: true});
  await expect(toggle).toBeVisible();
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}
