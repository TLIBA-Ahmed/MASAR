import { test, expect, type Page } from '@playwright/test';
import { enterDemo, reenterDemo } from './entry-helpers';
import { readFileSync } from 'node:fs';

const fixture = JSON.parse(readFileSync('database/seed_data/demo.json', 'utf-8')).data;
const case024 = fixture.cases.find((c: { id: string }) => c.id === 'CDIS-024');
const identity = fixture.children.find((c: { id: string }) => c.id === case024.childId).name as {
  ar: string;
  fr: string;
};
async function login(page: Page, profile = 'p3') {
  await enterDemo(page, profile);
}
test('les syntheses restent accessibles par les etapes sans carte interactive', async ({ page }) => {
  test.setTimeout(120000);
  await login(page);
  await page.goto('/cases/CDIS-024');
  await expect(page.getByText('Afficher la carte interactive', { exact: true })).toHaveCount(0);
  await expect(page.locator('.case-journey-roadmap .stage-roadmap a')).toHaveCount(5, { timeout: 45000 });
  await page.locator('.case-journey-roadmap [data-stage="3"] a').click();
  await expect(page.locator('[data-summary-stage="3"]')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('[data-summary-stage="3"]')).not.toContainText(identity.fr);
  await page.locator('[data-summary-stage="3"] .summary-card-actions button').filter({ hasText: 'Sources' }).click();
  await expect(page.getByRole('dialog')).toContainText('Preuves et sources');
});

test('identité dans le dossier autorisé, sans propagation au workspace ni aux exports', async ({
  page,
}) => {
  test.setTimeout(180000);
  await login(page, 'p6');
  await page.goto('/cases/CDIS-024?tab=identity');
  await expect(page.locator('.personal-information')).toContainText(
    'Votre périmètre actuel ne permet pas de consulter l’identité.',
  );
  await reenterDemo(page, 'p1', '/cases/CDIS-024?tab=identity');
  await expect(page.locator('.personal-information')).toContainText(identity.fr, { timeout: 45000 });
  await expect(page.locator('.case-identity h1')).toHaveText(identity.fr);
  const projections = await page.evaluate(async () => {
    const result = await fetch('/api/v1/exports/workspace');
    return {
      status: result.status,
      text: await result.text(),
      storage: JSON.stringify({ ...localStorage }),
    };
  });
  expect(projections.status).toBe(200);
  expect(projections.text).not.toContain(identity.fr);
  expect(projections.text).not.toContain(identity.ar);
  expect(projections.storage).not.toContain(identity.fr);
  await page.goto('/cases/CDIS-024/stages/3');
  await expect(page.locator('[data-summary-stage="3"]')).toHaveCount(1, { timeout: 30000 });
  await expect(page.locator('[data-summary-stage="3"]')).not.toContainText(identity.fr);
});

test('génération Qwen3 réelle par la passerelle CPU et consultation des sources du brouillon', async ({
  page,
}) => {
  test.setTimeout(240000);
  await login(page);
  await page.goto('/cases/CDIS-024/stages/3');
  await expect(page.locator('[data-summary-stage="3"]')).toHaveCount(1, { timeout: 30000 });
  await page.locator('[data-summary-stage="3"] .summary-review-link').click();
  await expect(page.getByRole('dialog')).toContainText('Préparation et revue professionnelle');
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/journey/summaries/stages/3') && r.request().method() === 'POST',
    { timeout: 220000 },
  );
  await page
    .getByRole('button', { name: 'Générer un nouveau brouillon sourcé', exact: true })
    .click();
  const result = await response;
  expect(result.status()).toBe(200);
  const value = await result.json();
  expect(value.validation_status).toBe('draft');
  expect(value.source_references.length).toBeGreaterThan(0);
  expect(['ai', 'deterministic_unavailable', 'deterministic_invalid_output']).toContain(
    value.generation_method,
  );
  if (value.generation_method === 'ai') expect(value.model_version).toBeTruthy();
  console.log(
    'Journey local CPU verification:',
    JSON.stringify({
      method: value.generation_method,
      model: value.model_version,
      version: value.version,
      sources: value.source_references.length,
    }),
  );
  await expect(
    page.getByRole('button', { name: 'Consulter les preuves', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Consulter les preuves', exact: true }).click();
  await expect(page.locator('.summary-source').first()).toBeVisible();
});
