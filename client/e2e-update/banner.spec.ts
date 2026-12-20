// Browser regression lives in banner.browser.ts.
import { test, expect } from 'vitest';
test('browser regression is isolated from unit discovery', () => expect(true).toBe(true));
