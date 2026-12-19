import { describe, it, expect, vi } from 'vitest';
import { TarotCard } from './tarot-card.js';

describe('two-sided experimental card', () => {
    it('retains the original single face by default and renders both faces only when enabled', async () => {
        const card = new TarotCard();
        card.face = 'front';
        card.cardName = 'The Sun';
        card.width = 92;
        card.height = 150;
        card.tiltDeg = -12;
        document.body.append(card);
        try {
            await card.updateComplete;
            expect(card.renderRoot.querySelector('.flip-stage')).toBeNull();
            const geometry = card.renderRoot.querySelector('.card-shell')?.getAttribute('style');
            card.twoSided = true;
            await card.updateComplete;
            expect(card.renderRoot.querySelectorAll('.flip-face')).toHaveLength(2);
            expect(card.renderRoot.querySelector('.flip-back')?.getAttribute('aria-hidden')).toBe('true');
            expect(card.renderRoot.querySelector('.card-shell')?.getAttribute('style')).toBe(geometry);
            const stage = card.renderRoot.querySelector<HTMLElement>('.flip-stage')!;
            const animate = vi.fn();
            Object.defineProperty(stage, 'animate', { value: animate });
            const controller = new AbortController();
            controller.abort();
            await card.animateTwoSided(1900, controller.signal);
            expect(animate).not.toHaveBeenCalled();
            card.twoSided = false;
            await card.updateComplete;
            expect(card.renderRoot.querySelector('.flip-stage')).toBeNull();
        } finally { card.remove(); }
    });
});
