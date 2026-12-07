const { test, expect } = require('./fixtures');
const { login } = require('./helpers');

const slug = process.env.ADMIN_ENTRY_SLUG;
const origin = new URL(process.env.E2E_BASE_URL || 'http://127.0.0.1:8081').origin;

test('владелец приглашает администратора, отзывает приглашения и активные сеансы', async ({ page, context, browser }) => {
  if (!slug) throw new Error('ADMIN_ENTRY_SLUG is required');
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const invitedEmail = `admin-${suffix}@example.test`;
  const canceledEmail = `cancel-${suffix}@example.test`;
  const invitedPassword = 'Synthetic-invite-password-2026!';

  await login(page);
  const ownerSession = await context.request.get(`${origin}/api/admin/session`);
  expect((await ownerSession.json()).role).toBe('owner');
  expect((await context.request.get(`${origin}/api/admin/accounts`)).status()).toBe(200);

  await page.getByRole('menuitem', { name: 'Доступы' }).click();
  await expect(page.getByRole('heading', { name: 'Доступ администраторов' })).toBeVisible();
  await page.getByLabel('Email нового администратора').fill(invitedEmail);
  const inviteCreated = page.waitForResponse(response => response.url().endsWith('/api/admin/invites') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Создать приглашение' }).click();
  expect((await inviteCreated).status()).toBe(201);
  const inviteUrl = await page.getByRole('textbox', { name: 'Ссылка приглашения' }).inputValue();
  expect(inviteUrl).toContain(`#`);
  const inviteToken = new URL(inviteUrl).hash.slice(1);
  expect(inviteToken).toMatch(/^[A-Za-z0-9_-]{43}$/);

  await page.getByLabel('Email нового администратора').fill(canceledEmail);
  const canceledResponse = page.waitForResponse(response => response.url().endsWith('/api/admin/invites') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Создать приглашение' }).click();
  expect((await canceledResponse).status()).toBe(201);
  const inviteRows = await context.request.get(`${origin}/api/admin/invites`);
  const canceledInvite = (await inviteRows.json()).items.find(item => item.email === canceledEmail);
  expect(canceledInvite).toBeTruthy();
  expect((await context.request.delete(`${origin}/api/admin/invites/${canceledInvite.id}`, { headers: { Origin: origin } })).status()).toBe(204);
  expect((await context.request.post(`${origin}/api/admin/accept-invite`, { headers: { Origin: origin }, data: { token: (await page.getByRole('textbox', { name: 'Ссылка приглашения' }).inputValue()).split('#')[1], password: invitedPassword } })).status()).toBe(400);

  const inviteContext = await browser.newContext({ baseURL: origin });
  try {
    const invitePage = await inviteContext.newPage();
    await invitePage.goto(inviteUrl);
    await expect(invitePage.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(invitePage.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
    await expect.poll(() => invitePage.evaluate(() => window.location.hash)).toBe('');
    await invitePage.getByLabel('Создайте пароль (минимум 15 символов)').fill(invitedPassword);
    const accepted = invitePage.waitForResponse(response => response.url().endsWith('/api/admin/accept-invite') && response.request().method() === 'POST');
    await invitePage.getByRole('button', { name: 'Создать доступ' }).click();
    expect((await accepted).status()).toBe(201);
    await invitePage.goto(`/${slug}`);
    await invitePage.getByLabel('Email').fill(invitedEmail);
    await invitePage.getByLabel('Пароль').fill(invitedPassword);
    await invitePage.getByRole('button', { name: 'Войти' }).click();
    await expect(invitePage.getByRole('menuitem', { name: 'Категории' })).toBeVisible();
    await expect(invitePage.getByRole('menuitem', { name: 'Доступы' })).toHaveCount(0);
    expect((await inviteContext.request.get(`${origin}/api/admin/accounts`)).status()).toBe(403);
    expect((await inviteContext.request.post(`${origin}/api/admin/invites`, { headers: { Origin: origin }, data: { email: `unauthorized-${suffix}@example.test` } })).status()).toBe(403);

    const accounts = await context.request.get(`${origin}/api/admin/accounts`);
    const createdAccount = (await accounts.json()).items.find(item => item.email === invitedEmail);
    expect(createdAccount?.role).toBe('admin');
    expect((await context.request.delete(`${origin}/api/admin/accounts/${createdAccount.id}`, { headers: { Origin: origin } })).status()).toBe(204);
    expect((await inviteContext.request.get(`${origin}/api/admin/session`)).status()).toBe(401);
  } finally {
    await inviteContext.close();
  }
});
