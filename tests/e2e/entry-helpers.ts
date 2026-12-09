import { expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';

export const demoLoginButton = 'Se connecter à mon compte de démo';
export function demoCode(profile: string) {
  return execFileSync(
    process.env.MASAR_TEST_PYTHON ?? '.venv/Scripts/python.exe',
    ['-m', 'backend.identity', profile],
    { encoding: 'utf8' },
  ).trim();
}

export async function chooseDemoWorkplace(page: Page, profile = 'p3') {
  await page.getByRole('button', { name: 'Français', exact: true }).click();
  await page
    .getByRole('list', { name: 'Les 24 gouvernorats' })
    .getByRole('button', { name: profile === 'p5' ? 'Gabès' : 'Siliana', exact: true })
    .click();
  await page.getByRole('button', { name: 'Continuer vers la connexion', exact: true }).click();
  await expect(page.locator('.login-content select')).toBeEnabled();
  await page.locator('.login-content select').selectOption(profile);
  await page.getByLabel(/Code d’accès de démo/).fill(demoCode(profile));
}
export async function enterDemo(page: Page, profile = 'p3', workspaceTimeout = 30000) {
  await page.goto('/');
  await chooseDemoWorkplace(page, profile);
  await page.getByRole('button', { name: demoLoginButton, exact: true }).click();
  await expect(
    page.getByRole('heading', { name: "Suivi du parcours de l'enfant", exact: true }),
  ).toBeVisible({ timeout: workspaceTimeout });
}

export async function leaveDemo(page: Page) {
  await page.getByRole('button', { name: 'Menu professionnel', exact: true }).click();
  const revoked = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/v1/auth/logout') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Déconnexion', exact: true }).click();
  expect((await revoked).ok()).toBe(true);
  await expect(page).toHaveURL(/\/$/);
}

export async function reenterDemo(page: Page, profile: string, path?: string) {
  await leaveDemo(page);
  await enterDemo(page, profile);
  if (path) await page.goto(path);
}
