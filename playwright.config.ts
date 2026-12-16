import { defineConfig } from '@playwright/test';

// Pruebas de interfaz de QA (dueño: critico-qa). Se corren con `npx playwright test`.
const chrome = { launchOptions: { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] } };
export default defineConfig({
  testDir: 'test/e2e',
  testMatch: '**/*.spec.ts',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:5190', ...chrome, trace: 'off' },
  webServer: { command: 'npx vite --port 5190 --host 127.0.0.1', url: 'http://127.0.0.1:5190/bugs-dungeon/', reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: 'pc', use: { viewport: { width: 1280, height: 800 }, ...chrome } },
    { name: 'celular', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, ...chrome } },
  ],
});
