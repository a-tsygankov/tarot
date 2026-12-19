import { describe, it, expect } from 'vitest';
import { REVEAL_STYLES, REVEAL_PACES, REVEAL_DURATIONS, revealKeyframes } from './card-motion.js';
describe('card motion presets', () => {
    it('offers three slower, increasing durations', () => {
        expect(REVEAL_PACES.map(p => REVEAL_DURATIONS[p])).toEqual([1200,1900,2800]);
    });
    it('settles all styles without residual opacity or transform', () => {
        for (const style of REVEAL_STYLES) {
            const frames = revealKeyframes(style);
            const last = frames[frames.length-1];
            expect(last.opacity).toBe(1);
            expect(['none','scale(1)']).toContain(last.transform);
        }
    });
});
