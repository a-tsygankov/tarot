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
