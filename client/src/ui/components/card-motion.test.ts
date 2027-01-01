// @vitest-environment node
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

import { flipKeyframes, liftKeyframes, isTwoSidedReveal, REVEAL_LABELS } from './card-motion.js';

describe('lift and flip reveal', () => {
    it('is a labelled two-sided style', () => {
        expect(REVEAL_STYLES).toContain('lift');
        expect(isTwoSidedReveal('lift')).toBe(true);
        expect(isTwoSidedReveal('mystical')).toBe(false);
        for (const style of REVEAL_STYLES) expect(REVEAL_LABELS[style]).toBeTruthy();
    });
    it('rises and grows while turning, then settles at normal size', () => {
        const lift = liftKeyframes();
        expect(lift[0].transform).toBe('translateY(0) scale(1)');
        const peak = lift.filter(f => typeof f.transform === 'string' && /scale\(1\.1\d\)/.test(f.transform));
        expect(peak.length).toBeGreaterThan(0);
        expect(lift.at(-1)?.transform).toBe('none');
        expect(lift.every(f => f.opacity === 1)).toBe(true);
        // No filter: it would flatten the 3D card faces in WebKit.
        expect(lift.some(f => 'filter' in f)).toBe(false);
    });
    it('stays face-down until lifted and shows the face before setting down', () => {
        const flip = flipKeyframes('lift');
        expect(flip[0].transform).toBe('rotateY(-180deg)');
        expect(flip[1]).toMatchObject({ transform: 'rotateY(-180deg)', offset: .2 });
        const faceUp = flip.find(f => f.transform === 'rotateY(0deg)' && typeof f.offset === 'number');
        expect(faceUp?.offset).toBeLessThan(.94);
        expect(flip.at(-1)?.transform).toBe('rotateY(0deg)');
    });
});
