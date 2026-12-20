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
 await button.click();
 await expect(page).toHaveURL(/_ui_update=/);
});
