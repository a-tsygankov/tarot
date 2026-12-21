import { describe, it, expect } from 'vitest';
import { SettingsPanel } from './settings-panel.js';

describe('standard motion settings', () => {
    it('defaults to modern classic flip, cascade and slow outside debug', async () => {
        const panel = new SettingsPanel();
        document.body.append(panel);
        try {
            await panel.updateComplete;
            const buttons = Array.from(panel.renderRoot.querySelectorAll<HTMLButtonElement>('[data-testid="experimental-ui-settings"] button'));
            expect(buttons).toHaveLength(13);
            expect(buttons.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent?.trim())).toEqual(['Modern','Classic flip','Cascade deal','slow · 1.9s']);
            let style = '', pace = '', arrival = '';
            panel.addEventListener('reveal-style-changed', e => style = (e as CustomEvent<string>).detail);
            panel.addEventListener('reveal-pace-changed', e => pace = (e as CustomEvent<string>).detail);
            panel.addEventListener('arrival-style-changed', e => arrival = (e as CustomEvent<string>).detail);
            buttons.find(b => b.textContent?.includes('Lift and flip'))?.click();
            expect(style).toBe('lift');
            buttons.find(b => b.textContent?.includes('Mystical light'))?.click();
            buttons.find(b => b.textContent?.includes('ceremonial'))?.click();
            buttons.find(b => b.textContent?.includes('Fan out'))?.click();
            expect([style,pace,arrival]).toEqual(['mystical','ceremonial','fan']);
            panel.debugMode = true;
            await panel.updateComplete;
            panel.debugMode = false;
            await panel.updateComplete;
            expect(panel.experimentalUi).toBe(true);
            expect(panel.renderRoot.querySelectorAll('[data-testid="experimental-ui-settings"] button')).toHaveLength(13);
        } finally { panel.remove(); }
    });
    it('keeps an original layout fallback', async () => {
        const panel = new SettingsPanel();
        document.body.append(panel);
        try {
            await panel.updateComplete;
            let selection: boolean | undefined;
            panel.addEventListener('experimental-ui-changed', e => selection = (e as CustomEvent<boolean>).detail);
            panel.renderRoot.querySelector<HTMLButtonElement>('[data-testid="experimental-ui-settings"] button')?.click();
            expect(selection).toBe(false);
            panel.experimentalUi = false;
            await panel.updateComplete;
            expect(panel.renderRoot.querySelectorAll('[data-testid="experimental-ui-settings"] button')).toHaveLength(2);
        } finally { panel.remove(); }
    });
});
