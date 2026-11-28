import { test, expect } from '@playwright/test';
import { enterDemo, reenterDemo } from './entry-helpers';

const caseId = 'CDIS-024';
const casePath = '/cases/' + caseId;
const card = '.journey-child-card[href="' + casePath + '"]';

test('ouvre le dossier directement après une recherche nominative et un filtre de groupe', async ({
  page,
}) => {
  const identityRead = page.waitForResponse((response) =>
    response.url().endsWith('/api/v1' + casePath + '/identity?view=display'),
  );
  await enterDemo(page);
  const response = await identityRead;
  expect(response.ok()).toBe(true);
  const identity = await response.json();
  const search = page.getByRole('searchbox', { name: 'Rechercher un enfant', exact: true });
  const group = page.getByRole('combobox', { name: 'Groupe autorisé' });
  await expect(group.locator('option[value="group-b"]')).toHaveCount(0);
  await group.selectOption('group-a');
  await search.fill(identity.name.fr);
  await expect(page.locator(card).locator('strong')).toHaveText(identity.name.fr);
  await expect(page.locator('.journey-child-card')).toHaveCount(1);
  await page.locator(card).click();
  await expect(page).toHaveURL(new RegExp(casePath + '$'));
  await expect(page.locator('.case-identity h1')).toHaveText(identity.name.fr);
  await page.locator('.checkpoint-3 button').click();
  await expect(page).toHaveURL(new RegExp(casePath + '/stages/3$'));
  await expect(
    page.getByRole('heading', { name: 'Réhabilitation et accompagnement', exact: true }),
  ).toBeVisible();
  const main = page.locator('.case-stage-page');
  await expect(
    main.getByRole('link', { name: 'Bibliothèque éducative', exact: true }),
  ).toBeVisible();
  await expect(
    main.getByRole('heading', { name: 'Recommandations intelligentes de l’étape' }),
  ).toBeVisible();
  await expect(main.locator('.journey-substeps li')).toHaveCount(10);
  await expect(main.locator('#stage-forms')).toContainText('F13');
  await expect(main.locator('#stage-forms')).not.toContainText('F12');
  await expect(main.locator('.case-profile-context')).toContainText('Présences et absences');
  await main
    .locator('#stage-forms li')
    .filter({ hasText: 'F13' })
    .getByRole('link', { name: /Ouvrir le formulaire|Consulter/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/documents\/CDIS-024\/F13/);
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(casePath + '/stages/3$'));
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(casePath + '$'));
});

test('parcours WebGL horizontal sur ordinateur et repli 2D utilisable en RTL mobile', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enterDemo(page);
  const map = page.locator('.tunisia-map-card');
  const viewport = map.locator('.tunisia-map-viewport');
  await expect(viewport).toHaveAttribute('data-mode', '3d');
  await expect(viewport).toHaveAttribute('data-layout', 'horizontal');
  await expect(map.locator('.tunisia-webgl canvas')).toBeVisible();
  const checkpoints = map.getByRole('button', { name: /^Étape [1-5] — / });
  await expect(checkpoints).toHaveCount(5);
  const coordinates = await checkpoints.evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().x),
  );
  expect(coordinates).toEqual([...coordinates].sort((a, b) => a - b));
  await page.screenshot({ path: '.tmp/journey-centric-desktop.png' });
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(checkpoints).toHaveCount(5);
  await page.screenshot({ path: '.tmp/journey-centric-tablet.png' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '2D', exact: true }).click();
  const road = map.getByTestId('journey-road-2d');
  const geometry = await road.getAttribute('d');
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(road).toHaveAttribute('d', geometry!);
  await expect(viewport).toHaveAttribute('dir', 'ltr');
  expect(
    await map
      .locator('.journey-map-scroll')
      .evaluate((node) => node.scrollWidth > node.clientWidth),
  ).toBe(true);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
  await page.screenshot({ path: '.tmp/journey-centric-mobile-ar.png' });
  const fifth = viewport.getByRole('button', { name: /المرحلة 5 —/ });
  await fifth.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/child-journey\/stages\/5$/);
  expect(errors).toEqual([]);
});

test('inscription depuis le premier repère et validation verte persistante', async ({ page }) => {
  await enterDemo(page, 'p1');
  await expect(page.getByRole('button', { name: 'Ajouter un enfant', exact: true })).toHaveCount(0);
  await page.locator('.checkpoint-1 button').click();
  await expect(page).toHaveURL(/\/child-journey\/stages\/1$/);
  await page.getByRole('button', { name: 'Ajouter un enfant', exact: true }).click();
  const wizard = page.getByRole('dialog');
  await wizard.getByLabel(/Nom en arabe/).fill('نوڤاس ريلون');
  await wizard.getByLabel('Nom en français').fill('Novas Reylun');
  await wizard.getByLabel('Date de naissance').fill('2014-03-15');
  await wizard.getByLabel('Sexe', { exact: true }).selectOption('female');
  await wizard.getByRole('button', { name: 'Suivant', exact: true }).click();
  await wizard.getByRole('button', { name: 'Suivant', exact: true }).click();
  await wizard.getByRole('button', { name: 'Créer le dossier', exact: true }).click();
  await expect(page).toHaveURL(/\/cases\/CDIS-\d+$/, { timeout: 30000 });
  const destination = page.url();
  await expect(page.locator('.case-identity p bdi')).toHaveText(/^\d{8}$/, { timeout: 30000 });
  await page.locator('.checkpoint-1 button').click();
  await page.getByRole('button', { name: 'Valider l’étape', exact: true }).click();
  const decision = page.getByRole('dialog');
  await decision.getByLabel('Motif de la décision').fill('Dossier synthétique relu et vérifié');
  await decision.getByRole('button', { name: 'Valider l’étape', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Rouvrir l’étape', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(page).toHaveURL(destination);
  await page.getByRole('button', { name: '2D', exact: true }).click({ timeout: 45000 });
  await expect(page.locator('.checkpoint-1')).toHaveClass(/state-completed/, { timeout: 30000 });
  expect(
    await page
      .locator('.checkpoint-1')
      .evaluate((node) => getComputedStyle(node).getPropertyValue('--checkpoint-color').trim()),
  ).toBe('#23835e');
  await page.reload();
  await page.getByRole('button', { name: '2D', exact: true }).click({ timeout: 45000 });
  await expect(page.locator('.checkpoint-1')).toHaveClass(/state-completed/, { timeout: 30000 });
  await page.locator('.checkpoint-1 button').click();
  await page.getByRole('button', { name: 'Rouvrir l’étape', exact: true }).click();
  await decision.getByLabel('Motif de la décision').fill('Nouvelle pièce à vérifier');
  await decision.getByRole('button', { name: 'Rouvrir l’étape', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Valider l’étape', exact: true })).toBeVisible();
});

test('historique de prolongation, orientation et anciennes routes sous garde serveur', async ({
  page,
}) => {
  test.setTimeout(240000);
  await enterDemo(page, 'p2');
  await page.goto('/child-journey/CDIS-014');
  await expect(page).toHaveURL(/\/cases\/CDIS-014$/, { timeout: 60000 });
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.getByTestId('rehabilitation-loop-2d')).toBeVisible();
  await page.getByRole('tab', { name: 'Historique', exact: false }).click();
  await expect(page.locator('.journey-cycles article')).toHaveCount(2);
  await expect(page.locator('.journey-plan-versions details')).toHaveCount(2);
  await page.goto('/child-journey/CDIS-006?stage=5');
  await expect(page).toHaveURL(/\/cases\/CDIS-006\/stages\/5$/, { timeout: 60000 });
  await expect(page.locator('.case-stage-page')).toContainText(
    'Orientation documentée — historique synthétique',
  );
  await expect(page.locator('.case-stage-page')).toContainText(
    'Cette étape est future dans le PoC',
  );
  await expect(page.getByRole('button', { name: 'Valider l’étape', exact: true })).toHaveCount(0);
  const status = await page.evaluate(
    async () => (await (await fetch('/api/v1/cases/CDIS-006/journey')).json()).caseStatus,
  );
  expect(status).toBe('active');
  await reenterDemo(page, 'p5', '/cases/CDIS-024/stages/3');
  await expect(page.getByRole('heading', { name: 'Accès refusé', exact: true })).toBeVisible();
  await expect(page.locator('.case-stage-page')).toHaveCount(0);
});

test('le profil fonctionne au clavier et donne accès aux espaces secondaires', async ({ page }) => {
  await enterDemo(page);
  const trigger = page.getByRole('button', { name: 'Menu professionnel', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('navigation', { name: 'Menu professionnel' });
  await expect(menu).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('link', { name: 'Tableau de bord', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Bonjour, Khaled' })).toBeVisible();
  await expect(menu).toHaveCount(0);
  await trigger.click();
  await expect(menu.getByRole('link', { name: 'Tableau de bord', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await menu.getByRole('link', { name: 'Calendrier', exact: true }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByRole('heading', { name: 'Calendrier et rendez-vous', exact: true })).toBeVisible({ timeout: 30000 });
  await trigger.click();
  await menu.getByRole('link', { name: 'Tâches', exact: true }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByRole('heading', { name: 'Tâches', exact: true })).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(page).toHaveURL(/\/calendar$/);
});

test('administration par code et absence de lecture nominative', async ({ page }) => {
  const identityRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().match(/\/cases\/[^/]+\/identity(?:\?|$)/))
      identityRequests.push(request.url());
  });
  await enterDemo(page, 'demo-regional-admin');
  const group = page.getByRole('combobox', { name: 'Groupe autorisé' });
  await expect(group.locator('option[value="group-a"]')).toHaveCount(1);
  await expect(group.locator('option[value="group-d"]')).toHaveCount(0);
  await group.selectOption('group-a');
  const item = page.locator('.journey-child-card').first();
  await expect(item.locator('strong')).toHaveText(/^\d{8}$/);
  const code = await item.locator('strong').innerText();
  await page.getByRole('searchbox', { name: 'Rechercher par code enfant', exact: true }).fill(code);
  await expect(page.locator('.journey-child-card')).toHaveCount(1);
  await item.click();
  await expect(page).toHaveURL(new RegExp('/administration/cases/' + code + '$'));
  await expect(page.locator('.admin-journey-selection')).toContainText('Date d’ouverture');
  expect(identityRequests).toEqual([]);
});
