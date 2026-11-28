import { expect, test } from '@playwright/test';
import { enterDemo, leaveDemo } from './entry-helpers';

const profiles = [
  ['p1', 'social', 'rgb(36, 118, 94)'],
  ['p2', 'psychologist', 'rgb(104, 71, 138)'],
  ['p3', 'educator', 'rgb(45, 95, 155)'],
  ['p4', 'administration', 'rgb(132, 87, 26)'],
  ['demo-regional-admin', 'regional_admin', 'rgb(23, 103, 114)'],
  ['demo-national-admin', 'national_admin', 'rgb(18, 62, 83)'],
] as const;

for (const [profile, role, color] of profiles) {
  test(`applique la couleur du rôle ${role} aux titres et commandes`, async ({ page }) => {
    await enterDemo(page, profile);
    const shell = page.locator('.journey-shell');
    await expect(shell).toHaveAttribute('data-professional-role', role);
    await expect(shell.locator('.page-heading h1')).toHaveCSS('color', color);
    await expect(shell.locator('.journey-profile-trigger small')).toHaveCSS('color', color);
    await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(245, 247, 248)');
    await expect(shell.locator('.journey-shell-header')).toHaveCSS('background-color', 'rgb(255, 255, 255)');

    await page.getByRole('button', { name: 'Menu professionnel', exact: true }).click();
    await page.getByRole('link', { name: 'Calendrier', exact: true }).click();
    const appointment = page.getByRole('button', { name: 'Nouveau rendez-vous', exact: true });
    await page.mouse.move(0, 0);
    await expect(appointment).toHaveCSS('background-color', color);
    await expect(appointment).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(shell.getByRole('button', { name: 'Retour', exact: true })).toHaveCSS('color', color);
    await expect(shell.locator('.calendar-panel')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await appointment.click();
    await page.mouse.move(0, 0);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading')).toHaveCSS('color', color);
    await expect(dialog.getByRole('button', { name: 'Enregistrer', exact: true })).toHaveCSS('background-color', color);
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).click();

    if (role === 'educator') {
      await page.getByRole('button', { name: 'العربية', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(shell.locator('.page-heading h1')).toHaveCSS('color', color);
      await page.getByRole('button', { name: 'Français', exact: true }).click();
      await page.goto('/assigned-children');
      await expect(shell.locator('.page-heading h1')).toHaveCSS('color', color);
      await expect(shell.locator('.assigned-hero h2')).toHaveCSS('color', 'rgb(255, 255, 255)');
      await leaveDemo(page);
      await expect(shell).toHaveCount(0);
      expect(await page.locator('body').evaluate((body) => getComputedStyle(body).getPropertyValue('--role-accent').trim())).toBe('');
    }
  });
}
