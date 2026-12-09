import { test, expect } from '@playwright/test';
import { enterDemo, leaveDemo, reenterDemo } from './entry-helpers';

const caseId = 'CDIS-024';
const casePath = '/cases/' + caseId;
const card = '.journey-child-card[href="' + casePath + '"]';

test('affiche les résultats du moteur dans la carte des objectifs du dossier', async ({ page }) => {
  test.setTimeout(150000);
  await enterDemo(page);
  const path = '/cases/CDIS-014';
  const title = { ar: 'نشاط التواصل', fr: 'Activité de communication' };
  await page.route('**/api/v1/recommendations/generate', async (route) => {
    const { language } = route.request().postDataJSON();
    await route.fulfill({ json: language === 'ar' ? {
      status: 'model_unavailable',
      recommendations: [],
      limitations: ['LOCAL_MODELS_UNAVAILABLE_NO_CLOUD_FALLBACK'],
    } : {
      status: 'completed',
      mode: 'demo',
      limitations: ['DETERMINISTIC_DEMO_NO_MODEL_INFERENCE'],
      recommendations: [{
        id: 'test-proposal',
        title,
        summary: title,
        reasons: [],
        score: 85,
        status: 'suggested',
        sources: [{ id: 'test-source', path: '/library?activity=test-source', label: title }],
      }],
    } });
  });
  await page.locator(`.journey-child-card[href="${path}"]`).click({ timeout: 45000 });
  const goals = page.locator('.goal-panel');
  const generate = goals.getByRole('button', { name: 'Créer le document de recommandation', exact: true });
  await expect(generate).toBeVisible({ timeout: 45000 });
  await expect(goals.locator('.recommendation-document')).toHaveCount(0);
  await goals.getByRole('textbox', { name: 'Quelle est votre intention ?' }).fill('Préparer une activité adaptée aux objectifs confirmés.');

  const generated = page.waitForResponse(
    (response) => response.url().endsWith('/api/v1/recommendations/generate') && response.request().method() === 'POST',
    { timeout: 30000 },
  );
  await generate.click();
  const response = await generated;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject({
    caseId: 'CDIS-014', contextId: 'educational-project', stageId: 3, language: 'fr',
  });
  expect((await response.json()).status).toBe('completed');
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  const results = page.getByRole('dialog', { name: 'Document de recommandation' });
  const proposal = results.locator('.recommendation-document');
  await expect(proposal.getByRole('heading', { name: title.fr, exact: true })).toBeVisible();
  await expect(proposal.getByRole('link', { name: title.fr })).toHaveAttribute('href', '/library?activity=test-source');

  await results.getByRole('button', { name: 'Accepter', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Votre avis professionnel sur le document' });
  await expect(review.getByRole('textbox')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await goals.evaluate((panel) => panel.scrollWidth <= panel.clientWidth + 1)).toBe(true);
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  const generateArabic = goals.getByRole('button', { name: 'إنشاء وثيقة التوصية', exact: true });
  await expect(goals.locator('.recommendation-document')).toHaveCount(0);
  await generateArabic.click();
  await expect(goals.getByRole('status')).toContainText('النماذج المحلية غير متاحة حالياً');
  await page.getByRole('button', { name: 'Français', exact: true }).click();
  await leaveDemo(page);
});

test('affiche les cinq étapes vertes du parcours fictif clôturé', async ({ page }) => {
  await enterDemo(page);
  await page.getByRole('searchbox', { name: 'Rechercher un enfant', exact: true }).fill('Nour Démo');
  const child = page.locator('.journey-child-card').filter({ hasText: 'Nour Démo' });
  await expect(child).toHaveCount(1);
  await child.click();
  const checkpoints = page.locator('.case-journey-roadmap .stage-roadmap [data-stage]');
  await expect(checkpoints).toHaveCount(5);
  await expect(page.locator('.case-journey-roadmap [data-status="completed"]')).toHaveCount(5);
  await expect(checkpoints.locator('[aria-current="step"]')).toHaveCount(0);
  const finalCheckpoint = checkpoints.nth(4);
  await finalCheckpoint.locator('a').focus();
  await finalCheckpoint.locator('a').click();
  await expect(page.locator('.case-stage-page')).toContainText('L’historique autorisé est consultable en lecture seule.');
  await expect(page.locator('.case-stage-page')).toContainText('Décision distincte de clôture');
});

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
  await page.locator('.stage-roadmap [data-stage="3"] a').click();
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
  const substeps = main.locator('.stage-substeps');
  const tiles = substeps.locator('.stage-substep-card');
  const columns = () => substeps.evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
  await expect(tiles).toHaveCount(10);
  expect(await columns()).toBeGreaterThan(1);
  await expect(tiles.filter({ hasText: 'Projet éducatif individualisé' }).locator('time')).toBeVisible();
  await expect(substeps.getByRole('link', { name: /Ouvrir Plan de réhabilitation collaboratif/ })).toHaveAttribute('href', `${casePath}?tab=project`);
  await substeps.screenshot({ path: '.tmp/stage-substeps-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await columns()).toBe(1);
  await expect(substeps.getByRole('heading', { name: 'إعداد خطة التأهيل المشتركة', exact: true })).toBeVisible();
  expect(await substeps.evaluate((grid) => grid.scrollWidth <= grid.clientWidth + 1)).toBe(true);
  await substeps.screenshot({ path: '.tmp/stage-substeps-mobile-ar.png' });
  await page.getByRole('button', { name: 'Français', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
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

test('regroupe les actions de suivi et affiche les présences en français et en arabe', async ({ page }) => {
  test.setTimeout(180000);
  await enterDemo(page);
  await page.goto('/cases/CDIS-011');
  const context = page.locator('.case-profile-context');
  const attendance = context.locator('.case-attendance');
  await expect(attendance.getByRole('heading', { name: 'Présences et absences' })).toBeVisible();
  await expect(attendance.getByText('Aucune séance pour cette période.')).toBeVisible();
  await expect(attendance.getByRole('link', { name: 'Groupes', exact: true })).toHaveAttribute('href', '/cases/CDIS-011?tab=groups');
  await expect(context.getByRole('link', { name: 'Voir le registre de présence' })).toHaveCount(1);
  await attendance.screenshot({ path: '.tmp/attendance-empty-desktop.png' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(attendance.getByText('لا حصص مسجلة في هذه الفترة.')).toBeVisible();
  expect(await attendance.evaluate((card) => card.scrollWidth <= card.clientWidth + 1)).toBe(true);
  await attendance.screenshot({ path: '.tmp/attendance-empty-mobile-ar.png' });
  await attendance.getByRole('link', { name: 'عرض سجل الحضور', exact: true }).click();
  await expect(page).toHaveURL(/\/cases\/CDIS-011\?tab=activities$/);
  await expect(page.getByLabel('من تاريخ', { exact: true })).toBeVisible();

  await page.goto(casePath);
  await expect(attendance.locator('.case-attendance-rows a').first()).toBeVisible();
});

test('cartes du parcours, sélection filtrée, focus et défilement RTL', async ({ page }) => {
  await enterDemo(page);
  const road = page.locator('.stage-roadmap');
  const cards = road.getByRole('link');
  const first = cards.first();
  await expect(cards).toHaveCount(5);
  await expect(road.locator('.stage-roadmap-marker')).toHaveText(['1', '2', '3', '4', '5']);
  await expect(road.locator('.stage-roadmap-card strong')).toHaveText([
    'Enregistrement', 'Diagnostic et inscription', 'Réhabilitation', 'Évaluation', 'Intégration',
  ]);
  const geometry = () => cards.evaluateAll((links) =>
    links.map((link) => {
      const { x, y } = link.getBoundingClientRect();
      return [x, y];
    }),
  );
  const before = await geometry();
  expect(before.map(([, y]) => y)).toEqual(Array(5).fill(before[0][1]));
  const colors = await road.locator('.stage-roadmap-marker').evaluateAll((markers) =>
    markers.map((marker) => getComputedStyle(marker).backgroundColor),
  );
  expect(new Set(colors).size).toBe(5);
  const card = first.locator('.stage-roadmap-card');
  const marker = first.locator('.stage-roadmap-marker');
  await first.hover();
  await expect.poll(() => card.evaluate((node) => getComputedStyle(node).transform)).toContain('1.04');
  await expect.poll(() => marker.evaluate((node) => getComputedStyle(node).transform)).toContain('1.1');
  expect(await geometry()).toEqual(before);
  const hovered = (await card.boundingBox())!;
  const adjacent = (await cards.nth(1).locator('.stage-roadmap-card').boundingBox())!;
  expect(hovered.x + hovered.width).toBeLessThan(adjacent.x);
  await page.getByLabel('Groupe autorisé').focus();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS('outline-style', 'solid');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(card).toHaveCSS('transform', 'none');

  const search = page.getByRole('searchbox', { name: 'Rechercher un enfant', exact: true });
  await search.fill('CDIS-024');
  await expect(road.locator('[data-stage="3"] .stage-roadmap-detail')).toHaveText('1 enfant');
  await expect(road.locator('[data-stage="1"] .stage-roadmap-detail')).toHaveText('0 enfants');
  await cards.nth(2).click();
  await expect(page).toHaveURL(/\/child-journey\/stages\/3$/);
  await expect(search).toHaveValue('CDIS-024');
  await expect(page.locator('.journey-roster .journey-child-card')).toHaveCount(1);
  await expect(cards.nth(2)).toHaveAttribute('aria-current', 'page');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(road.getByText('التشخيص والترسيم بالمركز', { exact: true })).toBeVisible();
  const [mobileSearch, mobileGroup] = await page.locator('.journey-work-search > *').evaluateAll(
    (controls) => controls.map((control) => control.getBoundingClientRect().y),
  );
  expect(mobileGroup).toBeGreaterThan(mobileSearch);
  expect(await road.locator('.stage-roadmap-scroll').evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await cards.last().click();
  await expect(page).toHaveURL(/\/child-journey\/stages\/5$/);
});

test('la carte interactive est absente de la vue collective et du dossier', async ({ page }) => {
  await enterDemo(page);
  await expect(page.getByText('Afficher la carte interactive', { exact: true })).toHaveCount(0);
  await expect(page.locator('.stage-roadmap a')).toHaveCount(5);
  await page.locator('.journey-child-card[href="/cases/CDIS-024"]').click();
  await expect(page.getByText('Afficher la carte interactive', { exact: true })).toHaveCount(0);
  await expect(page.locator('.case-journey-roadmap .stage-roadmap a')).toHaveCount(5);
});

test('inscription depuis le premier repère et validation verte persistante', async ({ page }) => {
  test.setTimeout(150000);
  await enterDemo(page, 'p1');
  await expect(page.getByRole('button', { name: 'Ajouter un enfant', exact: true })).toHaveCount(0);
  await page.locator('.stage-roadmap [data-stage="1"] a').click();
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
  await page.locator('.stage-roadmap [data-stage="1"] a').click();
  await page.getByRole('button', { name: 'Valider l’étape', exact: true }).click();
  const decision = page.getByRole('dialog');
  await decision.getByLabel('Motif de la décision').fill('Dossier synthétique relu et vérifié');
  await decision.getByRole('button', { name: 'Valider l’étape', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Rouvrir l’étape', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(page).toHaveURL(destination);
  await expect(page.locator('.stage-roadmap [data-stage="1"]')).toHaveAttribute('data-status', 'completed', { timeout: 30000 });
  expect(
    await page
      .locator('.stage-roadmap [data-stage="1"]')
      .evaluate((node) => getComputedStyle(node).getPropertyValue('--stage-color').trim()),
  ).toBe('#127443');
  await page.reload();
  await expect(page.locator('.stage-roadmap [data-stage="1"]')).toHaveAttribute('data-status', 'completed', { timeout: 30000 });
  await page.locator('.stage-roadmap [data-stage="1"] a').click();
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
  await expect(page.locator('.case-journey-roadmap .stage-roadmap a')).toHaveCount(5);
  await expect(page.getByText('Afficher la carte interactive', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Historique', exact: false }).click();
  await expect(page.locator('.journey-cycles article')).toHaveCount(2);
  await expect.poll(() => page.locator('.journey-plan-versions details').count()).toBeGreaterThanOrEqual(2);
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
  await expect(page.getByText('Afficher la carte interactive', { exact: true })).toHaveCount(0);
  await expect(page.locator('.stage-roadmap a')).toHaveCount(5);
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

test('le régional inscrit un enfant et le national ne voit pas l’action', async ({ page }) => {
  test.setTimeout(240000);
  await enterDemo(page, 'demo-regional-admin');
  await page.locator('.stage-roadmap [data-stage="1"] a').click();
  const addChild = page.getByRole('button', { name: 'Ajouter un enfant', exact: true });
  await addChild.click();
  const wizard = page.getByRole('dialog');
  const fictitiousName = 'Inscription régionale fictive';
  await wizard.getByLabel(/Nom en arabe/).fill('تسجيل جهوي اصطناعي');
  await wizard.getByLabel('Nom en français').fill(fictitiousName);
  await wizard.getByLabel('Date de naissance').fill('2014-03-15');
  await wizard.getByLabel('Sexe', { exact: true }).selectOption('female');
  await wizard.getByRole('button', { name: 'Suivant', exact: true }).click();
  await wizard.getByRole('button', { name: 'Suivant', exact: true }).click();
  await wizard.getByRole('button', { name: 'Créer le dossier', exact: true }).click();
  await expect(page).toHaveURL(/\/administration\/cases\/1102\d{4}$/, { timeout: 60000 });
  await expect(page.locator('.admin-journey-selection')).toContainText('Date d’ouverture');
  await expect(page.getByText(fictitiousName, { exact: true })).toHaveCount(0);

  await reenterDemo(page, 'demo-national-admin');
  await page.locator('.stage-roadmap [data-stage="1"] a').click();
  await expect(page).toHaveURL(/\/child-journey\/stages\/1$/);
  await expect(addChild).toHaveCount(0);
});
