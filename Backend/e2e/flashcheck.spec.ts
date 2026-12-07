import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

function readDemoPassword(): string {
  if (process.env.DEMO_SEED_PASSWORD) {
    return process.env.DEMO_SEED_PASSWORD;
  }
  const secretPath = path.resolve(
    process.cwd(),
    'server/storage/data/.demo-seed-secret.json',
  );
  if (fs.existsSync(secretPath)) {
    const parsed = JSON.parse(fs.readFileSync(secretPath, 'utf8')) as { password: string };
    return parsed.password;
  }
  throw new Error(
    'Demo seed credentials not found. Run `npm run db:seed` before running Playwright E2E tests.',
  );
}

test.describe('FlashCheck V2 End-to-End Institutional Workflows', () => {
  test('Login error handling, Teacher live QR session, Student scan, and Management audit flow', async ({
    browser,
    page,
  }) => {
    const demoPassword = readDemoPassword();

    // 1. Login workflow & invalid login rejection
    await page.goto('/login');
    await expect(page.getByText('Workspace Sign In')).toBeVisible();

    await page.getByLabel('ERP ID or Institutional Email').fill('2023CS101');
    await page.getByLabel('Password').fill('WrongPassword999');
    await page.getByRole('button', { name: /sign in to workspace/i }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    // 2. Teacher starts live session & exposes signed QR token
    await page.getByRole('tab', { name: 'Teacher' }).click();
    await page.getByLabel('ERP ID or Institutional Email').fill('FAC-2026-0108');
    await page.getByLabel('Password').fill(demoPassword);
    await page.getByRole('button', { name: /sign in to workspace/i }).click();

    await expect(page).toHaveURL(/\/teacher/);
    await page.getByRole('button', { name: /start live qr session/i }).click();
    await expect(page).toHaveURL(/\/teacher\/sessions\//);

    await page.getByRole('button', { name: /show signed token/i }).click();
    const liveToken = (await page.getByTestId('qr-token-text').innerText()).trim();
    expect(liveToken.length).toBeGreaterThan(20);

    // 3. Student signs in on an isolated context, scans token, and confirms attendance
    const studentCtx = await browser.newContext();
    const studentPage = await studentCtx.newPage();
    await studentPage.goto('/login');
    await studentPage.getByLabel('ERP ID or Institutional Email').fill('2023CS101');
    await studentPage.getByLabel('Password').fill(demoPassword);
    await studentPage.getByRole('button', { name: /sign in to workspace/i }).click();

    await expect(studentPage).toHaveURL(/\/student/);
    await studentPage.getByRole('button', { name: /scan attendance/i }).click();
    await expect(studentPage).toHaveURL(/\/student\/scan/);

    await studentPage.getByRole('button', { name: /verify with signed qr token/i }).click();
    await studentPage.getByPlaceholder(/paste scanned qr token payload/i).fill(liveToken);
    await studentPage.getByRole('button', { name: /^verify$/i }).click();
    await expect(studentPage.getByText('Attendance Verified')).toBeVisible();
    await studentCtx.close();

    // 4. Teacher confirms live telemetry updated, then closes & finalizes session
    await expect(page.getByText(/LIVE • 1\//i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /end session & finalize/i }).click();
    await page.getByRole('button', { name: /confirm & finalize attendance/i }).click();
    await expect(page.getByText('Session Finalized & Locked')).toBeVisible();
    await page.getByRole('button', { name: /sign out/i }).click();

    // 5. Management signs in, verifies analytics, corrects a record, and checks Audit Logs
    await page.getByRole('tab', { name: 'Admin' }).click();
    await page.getByLabel('ERP ID or Institutional Email').fill('ADM-2026-0001');
    await page.getByLabel('Password').fill(demoPassword);
    await page.getByRole('button', { name: /sign in to workspace/i }).click();

    await expect(page).toHaveURL(/\/management/);
    await expect(page.getByText('Institutional Command Centre')).toBeVisible();
    await expect(page.getByText('Attendance Trend')).toBeVisible();

    await page.getByRole('link', { name: 'Attendance Records' }).click();
    await expect(page).toHaveURL(/\/management\/records/);
    await page.getByRole('button', { name: /^correct$/i }).first().click();
    await page
      .getByPlaceholder(/provide official reason/i)
      .fill('E2E verified institutional duty exemption');
    await page.getByRole('button', { name: /save audited correction/i }).click();

    await page.getByRole('link', { name: 'Audit Logs' }).click();
    await expect(page).getByText('ATTENDANCE_CORRECTION').first().toBeVisible();
  });
});
