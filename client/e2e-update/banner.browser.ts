import { test, expect } from '@playwright/test';
test('update action stays above navigation and reachable after scrolling',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{configurable:true,get:()=>true}));
 await page.route('**/version.json?*',r=>r.fulfill({json:{ui:'99.0.0',build:'test-update'}}));
 await page.goto('./');
 const host=page.locator('tarot-app');
 await expect(host).toHaveAttribute('ios-standalone','');
 const banner=page.locator('.ui-update-banner'),button=banner.getByRole('button',{name:'Update now'});
 await expect(button).toBeVisible();
 const check=async()=>{const box=await button.boundingBox();const viewport=page.viewportSize();expect(box).not.toBeNull();expect(box!.y).toBeGreaterThan(56);expect(box!.y+box!.height).toBeLessThanOrEqual(viewport!.height);expect(box!.height).toBeGreaterThanOrEqual(44);await button.click({trial:true});};
 await check();
 await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
 await check();
 await page.screenshot({path:'test-results/iphone-update-banner.png'});
 await button.tap();
 await expect(page).toHaveURL(/_ui_update=/);
});

test('real manifest matches bundled UI and dismisses update after touch reload',async({page})=>{
 await page.goto('./');
 const manifest=await (await page.request.get('version.json')).json();
 let outdated=true;
 await page.route('**/version.json?*',async route=>route.fulfill({json:outdated?{...manifest,ui:'99.0.0'}:manifest}));
 await page.reload();
 const banner=page.locator('.ui-update-banner');
 await expect(banner).toContainText(manifest.ui+' → 99.0.0');
 outdated=false;
 await banner.getByRole('button',{name:'Update now'}).tap();
 await expect(page).toHaveURL(/_ui_update=/);
 await expect(banner).toHaveCount(0);
});
