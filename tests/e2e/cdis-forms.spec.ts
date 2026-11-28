import { expect, test } from '@playwright/test';
import { forms } from '../../src/data/form-definitions';
import { enterDemo } from './entry-helpers';

const casePath = '/documents/CDIS-024';

test('le psychologue ouvre F16–F22 en français et en arabe', async ({ page }) => {
  test.setTimeout(240000);
  await enterDemo(page, 'p2');
  for (const form of forms.slice(15)) {
    await page.goto(`${casePath}/${form.id}`);
    await expect(page.getByRole('heading', { name: form.title.fr, exact: true })).toBeVisible({
      timeout: 40000,
    });
  }
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  const form = forms.find((definition) => definition.id === 'F22')!;
  await expect(page.getByRole('heading', { name: form.title.ar, exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('la grille éducative conserve un brouillon et un lien clinique reste refusé', async ({
  page,
}) => {
  await enterDemo(page, 'p3');
  await page.goto(`${casePath}/F17`);
  const openSection = () =>
    page.getByRole('button', { name: /Observation descriptive des acquis/ }).click();
  await openSection();
  const domain = page.getByRole('textbox', { name: 'Domaine 1', exact: true });
  if (!(await domain.count())) {
    await page.getByRole('button', { name: 'Ajouter une ligne', exact: true }).click();
  }
  await domain.fill('Atelier de lecture — démonstration');
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/forms') &&
        response.request().method() === 'POST' &&
        response.ok(),
    ),
    page.getByRole('button', { name: 'Enregistrer le brouillon', exact: true }).click(),
  ]);
  await page.reload();
  await openSection();
  await expect(domain).toHaveValue('Atelier de lecture — démonstration');
  const denied = await page.request.get('/api/v1/cases/CDIS-024/forms/F22/access?intent=open');
  expect(denied.status()).toBe(404);
  await page.goto(`${casePath}/F22`);
  await expect(page.getByRole('heading', { name: 'Accès restreint' })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('button', { name: 'Demander l’accès' })).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Enregistrer le brouillon', exact: true }),
  ).toHaveCount(0);
});
