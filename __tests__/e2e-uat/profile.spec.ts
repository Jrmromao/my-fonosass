/**
 * A subscriber signs in, saves her profile (the toast must appear), publishes
 * it, sees it live and takes it down again. Leaves the profile unpublished.
 */
import { clerk } from '@clerk/testing/playwright';
import { expect, test } from '@playwright/test';
import { BASE_URL, IS_LOCAL, TEST_EMAIL, TEST_HANDLE } from './env';

// Writes data: only against the local app and its throwaway database.
test.skip(!IS_LOCAL, 'só no ambiente local (CI)');

test('sign in, save, publish and unpublish the public profile', async ({
  page,
}) => {
  await page.goto(`${BASE_URL}/`);
  await clerk.signIn({ page, emailAddress: TEST_EMAIL });
  await page.goto(`${BASE_URL}/painel/perfil-publico`);

  // Each row opens only its own fields.
  await page.getByRole('button', { name: /^Sobre você/ }).click();
  await page
    .locator('#bio')
    .fill(`Perfil de teste. ${new Date().toISOString()}`);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Perfil salvo.')).toBeVisible();
  // While the dialog is closing, the page behind it is hidden from queries.
  await expect(page.getByRole('dialog', { name: 'Sobre você' })).toBeHidden();

  // A retry may find it already published.
  const publish = page.getByRole('button', { name: 'Publicar perfil' });
  // isVisible() does not wait: let the header settle first.
  await expect(
    publish.or(page.getByRole('button', { name: 'Despublicar' }))
  ).toBeVisible();
  if (await publish.isVisible()) {
    await publish.click();
    await page.getByRole('checkbox', { name: /Concordo que nome/ }).check();
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(page.getByText('Perfil publicado.')).toBeVisible();
  }

  // The panel frames the real page (same site only).
  await expect(
    page
      .frameLocator('iframe[title^="Prévia do perfil"]')
      .getByRole('heading', { level: 1, name: /Teste Automatizado/ })
  ).toBeVisible();

  const live = await page.context().newPage();
  await live.goto(`${BASE_URL}/@${TEST_HANDLE}`);
  await expect(
    live.getByRole('heading', { level: 1, name: /Teste Automatizado/ })
  ).toBeVisible();
  await live.close();

  await page.getByRole('button', { name: 'Despublicar' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Despublicar' }).click();
  await expect(page.getByText('Perfil despublicado.')).toBeVisible();
});
