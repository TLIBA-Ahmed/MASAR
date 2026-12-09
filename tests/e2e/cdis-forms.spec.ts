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

test('les brouillons F17 restent distincts par étape et les versions s’ouvrent en lecture seule', async ({ page }) => {
  test.setTimeout(300000);
  await enterDemo(page, 'p3');
  const stagePath = '/cases/CDIS-024/stages/';
  const domain = page.getByRole('textbox', { name: 'Domaine 1', exact: true });
  const details = page.getByRole('button', { name: /Observation descriptive des acquis/ });
  const back = page.getByRole('button', { name: 'Retour', exact: true });
  const saveDraft = page.getByRole('button', { name: 'Enregistrer le brouillon', exact: true });
  await page.goto('/cases/CDIS-024');
  const openForm = async (stage: number) => {
    await page.locator(`.stage-roadmap [data-stage="${stage}"] a`).click();
    await expect(page).toHaveURL(new RegExp(`${stagePath}${stage}$`));
    await page.locator('.stage-records > li').filter({ hasText: /F17/ })
      .getByRole('link', { name: 'Ouvrir le formulaire' }).click();
    await expect(page).toHaveURL(new RegExp(`/F17\\?fromStage=${stage}$`));
    await details.click();
    await expect(page.getByRole('button', { name: 'Saisie vocale' })).toHaveCount(1);
  };
  for (const stage of [2, 3]) {
    await openForm(stage);
    if (!(await domain.count())) await page.getByRole('button', { name: 'Ajouter une ligne', exact: true }).click();
    await domain.fill(`Observation synthétique, étape ${stage}`);
    const saved = page.waitForResponse((res) => res.url().endsWith('/api/v1/forms') && res.request().method() === 'POST' && res.ok());
    await saveDraft.click();
    expect((await saved).request().postDataJSON().stage).toBe(stage);
    await expect(saveDraft).toBeEnabled();
    await back.click();
    await expect(page).toHaveURL(new RegExp(`${stagePath}${stage}$`));
    await back.click();
    await expect(page).toHaveURL(/\/cases\/CDIS-024$/);
  }

  await openForm(2);
  await expect(domain).toHaveValue('Observation synthétique, étape 2');
  await back.click();
  await expect(page).toHaveURL(new RegExp(`${stagePath}2$`));
  const restricted = page.locator('.stage-records > li').filter({ hasText: /F22/ });
  await expect(restricted).toContainText('Accès restreint');
  await expect(restricted.getByRole('link')).toHaveCount(0);
  await page.locator('.stage-document-history > summary').click();
  await page.locator('.stage-document-history li').filter({ hasText: /F17/ })
    .getByRole('link', { name: 'Ouvrir la version' }).click();
  await expect(page).toHaveURL(/\/F17\?version=.+&view=1&fromStage=2$/);
  await details.click();
  await expect(page.getByRole('cell', { name: 'Observation synthétique, étape 2', exact: true })).toBeVisible();
  await expect(domain).toHaveCount(0);
  await expect(saveDraft).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Saisie vocale' })).toHaveCount(0);
});
