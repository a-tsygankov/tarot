import { describe, it, expect } from 'vitest';
import { SettingsPanel } from './settings-panel.js';

describe('experimental UI selector', () => {
    it('is hidden by default and emits only in debug mode', async () => {
        const panel = new SettingsPanel();
        let selected: boolean | undefined;
        panel.addEventListener('experimental-ui-changed', event => {
            selected = (event as CustomEvent<boolean>).detail;
        });
        document.body.append(panel);
        try {
            await panel.updateComplete;
            expect(panel.renderRoot.querySelector('[data-testid="experimental-ui-settings"]')).toBeNull();
            panel.debugMode = true;
            await panel.updateComplete;
            const buttons = panel.renderRoot.querySelectorAll<HTMLButtonElement>('[data-testid="experimental-ui-settings"] button');
            expect(buttons.length).toBe(2);
            expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
            buttons[1].click();
            expect(selected).toBe(true);
            panel.experimentalUi = true;
            await panel.updateComplete;
            expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
            panel.debugMode = false;
            await panel.updateComplete;
            expect(panel.renderRoot.querySelector('[data-testid="experimental-ui-settings"]')).toBeNull();
            selected = undefined;
            buttons[0].click();
            expect(selected).toBeUndefined();
        } finally {
            panel.remove();
        }
    });
});

describe('experimental motion settings', () => {
    it('shows styles and pace only with experimental UI active', async () => {
        const panel = new SettingsPanel();
        panel.debugMode = true;
        document.body.append(panel);
        try {
            await panel.updateComplete;
            const selector = '[data-testid="experimental-ui-settings"] button';
            expect(panel.renderRoot.querySelectorAll(selector)).toHaveLength(2);
            panel.experimentalUi = true;
            await panel.updateComplete;
            const buttons = Array.from(panel.renderRoot.querySelectorAll<HTMLButtonElement>(selector));
            expect(buttons).toHaveLength(12);
            let style = '', pace = '', arrival = '';
            panel.addEventListener('arrival-style-changed', e => arrival = (e as CustomEvent<string>).detail);
            panel.addEventListener('reveal-style-changed', e => style = (e as CustomEvent<string>).detail);
            panel.addEventListener('reveal-pace-changed', e => pace = (e as CustomEvent<string>).detail);
            buttons.find(b => b.textContent?.includes('Mystical light'))?.click();
            buttons.find(b => b.textContent?.includes('ceremonial'))?.click();
            buttons.find(b => b.textContent?.includes('Fan out'))?.click();
            expect(arrival).toBe('fan');
            expect(style).toBe('mystical');
            expect(pace).toBe('ceremonial');
            panel.debugMode = false;
            await panel.updateComplete;
            expect(panel.renderRoot.querySelectorAll(selector)).toHaveLength(0);
        } finally { panel.remove(); }
    });
});
