import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from './fixtures';

test('opens sidepanel and renders Glint heading', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await expect(page.getByRole('heading', { name: 'Glint' })).toBeVisible();
});

test('generates expected MV3 manifest', () => {
  const manifestPath = path.resolve('.output/chrome-mv3/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

  expect(manifest.manifest_version).toBe(3);
  expect(manifest.permissions).toEqual(
    expect.arrayContaining(['sidePanel', 'contextMenus', 'unlimitedStorage']),
  );
  expect(manifest.commands?.['save-selection']?.suggested_key?.default).toBe('Ctrl+Shift+Y');
  expect(manifest.side_panel?.default_path).toBeTruthy();
  expect(manifest.content_scripts?.[0]?.matches).toEqual(expect.arrayContaining(['https://*/*']));

  for (const size of ['16', '32', '48', '128']) {
    const iconRelPath = manifest.icons?.[size];
    expect(iconRelPath).toBeTruthy();
    expect(fs.existsSync(path.resolve('.output/chrome-mv3', iconRelPath))).toBe(true);
  }
});
