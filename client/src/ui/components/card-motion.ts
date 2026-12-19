export const REVEAL_STYLES = ['classic', 'mystical', 'deal'] as const;
export type RevealStyle = typeof REVEAL_STYLES[number];
export const REVEAL_PACES = ['relaxed', 'slow', 'ceremonial'] as const;
export type RevealPace = typeof REVEAL_PACES[number];
export const REVEAL_DURATIONS: Record<RevealPace, number> = { relaxed: 1200, slow: 1900, ceremonial: 2800 };

export function revealKeyframes(style: RevealStyle): Keyframe[] {
    switch (style) {
        case 'mystical': return [
            { opacity: 0, transform: 'scale(.94)', filter: 'brightness(1.7) drop-shadow(0 0 18px var(--gold, #c9a84c))' },
            { opacity: .8, transform: 'scale(1.025)', filter: 'brightness(1.4) drop-shadow(0 0 14px var(--gold, #c9a84c))', offset: .55 },
            { opacity: 1, transform: 'scale(1)', filter: 'none' },
        ];
        case 'deal': return [
            { opacity: 0, transform: 'translateY(-28px) rotate(-8deg) scale(.88)' },
            { opacity: 1, transform: 'translateY(4px) rotate(2deg) scale(1.02)', offset: .72 },
            { opacity: 1, transform: 'none' },
        ];
        default: return [
            { opacity: .25, transform: 'perspective(700px) rotateY(-89deg) scale(.96)' },
            { opacity: 1, transform: 'perspective(700px) rotateY(8deg) scale(1.015)', offset: .78 },
            { opacity: 1, transform: 'none' },
        ];
    }
}

export const ARRIVAL_STYLES = ['cascade', 'fan', 'starlight', 'none'] as const;
export type ArrivalStyle = typeof ARRIVAL_STYLES[number];

export function arrivalKeyframes(style: ArrivalStyle, index: number, count: number): Keyframe[] {
    const offset = index - (count - 1) / 2;
    switch (style) {
        case 'cascade': return [
            { opacity: 0, transform: 'translate(0,-85px) rotate(-12deg) scale(.72)' },
            { opacity: 1, transform: 'translate(0,5px) rotate(2deg) scale(1.025)', offset: .78 },
            { opacity: 1, transform: 'none' },
        ];
        case 'fan': return [
            { opacity: 0, transform: `translate(${-offset*55}px,42px) rotate(${-offset*13}deg) scale(.76)` },
            { opacity: 1, transform: 'none' },
        ];
        case 'starlight': return [
            { opacity: 0, transform: 'scale(.83)', filter: 'brightness(1.8) drop-shadow(0 0 20px #d8bd82)' },
            { opacity: 1, transform: 'scale(1.02)', filter: 'brightness(1.2) drop-shadow(0 0 8px #d8bd82)', offset: .72 },
            { opacity: 1, transform: 'none', filter: 'none' },
        ];
        default: return [{ opacity: 1 }, { opacity: 1 }];
    }
}

export function arrivalTiming(pace: RevealPace, index: number, count: number): KeyframeAnimationOptions {
    const total = REVEAL_DURATIONS[pace];
    const delay = count > 1 ? total * .4 * index / (count - 1) : 0;
    return { duration: count > 1 ? total * .6 : total, delay, fill: 'backwards', easing: 'cubic-bezier(.25,.1,.2,1)' };
}
