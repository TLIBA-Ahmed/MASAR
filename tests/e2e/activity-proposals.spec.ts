import { expect, test } from '@playwright/test';
import { enterDemo } from './entry-helpers';

const url = process.env.MASAR_ACTIVITY_UI_URL;
test.skip(!url, 'Requires a dedicated synthetic recipe stack');
if (url) test.use({ baseURL: url, actionTimeout: 25_000 });

for (const language of ['fr', 'ar'] as const) {
  test(`document unique d’activité et revue professionnelle en ${language}`, async ({ page }) => {
    test.setTimeout(480_000);
    const ar = language === 'ar';
    const text = (fr: string, arabic: string) => ar ? arabic : fr;
    await enterDemo(page, 'p3', 145_000);
    if (ar) await page.getByRole('button', { name: 'العربية', exact: true }).click();
    await page.goto('/cases/CDIS-024/stages/3');
    await page.getByRole('tab', { name: /الأهداف|Objectifs/ }).click();
    const assistant = page.locator('.stage-assistant');
    await assistant.locator('summary').click();
    await assistant.getByRole('textbox', { name: text('Quelle est votre intention ?', 'ما الذي تريد اقتراحه؟') })
      .fill(text('Préparer une activité de groupe liée aux objectifs confirmés.', 'إعداد نشاط جماعي مرتبط بالأهداف المؤكدة.'));
    const material = assistant.getByText(text('Matériel disponible', 'المواد المتاحة'), { exact: true });
    if (await material.count()) {
      await material.click();
      for (const checkbox of await assistant.locator('input[type="checkbox"]').all()) await checkbox.check();
    }
    const generated = page.waitForResponse((response) => response.url().endsWith('/api/v1/recommendations/generate')
      && response.request().method() === 'POST', { timeout: 160_000 });
    await assistant.getByRole('button', { name: text('Créer le document de recommandation', 'إنشاء وثيقة التوصية') }).click();
    const response = await generated;
    expect(response.ok()).toBe(true);
    expect((await response.json()).status).toBe('completed');
    const report = page.getByRole('dialog', { name: text('Document de recommandation', 'وثيقة التوصية') });
    await expect(report.locator('.recommendation-document')).toHaveCount(1);
    await expect(report).toContainText(text('Objectifs confirmés', 'الأهداف المؤكدة'));
    await expect(report).toContainText(text('Sources', 'المصادر'));
    await expect(report).not.toContainText(/\b\d+(?:[.,]\d+)?%\b/);
    const accept = report.getByRole('button', { name: text('Accepter', 'قبول') });
    await expect(accept).toBeVisible({ timeout: 170_000 });
    await accept.click();
    const review = page.getByRole('dialog', { name: text('Votre avis professionnel sur le document', 'رأيك المهني حول الوثيقة') });
    await review.getByRole('textbox').fill(text('Avis motivé sur le document.', 'رأي مهني مبرر بشأن الوثيقة.'));
    await review.getByRole('button', { name: text('Enregistrer l’avis', 'حفظ الرأي') }).click();
    await expect(review).not.toBeVisible();
  });
}
