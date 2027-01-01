import { describe, it, expect } from 'vitest';
import { buildReadingPrompt, buildFollowUpPrompt, buildTraitExtractionPrompt, PROMPTS } from '../src/prompts.js';

describe('buildReadingPrompt', () => {
    it('includes system reading instruction', () => {
        const prompt = buildReadingPrompt('No details.', '3-card spread.', null, null, 'Mystical', 'ENG');
        expect(prompt).toContain(PROMPTS.systemReading);
    });

    it('includes user summary', () => {
        const prompt = buildReadingPrompt('Name: Anna | zodiac: Leo', '3-card.', null, null, 'Mystical', 'ENG');
        expect(prompt).toContain('Name: Anna | zodiac: Leo');
    });

    it('includes game context', () => {
        const ctx = '3-card spread.\nCARDS: Past: The Fool, Present: The Star, Future: The Moon';
        const prompt = buildReadingPrompt('No details.', ctx, null, null, 'Mystical', 'ENG');
        expect(prompt).toContain('The Fool');
        expect(prompt).toContain('The Star');
    });

    it('includes question when provided', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, 'SEEKER QUESTION: Will I find love?', 'Mystical', 'ENG');
        expect(prompt).toContain('GAME CONTEXT:\n1-card.\nSEEKER QUESTION: Will I find love?\n');
    });

    it('includes topic before the question when provided', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', 'SELECTED TOPIC: Love', 'SEEKER QUESTION: When?', 'Mystical', 'ENG');
        expect(prompt).toContain('SELECTED TOPIC: Love\nSEEKER QUESTION: When?');
    });

    it('omits topic and question when null', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, null, 'Mystical', 'ENG');
        expect(prompt).toContain('GAME CONTEXT:\n1-card.\n' + PROMPTS.distillationInstruction);
    });

    it('includes tone for non-Mystical', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, null, 'Ironic', 'ENG');
        expect(prompt).toContain('witty, ironic');
    });

    it('uses Mystical tone by default (no extra tone text)', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, null, 'Mystical', 'ENG');
        expect(prompt).not.toContain('TONE:');
    });

    it('includes language instruction', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, null, 'Mystical', 'RUS');
        expect(prompt).toContain('Russian');
    });

    it('falls back to English for unknown language', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, null, 'Mystical', 'UNKNOWN');
        expect(prompt).toContain('English');
    });

    it('includes distillation instruction with JSON schema', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, null, 'Mystical', 'ENG');
        expect(prompt).toContain('"reading"');
        expect(prompt).toContain('"contextUpdate"');
        expect(prompt).toContain('"userContextDelta"');
    });

    it('includes length constraints', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, null, 'Mystical', 'ENG');
        expect(prompt).toContain('3-5 sentences');
        expect(prompt).toContain('5-8 sentences');
    });

    it('leaves trait extraction to the dedicated prompt', () => {
        const prompt = buildReadingPrompt('No details.', '1-card.', null, null, 'Mystical', 'ENG');
        expect(prompt).toContain('Do not extract preference lists here');
        expect(prompt).not.toContain(PROMPTS.traitExtractionInstruction);
    });
});

describe('buildFollowUpPrompt', () => {
    it('includes follow-up system instruction', () => {
        const prompt = buildFollowUpPrompt('No details.', '3-card.', null, null, 'Tell me more?', 'Mystical', 'ENG');
        expect(prompt).toContain(PROMPTS.systemFollowUp);
    });

    it('includes the question', () => {
        const prompt = buildFollowUpPrompt('No details.', '3-card.', null, null, 'What about love?', 'Mystical', 'ENG');
        expect(prompt).toContain('What about love?');
    });

    it('includes the original topic and question before the follow-up', () => {
        const prompt = buildFollowUpPrompt('No details.', '3-card.', 'ORIGINAL TOPIC: Love', 'ORIGINAL QUESTION: When?', 'And why?', 'Mystical', 'ENG');
        expect(prompt).toContain('ORIGINAL TOPIC: Love\nORIGINAL QUESTION: When?\nAnd why?');
    });

    it('includes follow-up distillation schema', () => {
        const prompt = buildFollowUpPrompt('No details.', '3-card.', null, null, 'Q?', 'Mystical', 'ENG');
        expect(prompt).toContain('"questionDigest"');
        expect(prompt).toContain('"answerDigest"');
    });

    it('includes follow-up length constraint', () => {
        const prompt = buildFollowUpPrompt('No details.', '3-card.', null, null, 'Q?', 'Mystical', 'ENG');
        expect(prompt).toContain('5-8 sentences');
    });

    it('applies tone', () => {
        const prompt = buildFollowUpPrompt('No details.', '3-card.', null, null, 'Q?', 'Normal', 'ENG');
        expect(prompt).toContain('grounded, everyday');
    });

    it('applies language', () => {
        const prompt = buildFollowUpPrompt('No details.', '3-card.', null, null, 'Q?', 'Mystical', 'DEU');
        expect(prompt).toContain('German');
    });
});

describe('buildTraitExtractionPrompt', () => {
    it('fences seeker input as untrusted and asks for explicit traits only', () => {
        const prompt = buildTraitExtractionPrompt('ENG', 'None', 'SEEKER CUSTOM INPUT', 'I love hiking');
        expect(prompt).toContain(PROMPTS.traitExtractionSystem);
        expect(prompt).toContain('SEEKER CUSTOM INPUT:\n<<<USER_INPUT>>>\nI love hiking\n<<<END_USER_INPUT>>>');
        expect(prompt).toContain(PROMPTS.traitExtractionInstruction);
    });
});

describe('PROMPTS constants', () => {
    it('has all required tone keys', () => {
        expect(PROMPTS.tones).toHaveProperty('Mystical');
        expect(PROMPTS.tones).toHaveProperty('Ironic');
        expect(PROMPTS.tones).toHaveProperty('Normal');
    });

    it('has all required language keys', () => {
        expect(PROMPTS.languages).toHaveProperty('ENG');
        expect(PROMPTS.languages).toHaveProperty('RUS');
        expect(PROMPTS.languages).toHaveProperty('UKR');
        expect(PROMPTS.languages).toHaveProperty('DEU');
        expect(PROMPTS.languages).toHaveProperty('AZE');
    });

    it('Mystical tone is empty (default oracle voice)', () => {
        expect(PROMPTS.tones.Mystical).toBe('');
    });
});
