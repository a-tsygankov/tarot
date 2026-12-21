export const REVEAL_STYLES = ['classic', 'lift', 'mystical', 'deal'] as const;
export type RevealStyle = typeof REVEAL_STYLES[number];
export const REVEAL_PACES = ['relaxed', 'slow', 'ceremonial'] as const;
export type RevealPace = typeof REVEAL_PACES[number];
export const REVEAL_DURATIONS: Record<RevealPace, number> = { relaxed: 1200, slow: 1900, ceremonial: 2800 };
export const REVEAL_LABELS: Record<RevealStyle, string> = {
    classic: 'Classic flip', lift: 'Lift and flip', mystical: 'Mystical light', deal: 'Physical deal',
};

/** Styles that turn the real two-sided card (back face to front face). */
export function isTwoSidedReveal(style: RevealStyle): boolean {
    return style === 'classic' || style === 'lift';
}

/** Two-sided flip of the card faces. Back at the start, front at the end. */
export function flipKeyframes(style: RevealStyle): Keyframe[] {
    if (style === 'lift') return [
        // Hold face-down while the card comes off the table, turn in the air,
        // then show the face before it is set back down.
        { transform: 'rotateY(-180deg)' },
        { transform: 'rotateY(-180deg)', offset: .2 },
        { transform: 'rotateY(-90deg)', offset: .48 },
        { transform: 'rotateY(0deg)', offset: .76 },
        { transform: 'rotateY(0deg)' },
    ];
    return [
        { transform: 'rotateY(-180deg)' },
        { transform: 'rotateY(-90deg)', offset: .48 },
        { transform: 'rotateY(0deg)' },
    ];
}

/**
 * Whole-card lift for the "lift" reveal: picked up off the table (rises and
 * grows, shadow spreads), held while it turns, set back down at its original
 * size and place. Opacity stays 1 throughout.
 */
export function liftKeyframes(): Keyframe[] {
    // box-shadow, not filter: a filter would flatten the 3D faces in WebKit.
    const down = '0 2px 4px rgba(0,0,0,.3)';
    const up = '0 24px 30px rgba(0,0,0,.5)';
    return [
        { opacity: 1, transform: 'translateY(0) scale(1)', boxShadow: down, easing: 'cubic-bezier(.3,0,.2,1)' },
        { opacity: 1, transform: 'translateY(-16px) scale(1.14)', boxShadow: up, offset: .22 },
        { opacity: 1, transform: 'translateY(-18px) scale(1.15)', boxShadow: up, offset: .74, easing: 'cubic-bezier(.4,0,.6,1)' },
        { opacity: 1, transform: 'translateY(1px) scale(.995)', boxShadow: down, offset: .94 },
        { opacity: 1, transform: 'none', boxShadow: 'none' },
    ];
}

export function revealKeyframes(style: RevealStyle): Keyframe[] {
    switch (style) {
        case 'mystical': return [
            { opacity: 1, transform: 'scale(.94)', filter: 'brightness(1.7) drop-shadow(0 0 18px var(--gold, #c9a84c))' },
            { opacity: 1, transform: 'scale(1.025)', filter: 'brightness(1.4) drop-shadow(0 0 14px var(--gold, #c9a84c))', offset: .55 },
            { opacity: 1, transform: 'scale(1)', filter: 'none' },
        ];
        case 'deal': return [
            { opacity: 1, transform: 'perspective(800px) translate(-36px,-70px) rotate(-12deg) rotateX(19deg) scale(.82)' },
            { opacity: 1, transform: 'perspective(800px) translate(-18px,-28px) rotate(-5deg) rotateX(8deg) scale(.96)', offset: .38 },
            { opacity: 1, transform: 'perspective(800px) translate(0,4px) rotate(1deg) rotateX(-3deg) scale(1.015)', offset: .78 },
            { opacity: 1, transform: 'none' },
        ];
        default: return [
            { opacity: 1, transform: 'perspective(700px) rotateY(-89deg) scale(.96)' },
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
            { opacity: 1, transform: `perspective(800px) translate(${-offset*28-24}px,-85px) rotate(-12deg) rotateX(22deg) scale(.72)` },
            { opacity: 1, transform: `perspective(800px) translate(${-offset*12}px,-30px) rotate(-5deg) rotateX(8deg) scale(.94)`, offset: .45 },
            { opacity: 1, transform: 'translate(0,5px) rotate(2deg) scale(1.025)', offset: .78 },
            { opacity: 1, transform: 'none' },
        ];
        case 'fan': return [
            { opacity: 1, transform: `translate(${-offset*55}px,42px) rotate(${-offset*13}deg) scale(.76)` },
            { opacity: 1, transform: 'none' },
        ];
        case 'starlight': return [
            { opacity: 1, transform: 'scale(.83)', filter: 'brightness(1.8) drop-shadow(0 0 20px #d8bd82)' },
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
