import { arrivalKeyframes, arrivalTiming, type ArrivalStyle } from './card-motion.js';
import { revealKeyframes, isTwoSidedReveal, REVEAL_DURATIONS, type RevealStyle, type RevealPace } from './card-motion.js';
import { LitElement, html, css } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { sharedStyles } from '../styles/shared.js';
import type { AppServices } from '../../app/composition-root.js';
import type { IProgressReporter } from '../../services/IProgressReporter.js';
import { drawRandomCard } from '../../app/deck.js';
import './tarot-card.js';
import type { TarotCard } from './tarot-card.js';
import './dictation-input.js';
import type { DictationInput } from './dictation-input.js';

const POSITION_LABELS: Record<number, string[]> = {
    1: ['Insight'],
    3: ['Past', 'Present', 'Future'],
    5: ['Core', 'Challenge', 'Past', 'Future', 'Guidance'],
};

interface CardLayout {
    width: string;
    height: string;
    tilt: number; // degrees
    offsetY: number; // px, vertical offset
}

interface SpreadLayout {
    cards: CardLayout[];
    gap: string;
    wrapStyle?: string; // additional CSS for the cards-row container
    rowClass?: string;
}

const SPREAD_LAYOUTS: Record<number, SpreadLayout> = {
    1: {
        gap: '0',
        cards: [
            { width: '130px', height: '212px', tilt: 0, offsetY: 0 },
        ],
    },
    3: {
        gap: '0.25em',
        rowClass: 'three-card',
        cards: [
            { width: '110px', height: '180px', tilt: -15, offsetY: 8 },
            { width: '120px', height: '196px', tilt: 0, offsetY: 0 },
            { width: '110px', height: '180px', tilt: 15, offsetY: 8 },
        ],
    },
    5: {
        gap: '0.3em',
        wrapStyle: 'flex-wrap: wrap; max-width: 300px;',
        cards: [
            // Row 1: center
            { width: '80px', height: '130px', tilt: 0, offsetY: 0 },
            // Row 2: left, center, right
            { width: '80px', height: '130px', tilt: -5, offsetY: 0 },
            { width: '80px', height: '130px', tilt: 0, offsetY: -12 },
            { width: '80px', height: '130px', tilt: 5, offsetY: 0 },
            // Row 3: center
            { width: '80px', height: '130px', tilt: 0, offsetY: 0 },
        ],
    },
};

/**
 * Card spread screen — deal cards, ask optional question, fetch reading.
 */
@customElement('card-spread')
export class CardSpread extends LitElement {
    static override styles = [
        sharedStyles,
        css`
            .spread-container {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 1.85em;
                width: 100%;
                box-sizing: border-box;
                padding: 1em 1rem 0;
            }

            .spread-container { position:relative; isolation:isolate; }
            .ritual-atmosphere { position:absolute; inset:3rem 0 auto; height: min(52vh,440px); pointer-events:none; z-index:-1; overflow:hidden; background:radial-gradient(ellipse at 50% 45%, rgba(194,151,83,.11), transparent 70%); }
            .ritual-atmosphere i { position:absolute; width:3px; height:3px; border-radius:50%; background:var(--gold,#c9a84c); opacity:.35; animation:ritual-drift 7s ease-in-out infinite alternate; }
            @keyframes ritual-drift { from{transform:translateY(10px);opacity:.12} to{transform:translateY(-15px);opacity:.55} }
            @media(prefers-reduced-motion:reduce){.ritual-atmosphere i{animation:none;opacity:.18}}
            .cards-row {
                display: flex;
                gap: 0.8em;
                justify-content: center;
                flex-wrap: wrap;
            }

            .cards-row.three-card {
                flex-wrap: nowrap;
                align-items: flex-start;
                width: 100%;
                max-width: min(100%, 360px);
                margin-bottom: 1.9em;
            }

            .cards-row.three-card .card-slot:nth-child(2),
            .cards-row.three-card .card-slot:nth-child(3) {
                margin-left: -0.45em;
            }

            .card-slot {
                width: var(--card-w, 80px);
                min-height: var(--card-h, 130px);
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                transition: all 0.3s ease;
                position: relative;
                touch-action: manipulation;
            }

            .card-slot:hover:not(.dealt) {
                transform: translateY(-2px);
            }

            .card-slot.dealt {
                cursor: default;
            }

            .card-slot.undealt, .card-slot.dealt { opacity: 1; }
            .cards-row.three-card .card-slot.dealt { z-index: 2; }
            .card-slot.lifting, .cards-row.three-card .card-slot.lifting { z-index: 30; }
            .card-slot.undealt.active { cursor: pointer; }
            .spread-title { flex-shrink: 0; text-align: center; line-height: 1.35; }

            .question-section {
                width: min(100%, 340px);
                box-sizing: border-box;
                align-self: center;
                margin-top: 2.25em;
                position: relative;
            }

            .topic-chips {
                display: flex;
                flex-wrap: wrap;
                gap: 0.4em;
                justify-content: center;
                margin-top: 0.6em;
            }

            .topic-chip {
                padding: 0.3em 0.7em;
                border: 1px solid var(--border);
                border-radius: 20px;
                background: transparent;
                color: var(--text-dim);
                font-size: 0.8em;
                cursor: pointer;
                transition: all 0.2s;
            }

            .topic-chip:hover, .topic-chip.selected {
                border-color: var(--gold-dim);
                color: var(--gold);
                background: var(--purple-dim);
            }

            .progress-section {
                text-align: center;
                margin-top: 2.35em;
            }

            .progress-text {
                color: var(--text-dim);
                font-size: 0.9em;
                margin-top: 0.5em;
            }

            .actions {
                display: flex;
                gap: 0.8em;
            }

            .question-label {
                color: var(--text-dim);
                font-size: 0.78em;
                letter-spacing: 0.04em;
                text-transform: uppercase;
                margin-bottom: 0.35em;
            }

            /* Celtic cross layout: 3 rows */
            .cross-layout {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 0.45em;
            }

            .cross-row {
                display: flex;
                gap: 0.3em;
                justify-content: center;
            }

            tarot-card {
                touch-action: manipulation;
            }

            @media (max-width: 430px) {
                .spread-container {
                    gap: 1.55em;
                    padding-inline: 0.45rem;
                }

                .cards-row.three-card {
                    max-width: min(100%, 332px);
                    margin-bottom: 2.1em;
                }

                .cards-row.three-card .card-slot:nth-child(2),
                .cards-row.three-card .card-slot:nth-child(3) {
                    margin-left: -0.9em;
                }
            }
        `,
    ];

    @property({ attribute: false }) services!: AppServices;
    @property({ type: Number }) version = 0;
    @property({ type: Boolean }) experimentalUi = false;
    @property() revealStyle: RevealStyle = 'classic';
    @property() revealPace: RevealPace = 'slow';
    @property() arrivalStyle: ArrivalStyle = 'cascade';
    @query('dictation-input') private _dictationEl?: DictationInput;

    @state() private _dealtCards: Array<{ name: string; position: string; reversed: boolean }> = [];
    @state() private _question = '';
    @state() private _selectedTopic = '';
    @state() private _loading = false;
    @state() private _progressText = '';

    private get _spreadSize(): number {
        return this.services?.gameContext?.spreadType ?? 3;
    }

    private get _positions(): string[] {
        return POSITION_LABELS[this._spreadSize] ?? POSITION_LABELS[3];
    }

    private get _layout(): SpreadLayout {
        if (this._spreadSize === 3 && this._isNarrowPortrait()) {
            return {
                gap: '0',
                rowClass: 'three-card',
                cards: [
                    { width: '92px', height: '150px', tilt: -12, offsetY: 8 },
                    { width: '104px', height: '170px', tilt: 0, offsetY: 0 },
                    { width: '92px', height: '150px', tilt: 12, offsetY: 8 },
                ],
            };
        }
        return SPREAD_LAYOUTS[this._spreadSize] ?? SPREAD_LAYOUTS[3];
    }

    private _revealAnimations = new Set<Animation>();
    private _arrivalAnimations = new Set<Animation>();
    private _flipController = new AbortController();

    private _cancelRevealAnimations(): void {
        for (const animation of this._arrivalAnimations) animation.cancel();
        this._arrivalAnimations.clear();
        this._flipController.abort();
        this._flipController = new AbortController();
        for (const animation of this._revealAnimations) animation.cancel();
        this._revealAnimations.clear();
    }

    override disconnectedCallback(): void {
        this._cancelRevealAnimations();
        super.disconnectedCallback();
        void this.services?.audioCueService.stopOracleWaiting();
        this.services?.sttService.stop();
    }

    override willUpdate(changedProperties: Map<PropertyKey, unknown>): void {
        if ((changedProperties.has('experimentalUi') && !this.experimentalUi) || changedProperties.has('revealStyle') || changedProperties.has('revealPace') || changedProperties.has('arrivalStyle')) this._cancelRevealAnimations();
        if (changedProperties.has('version') && this.services?.userContext.noReversedCards) {
            this._dealtCards = this._dealtCards.map(card => ({ ...card, reversed: false }));
            this.services.gameContext.normalizeCards(true);
        }
    }

    override updated(changed: Map<PropertyKey, unknown>): void {
        if (!this.experimentalUi || this.arrivalStyle === 'none' || this._dealtCards.length ||
            !['experimentalUi', 'arrivalStyle', 'revealPace', 'version'].some(key => changed.has(key)) ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const cards = Array.from(this.renderRoot.querySelectorAll<HTMLElement>('.card-slot.undealt tarot-card'));
        cards.forEach((card, index) => {
            if (typeof card.animate !== 'function') return;
            const animation = card.animate(arrivalKeyframes(this.arrivalStyle, index, cards.length),
                arrivalTiming(this.revealPace, index, cards.length));
            this._arrivalAnimations.add(animation);
            void animation.finished.catch(() => {}).finally(() => this._arrivalAnimations.delete(animation));
        });
    }

    override render() {
        const layout = this._layout;
        const rowStyle = `gap: ${layout.gap}; ${layout.wrapStyle ?? ''}`;

        return html`
            <div class="spread-container">
                ${this.experimentalUi && this.arrivalStyle === 'starlight' ? html`<div class="ritual-atmosphere" aria-hidden="true">${Array.from({length:12},(_,i)=>html`<i style=${`left:${8+(i*37)%85}%;top:${10+(i*23)%78}%;animation-delay:${-i*.6}s`}></i>`)}</div>` : ''}
                <div class="display-text spread-title" style="font-size:1.1em;">
                    ${this._spreadSize}-Card Spread
                </div>

                ${this._spreadSize === 5 ? this._renderCrossLayout() : html`
                    <div class="cards-row ${layout.rowClass ?? ''}" style=${rowStyle}>
                        ${this._positions.map((pos, i) => this._renderCardSlot(pos, i))}
                    </div>
                `}

                ${this._loading ? html`
                    <div class="progress-section">
                        <div class="spinner spinner-lg"></div>
                        <div class="progress-text">${this._progressText || 'Reading the cards...'}</div>
                    </div>
                ` : html`
                    ${this._dealtCards.length < this._spreadSize ? html`
                        <div class="dim-text" style="margin-top:1.35em;">Tap a card to draw</div>
                    ` : ''}
                    <div class="question-section stack gap-sm">
                        <div class="question-label">Ask Your Question</div>
                        <dictation-input
                            .sttService=${this.services.sttService}
                            .sttLang=${this._sttLang}
                            .value=${this._question}
                            .placeholder=${'Ask a question (optional)...'}
                            idle-hint="Tap the microphone to dictate your question."
                            @input-change=${(e: CustomEvent) => {
                                this._question = e.detail.value;
                            }}
                            @submit=${() => this._fetchReading()}
                        ></dictation-input>

                        <div class="topic-chips">
                            ${(['Love', 'Career', 'Health', 'Spirit', 'Finance', 'Change'] as const).map(t => html`
                                <button
                                    class="topic-chip ${this._selectedTopic === t ? 'selected' : ''}"
                                    @click=${() => {
                                        this._dictationEl?.stopDictation();
                                        this._selectedTopic = this._selectedTopic === t ? '' : t;
                                    }}
                                >${t}</button>
                            `)}
                        </div>

                        ${this._dealtCards.length === this._spreadSize ? html`
                            <div class="actions center">
                                <button class="btn btn-primary" @click=${this._fetchReading}>
                                    Get Reading
                                </button>
                            </div>
                        ` : ''}
                    </div>
                `}
            </div>
        `;
    }

    private _renderCrossLayout() {
        const positions = this._positions;
        // Row 1: card 0 (Core) centered
        // Row 2: cards 1 (Challenge), 2 (Past), 3 (Future) in a row
        // Row 3: card 4 (Guidance) centered
        return html`
            <div class="cross-layout">
                <div class="cross-row">
                    ${this._renderCardSlot(positions[0], 0)}
                </div>
                <div class="cross-row">
                    ${this._renderCardSlot(positions[1], 1)}
                    ${this._renderCardSlot(positions[2], 2)}
                    ${this._renderCardSlot(positions[3], 3)}
                </div>
                <div class="cross-row">
                    ${this._renderCardSlot(positions[4], 4)}
                </div>
            </div>
        `;
    }

    private _renderCardSlot(position: string, index: number) {
        const layout = this._layout;
        const cardLayout = layout.cards[index] ?? layout.cards[0];
        const slotStyle = `--card-w: ${cardLayout.width}; --card-h: ${cardLayout.height};`;

        const card = this._dealtCards[index];
        if (card) {
            const effectiveReversed = this.services.userContext.noReversedCards ? false : card.reversed;
            return html`
                <div class="card-slot dealt" style=${slotStyle}>
                    <tarot-card
                        face="front"
                        .twoSided=${this.experimentalUi && isTwoSidedReveal(this.revealStyle)}
                        size=${this._spreadSize === 1 ? 'insight' : 'spread'}
                        .cardName=${card.name}
                        .position=${card.position}
                        .reversed=${effectiveReversed}
                        .showMeta=${true}
                        .previewEnabled=${true}
                        .experimentalPreview=${this.experimentalUi}
                        .premiumSurface=${this.experimentalUi}
                        .previewPace=${this.revealPace}
                        .audioCueService=${this.services.audioCueService}
                        .width=${this._pixelValue(cardLayout.width)}
                        .height=${this._pixelValue(cardLayout.height)}
                        .tiltDeg=${cardLayout.tilt}
                        .offsetY=${cardLayout.offsetY}
                    ></tarot-card>
                </div>
            `;
        }

        const canDeal = index === this._dealtCards.length;
        return html`
            <div
                class="card-slot undealt ${canDeal ? 'active' : 'inactive'}"
                style=${slotStyle}
            >
                <tarot-card
                    face="back"
                    size=${this._spreadSize === 1 ? 'insight' : 'spread'}
                    .position=${position}
                    .previewEnabled=${true}
                        .experimentalPreview=${this.experimentalUi}
                        .premiumSurface=${this.experimentalUi}
                        .previewPace=${this.revealPace}
                    .audioCueService=${this.services.audioCueService}
                    .activateOnTap=${canDeal}
                    .interactive=${canDeal}
                    .width=${this._pixelValue(cardLayout.width)}
                    .height=${this._pixelValue(cardLayout.height)}
                    .tiltDeg=${cardLayout.tilt}
                    .offsetY=${cardLayout.offsetY}
                    @card-activate=${() => this._dealCard(position)}
                ></tarot-card>
            </div>
        `;
    }

    private _dealCard(position: string): void {
        // Guard repeated/stale activation while Lit is scheduling the next render.
        if (this._loading || position !== this._positions[this._dealtCards.length]) return;
        for (const animation of this._arrivalAnimations) animation.cancel();
        this._arrivalAnimations.clear();
        const index = this._dealtCards.length;
        const name = this._drawRandomCard();
        const reversed = this.services.userContext.noReversedCards ? false : Math.random() < 0.3;

        const card = { name, position, reversed };
        this._dealtCards = [...this._dealtCards, card];
        void this.services.audioCueService.playCardReveal();

        // Add to game context
        this.services.gameContext.addCard({ position, name, reversed });
        // Animate the newly rendered card only. Layout, tilt, dimensions and card
        // ordering remain owned by the original spread and tarot-card components.
        if (!this.experimentalUi) return;
        const signal = this._flipController.signal;
        void this.updateComplete.then(() => {
            if (signal.aborted || !this.experimentalUi || !this.isConnected || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const slot = this.renderRoot.querySelectorAll<HTMLElement>('.card-slot')[index];
            const target = slot?.querySelector<TarotCard>('tarot-card');
            if (!slot || !target || typeof target.animate !== 'function') return;
            if (this.revealStyle === 'lift') {
                // Picked-up card passes over its neighbours, then returns to the normal stacking.
                slot.classList.add('lifting');
                void target.animateTwoSided(REVEAL_DURATIONS[this.revealPace], signal, 'lift')
                    .finally(() => slot.classList.remove('lifting'));
                return;
            }
            if (this.revealStyle === 'classic') {
                void target.animateTwoSided(REVEAL_DURATIONS[this.revealPace], signal);
                return;
            }
            const animation = target.animate(revealKeyframes(this.revealStyle), {
                duration: REVEAL_DURATIONS[this.revealPace], easing: 'cubic-bezier(.35,.05,.2,1)',
            });
            this._revealAnimations.add(animation);
            void animation.finished.catch(() => {}).finally(() => this._revealAnimations.delete(animation));
        });
    }

    private _drawRandomCard(): string {
        const used = this._dealtCards.map(c => c.name);
        return drawRandomCard(used) ?? 'The Fool';
    }

    private get _sttLang(): string {
        return this.services.config.languages.find(
            entry => entry.code === this.services.userContext.language,
        )?.sttLang ?? 'en-US';
    }

    private async _fetchReading(): Promise<void> {
        // The question input is visible before all cards are drawn; ignore
        // submits (e.g. dictation Enter) until the spread is complete.
        if (!this.services || this._loading || this._dealtCards.length < this._spreadSize) return;

        // Always release the mic before network work starts.
        // dictation-input has its own teardown, but this covers the case where
        // _fetchReading is invoked by "Get Reading" button while dictation is active.
        this._dictationEl?.stopDictation();

        this._loading = true;
        this.dispatchEvent(new CustomEvent('loading', { detail: true }));

        const game = this.services.gameContext;
        game.normalizeCards(this.services.userContext.noReversedCards);
        this._dealtCards = this._dealtCards.map(card => ({
            ...card,
            reversed: this.services.userContext.noReversedCards ? false : card.reversed,
        }));
        game.question = this._question || null;
        game.topic = this._selectedTopic || null;

        const progress: IProgressReporter = {
            report: (status: string) => { this._progressText = status; },
        };

        try {
            await this.services.audioCueService.startOracleWaiting();
            const response = await this.services.apiService.fetchReadingAsync(
                game,
                { progress },
            );

            game.applyReading(response);

            // Apply user context delta if present
            if (response.userContextDelta) {
                this.services.userContext.applyAiUpdate(response.userContextDelta);
            }
            this.services.userContext.applyUserTraits(response.userTraits);

            this.dispatchEvent(new CustomEvent('reading-ready'));
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            const stack = err instanceof Error ? err.stack : '';
            console.error(`Reading failed: ${msg}`);
            if (stack) console.error('Stack:', stack);
            this._progressText = `Error: ${msg}`;
        } finally {
            await this.services.audioCueService.stopOracleWaiting();
            this._loading = false;
            this.dispatchEvent(new CustomEvent('loading', { detail: false }));
        }
    }

    private _pixelValue(value: string): number {
        const parsed = parseFloat(value);
        return Number.isFinite(parsed) ? parsed : 110;
    }

    private _isNarrowPortrait(): boolean {
        if (typeof window === 'undefined') {
            return false;
        }

        return window.innerWidth <= 430 && window.innerHeight >= window.innerWidth;
    }

}

declare global {
    interface HTMLElementTagNameMap {
        'card-spread': CardSpread;
    }
}
