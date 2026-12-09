import { chromium, expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { enterDemo } from './entry-helpers';

test('le microphone et Whisper CPU transcrivent un formulaire psychologique éditable sans autosave', async ({ browserName }, info) => {
  const sample = process.env.MASAR_TEST_VOICE_FR;
  test.skip(browserName !== 'chromium', 'La fixture de microphone utilise Chromium');
  test.skip(!sample, 'MASAR_TEST_VOICE_FR doit désigner une phrase synthétique au format WAV');
  test.setTimeout(180_000);
  const browser = await chromium.launch({
    executablePath: info.project.use.launchOptions?.executablePath,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${resolve(sample!)}`],
  });
  try {
    const page = await browser.newPage({ baseURL: info.project.use.baseURL });
    let formWrites = 0;
    const destinations: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (request.method() === 'POST' && url.pathname === '/api/v1/forms') formWrites++;
      if (url.pathname.endsWith('/transcription')) destinations.push(url.origin);
    });
    await enterDemo(page, 'p2');
    const form = '/documents/CDIS-024/F18?fromStage=3&new=1';
    await page.goto(form + '&view=1');
    await expect(page.getByText('Consultation seule selon vos autorisations.')).toBeVisible({ timeout: 60000 });
    await expect(page.getByRole('button', { name: 'Saisie vocale' })).toHaveCount(0);
    await page.goto(form);
    const field = page.getByLabel('Motif et demande de consultation', { exact: true });
    await expect(field).toBeEditable({ timeout: 60000 });
    const startingValue = await field.inputValue();
    await field.locator('xpath=../..').getByRole('button', { name: 'Saisie vocale' }).click();
    await page.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect(page.locator('.voice-recording time')).toHaveText('0:07', { timeout: 18000 });
    const response = page.waitForResponse((result) => new URL(result.url()).pathname.endsWith('/transcription'));
    await page.getByRole('button', { name: 'Arrêter l’enregistrement' }).click();
    expect((await response).status()).toBe(200);
    const preview = page.getByRole('textbox', { name: 'Relire ou corriger le texte' });
    expect((await preview.inputValue()).trim().split(/\s+/).length).toBeGreaterThanOrEqual(3);
    await expect(field).toHaveValue(startingValue);
    await preview.fill('Atelier de lecture relu.');
    await page.getByRole('button', { name: 'Insérer le texte' }).click();
    await expect(page.getByRole('textbox', { name: 'Motif et demande de consultation' })).toHaveValue(/Atelier de lecture relu\./);
    await expect(page.getByText(/Pour conserver le texte dicté/)).toBeVisible();
    // Explicitly allow the normal one-second autosave interval to elapse.
    await page.waitForTimeout(1400);
    expect(formWrites).toBe(0);
    expect(destinations).toEqual([new URL(page.url()).origin]);
  } finally {
    await browser.close();
  }
});
