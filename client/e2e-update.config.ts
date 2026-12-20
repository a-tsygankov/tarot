import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
 testDir:'./e2e-update',testMatch:'**/banner.browser.ts',
 use:{...devices['iPhone 13'],baseURL:'http://127.0.0.1:4173/tarot/',trace:'retain-on-failure'},
 webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',url:'http://127.0.0.1:4173/tarot/',reuseExistingServer:false},
});
