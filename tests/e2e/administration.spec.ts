import { expect, test } from '@playwright/test';
import { enterDemo } from './entry-helpers';

test('administration nationale : catalogue, groupes et rapport bilingue', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enterDemo(page, 'demo-national-admin');
  await page.getByRole('button', { name: 'Menu professionnel' }).click();
  await page.getByRole('banner').getByRole('link', { name: 'Administration', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Administration nationale' })).toBeVisible();
  const download = page.getByRole('button', { name: 'Télécharger le rapport PDF' });
  await expect(download).toBeEnabled();
  const fr = page.waitForEvent('download');
  await download.click();
  expect((await fr).suggestedFilename()).toBe('masar-statistiques-fr.pdf');
  await page.getByRole('button', { name: 'Modèles de formulaires', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'F22' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Groupes', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Créer un groupe' })).toBeVisible();
  await page.getByRole('button', { name: 'Indicateurs', exact: true }).click();
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const arabic = page.waitForEvent('download');
  await page.getByRole('button', { name: 'تنزيل التقرير PDF' }).click();
  expect((await arabic).suggestedFilename()).toBe('masar-statistiques-ar.pdf');
  await page.getByRole('button', { name: 'Français', exact: true }).click();
  const register = await page.request.get('/api/v1/admin/cases?limit=1');
  const { cases } = await register.json();
  const code = cases[0].child_code as string;
  const search = page.getByRole('searchbox', { name: 'Recherche administrative par code enfant' });
  await search.fill(code);
  await page
    .locator('#admin-search-suggestions')
    .getByRole('link', { name: code, exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/administration/cases/${code}$`));
  await expect(page.getByRole('heading', { name: code, exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
