import { test, expect } from '@playwright/test';
import { enterDemo, reenterDemo } from './entry-helpers';
async function login(page: import('@playwright/test').Page, profile = 'p3') {
  await enterDemo(page, profile);
}

test('l’annuaire affiche les collègues sans donner accès à leurs comptes', async ({ page }) => {
  await login(page, 'p2');
  await page.goto('/professionals');
  await expect(page.getByRole('heading', { name: 'Équipe professionnelle' })).toBeVisible({ timeout: 30000 });
  const directory = page.getByRole('region', { name: 'Annuaire des collègues' });
  await expect(directory).toContainText('Amina Ayari');
  await expect(directory).toContainText('Travailleur social');
  await expect(directory).not.toContainText('amina@example.test');
  await expect(directory.getByRole('link')).toHaveCount(0);
  await expect(directory.getByRole('button')).toHaveCount(0);
  await expect(page.locator('.journey-shell-header select')).toHaveCount(0);
  await expect(page.locator('.professional-card')).toContainText('nadia@example.test');
  await reenterDemo(page, 'p3', '/professionals');
  await expect(directory).toContainText('Nadia Ben Amor');
  await expect(page.locator('.professional-card')).not.toContainText('nadia@example.test');
});

test('le thème clair et les préférences de langue restent cohérents', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Menu professionnel', exact: true }).click();
  await page.getByRole('button', { name: 'Espaces de travail', exact: true }).click();
  await expect(page.locator('a[href="/settings"]')).toHaveCount(0);
  await expect(page.locator('.app-footer button')).toHaveCount(0);
  await expect(page.locator('.app-footer')).toContainText('Données synthétiques uniquement');
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/child-journey$/, { timeout: 30000 });
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('button', { name: 'تبديل المظهر', exact: true })).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
});

test('Espaces de travail regroupe les raccourcis redondants', async ({ page }) => {
  await login(page);
  const openWorkspaces = async () => {
    await page.getByRole('button', { name: 'Menu professionnel', exact: true }).click();
    await page.getByRole('button', { name: 'Espaces de travail', exact: true }).click();
  };
  await openWorkspaces();
  const dialog = page.getByRole('dialog', { name: 'Espaces de travail' });
  for (const name of [
    'Présences et absences',
    'Parcours de prise en charge',
    'Entretiens individuels',
    'Observation et évaluation',
    'Projets individualisés',
    'Forum',
  ]) {
    await expect(dialog.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  const search = dialog.getByRole('textbox', { name: 'Rechercher un espace de travail' });
  await search.fill('présences');
  await expect(dialog.getByRole('button', { name: 'Activités, ateliers et présences' })).toHaveCount(1);
  await search.press('Enter');
  await expect(page).toHaveURL(/\/sessions$/);

  await openWorkspaces();
  await dialog.getByRole('button', { name: 'Formulaires et documents', exact: true }).click();
  await expect(page).toHaveURL(/\/documents$/);
  const group = page.getByRole('combobox', { name: 'Type de formulaire' });
  await group.selectOption('projects');
  await expect(page.locator('.document-grid')).toContainText('F13');
  await expect(page.locator('.document-grid')).not.toContainText('F02');
  await expect(page.getByRole('link', { name: 'Recommandation', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await page.getByRole('button', { name: 'القائمة المهنية', exact: true }).click();
  await page.getByRole('button', { name: 'مساحات العمل', exact: true }).click();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'الأنشطة والورشات والحضور', exact: true }),
  ).toHaveCount(1);
});

test('Assigned Children, dossier et confidentialité des profils', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page);
  await page.getByRole('link', { name: 'Enfants pris en charge', exact: true }).click();
  await expect(page.locator('.assigned-group-card')).toHaveCount(1);
  await page.locator('.assigned-group-card').click();
  await expect(page.locator('.assigned-roster tbody tr')).toHaveCount(6);
  await page
    .locator('.assigned-roster tr')
    .filter({ hasText: 'CDIS-024' })
    .getByRole('link', { name: 'Ouvrir le dossier' })
    .click();
  await expect(page.locator('.case-journey-roadmap')).toBeVisible();
  await expect(page.locator('.case-journey-roadmap .stage-roadmap a')).toHaveCount(5);
  const data = await page.evaluate(async () => await (await fetch('/api/v1/workspace')).json());
  expect(data.cases.length).toBeGreaterThanOrEqual(7);
  expect(data.submissions.some((s: { formId: string }) => s.formId === 'F12')).toBe(false);
  await reenterDemo(page, 'p6', '/recommendations?context=workshops&case=CDIS-024');
  await expect(page.getByText('Aucun contexte disponible pour cette affectation')).toBeVisible();
  await page.goto('/network');
  await expect(page.getByRole('heading', { name: 'Forum', exact: true })).toBeVisible();
  await expect(
    page.locator('.journey-shell-header').getByRole('link', { name: 'Forum', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Messagerie', exact: true }).click();
  await expect(page.getByText('Aucune conversation', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Forum visible, publications persistantes et interface bilingue', async ({ page }) => {
  await login(page);
  await page
    .locator('.journey-shell-header')
    .getByRole('link', { name: 'Forum', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Forum', exact: true })).toBeVisible();
  const body = `Ressource générale de démonstration Forum ${Date.now()}`;
  await page.getByRole('button', { name: 'Nouvelle publication', exact: true }).click();
  await page.getByRole('dialog').getByRole('textbox').fill(body);
  await page.getByRole('button', { name: 'Publier localement', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const post = page.locator('.post-card').filter({ hasText: body });
  await expect(post).toBeVisible();
  await post
    .getByRole('textbox', { name: 'Commentaire local', exact: true })
    .fill('Échange général de démonstration.');
  await post.getByRole('button', { name: 'Enregistrer le commentaire', exact: true }).click();
  await expect(post.locator('.post-comments')).toContainText('Échange général de démonstration.');
  await post.getByRole('button', { name: /réactions/ }).click();
  await expect(post.getByRole('button', { name: /réactions/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await post.getByRole('button', { name: 'Enregistrer la publication', exact: true }).click();
  await expect(
    post.getByRole('button', { name: 'Enregistrer la publication', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(post).toBeVisible();
  await page.screenshot({ path: '.tmp/forum-fr.png' });
  await page.getByRole('button', { name: 'Enregistrés', exact: true }).click();
  await expect(post).toBeVisible();
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'المنتدى', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(post).toContainText(body);
  await page.screenshot({ path: '.tmp/forum-ar.png' });
  await page.getByRole('button', { name: 'Français', exact: true }).click();
  await page.getByRole('button', { name: 'Messagerie', exact: true }).click();
  await expect(page.locator('.conversation')).toBeVisible();
  const message = `Message général de démonstration Forum ${Date.now()}`;
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill(message);
  await page.getByRole('button', { name: 'Enregistrer localement', exact: true }).click();
  await expect(page.locator('.message-list')).toContainText(message);
  await page.reload();
  await expect(page.locator('.message-list')).toContainText(message);
});
test('la messagerie présente les collègues et leurs réponses dans la conversation d’équipe', async ({
  page,
}) => {
  test.setTimeout(120000);
  await login(page);
  await page.getByRole('banner').getByRole('link', { name: 'Forum', exact: true }).click();
  await page.getByRole('button', { name: 'Messagerie', exact: true }).click();
  const participants = page.getByRole('list', { name: 'Participants' });
  await expect(participants).toContainText('Nadia Ben Amor · Psychologue');
  await expect(participants).toContainText('Amina Ayari · Travailleur social');

  const messages = page.locator('.message-list .message');
  await expect(messages.filter({ hasText: 'cartes d’émotions' })).toContainText('Nadia Ben Amor');
  await expect(messages.filter({ hasText: 'fiche d’information générale' })).toContainText(
    'Amina Ayari',
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  const arabicParticipants = page.getByRole('list', { name: 'المشاركون' });
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(arabicParticipants).toContainText('أخصائي نفسي');
  await expect(arabicParticipants).toContainText('أخصائي اجتماعي');
  await expect(messages.filter({ hasText: 'cartes d’émotions' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
test('les conversations privées du Forum s’ouvrent séparément et isolent les brouillons', async ({
  page,
}) => {
  test.setTimeout(120000);
  await login(page);
  await page.getByRole('banner').getByRole('link', { name: 'Forum', exact: true }).click();
  await page.getByRole('button', { name: 'Messagerie', exact: true }).click();
  const sidebar = page.locator('.messaging-workspace > aside');
  const thread = page.locator('.conversation');
  const input = thread.getByRole('textbox', { name: 'Message' });
  const examples = [
    ['Nadia Ben Amor', 'consigne courte'],
    ['Amina Ayari', 'disponible à 14 h'],
    ['Sana Hammami', 'réservée pour l’équipe'],
  ];
  for (const [partner, reply] of examples) {
    const button = sidebar.getByRole('button', { name: new RegExp(partner) });
    await expect(button).toContainText('Conversation privée');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(thread.getByRole('heading', { name: partner })).toBeVisible();
    await expect(thread.getByRole('listitem')).toHaveCount(2);
    await expect(thread.locator('.message').filter({ hasText: reply })).toContainText(partner);
    await expect(input).toHaveValue('');
    if (partner === 'Nadia Ben Amor') await input.fill('Brouillon local pour Nadia.');
  }
  await sidebar.getByRole('button', { name: /Nadia Ben Amor/ }).click();
  await expect(input).toHaveValue('Brouillon local pour Nadia.');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await sidebar.getByRole('button', { name: /أمينة العياري/ }).click();
  await expect(thread.getByRole('heading', { name: 'أمينة العياري' })).toBeVisible();
  await expect(thread.locator('header')).toContainText('محادثة خاصة');
  await expect(thread.getByRole('textbox', { name: 'الرسالة' })).toHaveValue('');
});
test('Recherche instantanée API, autorisations et bascule RTL/LTR', async ({ page }) => {
  await login(page);
  const navbar = page.getByRole('banner');
  const search = navbar.getByRole('search');
  const centerSearch = async () => {
    const navbarBox = (await navbar.boundingBox())!;
    const searchBox = (await search.boundingBox())!;
    expect(
      Math.abs(searchBox.x + searchBox.width / 2 - navbarBox.x - navbarBox.width / 2),
    ).toBeLessThan(2);
  };
  const input = navbar.getByRole('searchbox', { name: 'Recherche globale MASAR' });
  await centerSearch();
  await input.fill('CDIS-024');
  await expect(page.locator('.instant-search-popover .search-result').first()).toBeVisible();
  await expect(page.locator('.instant-search-popover mark').first()).toBeVisible();
  await input.fill('CDIS-035');
  await expect(page.locator('.instant-search-popover .search-result')).toHaveCount(0);
  await expect(page.getByText('0 résultats autorisés')).toBeVisible();
  await page.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await centerSearch();
  await navbar.getByRole('searchbox', { name: 'البحث الشامل في مسار' }).fill('التعاون');
  await expect(page.locator('.instant-search-popover .search-result').first()).toBeVisible();
  await page.getByRole('button', { name: 'Français', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  for (const width of [1024, 840]) {
    await page.setViewportSize({ width, height: 844 });
    await centerSearch();
    const searchBox = (await search.boundingBox())!;
    const actionsBox = (await navbar.locator('.journey-header-actions').boundingBox())!;
    expect(searchBox.x + searchBox.width).toBeLessThanOrEqual(actionsBox.x);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(input).toBeHidden();
  await navbar.getByRole('button', { name: 'Ouvrir la recherche', exact: true }).click();
  await expect(input).toBeFocused();
  await centerSearch();
  await navbar.getByRole('button', { name: 'Fermer la recherche', exact: true }).click();
  await expect(input).toBeHidden();
});
test('recherche par prénom et nom depuis la barre supérieure en français et en arabe', async ({
  page,
}) => {
  test.setTimeout(120000);
  const identityPath = '/api/v1/cases/CDIS-024/identity?view=display';
  const identityRead = page.waitForResponse((response) => response.url().endsWith(identityPath));
  await login(page);
  const identity = await (await identityRead).json();
  await page.goto('/dashboard');
  const header = page.getByRole('banner');
  const matches = header.locator('.instant-search-popover');
  const child = matches.locator('a[href="/cases/CDIS-024"]');
  const otherSearches: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === '/api/v1/search' || pathname === '/api/v1/browser/ask') {
      otherSearches.push(pathname);
    }
  });

  await header.getByRole('button', { name: 'Enfants', exact: true }).click();
  const input = header.getByRole('searchbox', { name: 'Rechercher un enfant' });
  await expect(input).toBeFocused();
  const [firstName, ...familyName] = identity.name.fr.split(' ');
  for (const q of [firstName, familyName.join(' '), identity.name.fr]) {
    const lookup = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/journeys/assigned/search') &&
        response.request().postDataJSON()?.q === q,
    );
    await input.fill(q);
    const response = await lookup;
    expect(response.ok()).toBe(true);
    expect(await response.text()).not.toContain(identity.name.fr);
    await expect(child).toContainText(identity.name.fr);
    await expect(child).toContainText(identity.child_code);
  }
  await input.press('ArrowDown');
  await expect(child).toBeFocused();
  await child.press('Enter');
  await expect(page).toHaveURL(/\/cases\/CDIS-024$/);
  await expect(input).toHaveValue('');

  await page.setViewportSize({ width: 390, height: 844 });
  await header.getByRole('button', { name: 'العربية', exact: true }).click();
  await header.getByRole('button', { name: 'فتح البحث', exact: true }).click();
  const arabicInput = header.getByRole('searchbox', { name: 'البحث عن طفل' });
  await arabicInput.fill(identity.name.ar);
  await expect(child).toContainText(identity.name.ar);
  await expect(child).toBeVisible();
  await arabicInput.press('Enter');
  await expect(page).toHaveURL(/\/cases\/CDIS-024$/);
  await expect(arabicInput).toHaveValue('');
  expect(otherSearches).toEqual([]);
});
test('Recommandation CPU locale et avis humain sans planification automatique', async ({
  page,
}) => {
  test.setTimeout(150000);
  await login(page);
  await page.goto('/recommendations?context=educational-resources&case=CDIS-024');
  const before = await page.evaluate(async () => {
    const data = await (await fetch('/api/v1/workspace')).json();
    return data.cases.find((c: { id: string }) => c.id === 'CDIS-024').roadmapVersion;
  });
  await page.getByRole('textbox', { name: 'Votre intention' }).fill('Préparer une activité adaptée aux objectifs confirmés.');
  await page.getByRole('button', { name: 'Créer le document de recommandation', exact: true }).click();
  await expect(page.locator('.recommendation-document')).toBeVisible({ timeout: 125000 });
  await page
    .locator('.recommendation-document-actions')
    .getByRole('button', { name: 'Accepter', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('textbox')
    .fill('Avis de démonstration motivé, sans planification.');
  await page.getByRole('button', { name: 'Enregistrer l’avis', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const after = await page.evaluate(async () => {
    const data = await (await fetch('/api/v1/workspace')).json();
    return data.cases.find((c: { id: string }) => c.id === 'CDIS-024').roadmapVersion;
  });
  expect(after).toBe(before);
  await reenterDemo(page, 'p6', '/recommendations');
  await expect(page.locator('.recommendation-document')).toHaveCount(0);
});
test('Browser : calcul relationnel autorisé et réponse locale sourcée', async ({ page }) => {
  test.setTimeout(150000);
  await login(page);
  await page.goto('/search');
  await page.getByLabel('Type de réponse').selectOption('group_count');
  await page.getByRole('combobox', { name: 'Groupe', exact: true }).selectOption('group-a');
  await page.getByRole('button', { name: 'Poser la question', exact: true }).click();
  await expect(page.locator('.ai-answer')).toContainText('6');
  await page.getByLabel('Type de réponse').selectOption('');
  await page
    .getByRole('searchbox', { name: 'Saisissez votre question' })
    .fill('Quelles ressources aident la communication et la coopération ?');
  await page.getByRole('button', { name: 'Poser la question', exact: true }).click();
  await expect(page.locator('.ai-answer .ai-source-list a').first()).toBeVisible({
    timeout: 125000,
  });
});
