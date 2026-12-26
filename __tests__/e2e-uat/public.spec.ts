/** What a family sees: the clinic page, its team popup and the short link. */
import { expect, test } from '@playwright/test';
import { BASE_URL, CLINIC_HANDLE, SHORT_URL } from './env';

test.describe('clinic page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${BASE_URL}/@${CLINIC_HANDLE}`);
  });

  test('shows the clinic and sends contact to the clinic WhatsApp', async ({
    page,
  }) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).not.toHaveTitle(/não encontrado/i);
    const whatsapp = page
      .getByRole('link', { name: /WhatsApp/ })
      .filter({ visible: true })
      .first();
    await expect(whatsapp).toHaveAttribute('href', /wa\.me\/55\d+\?text=/);
    const href = (await whatsapp.getAttribute('href'))!;
    expect(new URL(href).searchParams.get('text')).toContain(
      'página da clínica'
    );
  });

  test('keeps the WhatsApp bar tappable with the cookie banner open', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'the sticky bar only exists on phones');
    await expect(page.getByRole('button', { name: 'Aceitar' })).toBeVisible();
    // trial: Playwright checks nothing is on top, without opening WhatsApp.
    await page
      .getByRole('link', { name: 'Falar no WhatsApp' })
      .last()
      .click({ trial: true, timeout: 5000 });
  });

  test('does not scroll sideways', async ({ page }) => {
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('opens a team member on the same page, booking through the clinic', async ({
    page,
  }) => {
    const url = page.url();
    await page
      .getByRole('button', { name: /^Conhecer / })
      .first()
      .click();
    // By its booking link: the cookie banner is a "dialog" too.
    const dialog = page
      .getByRole('dialog')
      .filter({ has: page.getByRole('link', { name: /pela clínica/ }) });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('link', { name: /pela clínica/ })
    ).toHaveAttribute('href', /wa\.me\//);
    expect(page.url()).toBe(url);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
});

test.describe('short link', () => {
  test('redirects to the page on the main site, keeping the query', async ({
    request,
  }) => {
    const res = await request.get(
      `${SHORT_URL}/@${CLINIC_HANDLE}?utm_source=e2e`,
      { maxRedirects: 0 }
    );
    expect(res.status()).toBe(302);
    expect(res.headers().location).toBe(
      `${BASE_URL}/@${CLINIC_HANDLE}?utm_source=e2e`
    );
  });

  test('answers 404 for a handle that does not exist', async ({ request }) => {
    const res = await request.get(`${SHORT_URL}/@nao.existe.e2e`, {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(404);
  });
});
