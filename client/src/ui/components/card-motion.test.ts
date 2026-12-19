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

import { ARRIVAL_STYLES, arrivalKeyframes, arrivalTiming } from './card-motion.js';

describe('spread arrival', () => {
    it('settles all styles and shares total reveal pace for 1, 3 and 5 cards', () => {
        for (const style of ARRIVAL_STYLES) for (const count of [1,3,5]) {
            const frames = arrivalKeyframes(style, count - 1, count);
            expect(frames.at(-1)?.opacity).toBe(1);
            for (const pace of REVEAL_PACES) {
                const timing = arrivalTiming(pace, count-1, count);
                expect(Number(timing.duration) + Number(timing.delay)).toBeCloseTo(REVEAL_DURATIONS[pace]);
            }
        }
    });
});

it('keeps card artwork fully opaque in every reveal and arrival keyframe', () => {
    for (const style of REVEAL_STYLES) {
        expect(revealKeyframes(style).every(frame => frame.opacity === 1)).toBe(true);
    }
    for (const style of ARRIVAL_STYLES) for (const count of [1,3,5]) for (let i=0;i<count;i++) {
        expect(arrivalKeyframes(style,i,count).every(frame => frame.opacity === 1)).toBe(true);
    }
});
