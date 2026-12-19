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
