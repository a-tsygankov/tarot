import { REVEAL_DURATIONS, flipKeyframes, liftKeyframes, type RevealPace, type RevealStyle } from './card-motion.js';
import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { sharedStyles } from '../styles/shared.js';
import { cardBackSvg, getCardArt } from './card-art-registry.js';
import type { IAudioCueService } from '../../services/Audio/IAudioCueService.js';

type CardFace = 'back' | 'front';
type CardSize = 'spread' | 'compact' | 'insight';

@customElement('tarot-card')
export class TarotCard extends LitElement {
    static override styles = [
        sharedStyles,
        css`
            :host {
                display: inline-block;
                touch-action: manipulation;
                -webkit-touch-callout: none;
            }

            .card-shell {
                position: relative;
                width: var(--card-width, 110px);
                display: flex;
                flex-direction: column;
                border-radius: 10px;
                transition: transform 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease;
                user-select: none;
                -webkit-user-select: none;
            }

            .card-shell.can-activate {
                cursor: pointer;
            }

            .card-shell.can-activate:hover {
                transform: translateY(-2px);
                box-shadow: 0 12px 28px rgba(0, 0, 0, 0.28);
            }

            .card-frame {
                width: 100%;
                height: var(--card-height, 180px);
                flex: 0 0 auto;
                border-radius: 10px;
                overflow: hidden;
                border: 1px solid var(--border);
                background: var(--bg-card, #191422);
            }

            .flip-stage { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; }
            .flip-face { position: absolute; inset: 0; background: var(--bg-card, #191422); backface-visibility: hidden; -webkit-backface-visibility: hidden; }
            .flip-back { transform: rotateY(180deg); }
            .card-frame.two-sided { perspective: 850px; overflow: visible; background: transparent; border-color: transparent; }
            .card-frame.two-sided .flip-face { overflow: hidden; border-radius: inherit; }
            .card-frame.two-sided .flip-stage { border-radius: inherit; }
            .card-frame { position: relative; }
            .foil { position:absolute; inset:0; pointer-events:none; border-radius:inherit; overflow:hidden; box-shadow: inset 0 0 0 1px rgba(240,216,120,.25), inset 0 2px 2px rgba(255,240,197,.15); }
            .foil::after { content:''; position:absolute; inset:-60%; background:linear-gradient(115deg,transparent 36%,rgba(255,220,137,.10) 45%,rgba(255,248,211,.25) 50%,transparent 63%); transform:translateX(-65%); }
            .card-shell:hover .foil::after, .card-shell:focus-within .foil::after { animation:foil-pass 1.1s ease-out both; }
            @keyframes foil-pass { to { transform:translateX(65%); } }
            @media(prefers-reduced-motion:reduce){.foil::after{animation:none!important;transform:none;opacity:0}}
            .card-frame svg {
                width: 100%;
                height: 100%;
                display: block;
            }

            .card-meta {
                margin-top: 0.45em;
                text-align: center;
                min-height: 2.2em;
            }

            .card-name {
                font-family: var(--font-display);
                color: var(--gold);
                font-size: 0.8em;
                line-height: 1.2;
            }

            .card-position {
                color: var(--text-dim);
                font-size: 0.7em;
                margin-top: 0.2em;
            }

            .card-reversed {
                color: var(--accent);
                font-size: 0.65em;
                margin-top: 0.2em;
            }

            :host([size='compact']) .card-shell {
                --card-width: 78px;
                --card-height: 126px;
            }

            :host([size='insight']) .card-shell {
                --card-width: 92px;
                --card-height: 150px;
            }

            .preview-backdrop {
                position: fixed;
                inset: 0;
                background: rgba(8, 5, 16, 0.72);
                backdrop-filter: blur(6px);
                z-index: 200;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 5vh 5vw;
                pointer-events: none;
            }

            .preview-card {
                width: var(--preview-width, 320px);
                height: var(--preview-height, 552px);
                border-radius: 18px;
                overflow: hidden;
                border: 1px solid rgba(240, 216, 120, 0.5);
                box-shadow: 0 24px 70px rgba(0, 0, 0, 0.45);
                background: var(--bg-card);
                transform: translateY(-2vh) scale(1);
                transform-origin: center center;
                animation: preview-grow 220ms ease-out both;
            }

            .preview-card.closing {
                animation: preview-shrink 240ms ease-in both;
            }

            .preview-card svg {
                width: 100%;
                height: 100%;
                display: block;
            }

            @keyframes preview-grow {
                from {
                    opacity: 1;
                    transform: translateY(2vh) scale(0.88);
                }
                to {
                    opacity: 1;
                    transform: translateY(-2vh) scale(1);
                }
            }

            @keyframes preview-shrink {
                from {
                    opacity: 1;
                    transform: translateY(-2vh) scale(1);
                }
                to {
                    opacity: 1;
                    transform: translateY(1vh) scale(0.84);
                }
            }
        `,
    ];

    @property() cardName: string | null = null;
    @property() position = '';
    @property({ type: Boolean }) reversed = false;
    @property() face: CardFace = 'back';
    @property({ type: Boolean }) twoSided = false;
    @property({ type: Boolean }) experimentalPreview = false;
    @property({ type: Boolean }) premiumSurface = false;
    @property() previewPace: RevealPace = 'slow';
    @property() size: CardSize = 'spread';
    @property({ type: Boolean, attribute: 'preview-enabled' }) previewEnabled = false;
    @property({ type: Boolean, attribute: 'activate-on-tap' }) activateOnTap = false;
    @property({ type: Boolean, attribute: 'show-meta' }) showMeta = false;
    @property({ type: Number }) width = 110;
    @property({ type: Number }) height = 180;
    @property({ type: Number, attribute: 'tilt-deg' }) tiltDeg = 0;
    @property({ type: Number, attribute: 'offset-y' }) offsetY = 0;
    @property({ type: Number, attribute: 'long-press-ms' }) longPressMs = 260;
    @property({ type: Boolean, reflect: true }) interactive = false;
    @property({ attribute: false }) audioCueService?: IAudioCueService;

    @state() private previewState: 'closed' | 'open' | 'closing' = 'closed';
    @state() private previewWidth = 320;
    @state() private previewHeight = 552;

    private longPressTimer: ReturnType<typeof setTimeout> | null = null;
    private previewReleaseTimer: ReturnType<typeof setTimeout> | null = null;
    private previewCloseTimer: ReturnType<typeof setTimeout> | null = null;
    private suppressActivate = false;
    private previewOverlay: HTMLDivElement | null = null;
    private previewCardElement: HTMLDivElement | null = null;
    private previewAnimations: Animation[] = [];
    private previewOrigin: DOMRect | null = null;
    private get previewMotionDuration(): number {
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 0;
        return this.experimentalPreview ? REVEAL_DURATIONS[this.previewPace] : 240;
    }

    override render() {
        return html`
            <div
                class="card-shell ${this.activateOnTap ? 'can-activate' : ''}"
                style=${`--card-width:${this.width}px; --card-height:${this.height}px; transform: rotate(${this.tiltDeg}deg) translateY(${this.offsetY}px);`}
                @pointerdown=${this.onPointerDown}
                @pointerup=${this.onPointerUp}
                @pointerleave=${this.onPointerCancel}
                @pointercancel=${this.onPointerCancel}
                @contextmenu=${this.onContextMenu}
                @click=${this.onClick}
            >
                <div class="card-frame ${this.twoSided && this.face === 'front' ? 'two-sided' : ''}">
                    ${this.twoSided && this.face === 'front' ? html`
                        <div class="flip-stage">
                            <div class="flip-face">${unsafeHTML(this.renderFaceSvg(200, 345))}${this.premiumSurface ? html`<span class="foil" aria-hidden="true"></span>` : nothing}</div>
                            <div class="flip-face flip-back" aria-hidden="true">${unsafeHTML(cardBackSvg(200, 345))}${this.premiumSurface ? html`<span class="foil" aria-hidden="true"></span>` : nothing}</div>
                        </div>
                    ` : html`${unsafeHTML(this.renderFaceSvg(200, 345))}${this.premiumSurface ? html`<span class="foil" aria-hidden="true"></span>` : nothing}`}
                </div>
                ${this.showMeta && this.face === 'front' ? html`
                    <div class="card-meta">
                        <div class="card-name">${this.cardName ?? 'Unknown'}</div>
                        ${this.position ? html`<div class="card-position">${this.position}</div>` : nothing}
                        ${this.reversed ? html`<div class="card-reversed">Reversed</div>` : nothing}
                    </div>
                ` : nothing}
            </div>
        `;
    }

    /**
     * Turns the two-sided card from its back to its face. `lift` also picks the
     * whole card up (larger, raised shadow) while it turns and sets it back down;
     * the caller keeps the card's slot above its neighbours while this runs.
     */
    async animateTwoSided(duration: number, signal: AbortSignal, style: RevealStyle = 'classic'): Promise<void> {
        await this.updateComplete;
        if (signal.aborted || !this.isConnected) return;
        const stage = this.renderRoot.querySelector<HTMLElement>('.flip-stage');
        const meta = this.renderRoot.querySelector<HTMLElement>('.card-meta');
        const frame = this.renderRoot.querySelector<HTMLElement>('.card-frame');
        if (!stage || typeof stage.animate !== 'function') return;
        const lifted = style === 'lift';
        const flip = stage.animate(flipKeyframes(style), { duration, easing: lifted ? 'linear' : 'cubic-bezier(.4,0,.2,1)' });
        // The frame (not the shell) carries the lift, so tilt and offset stay owned by the shell.
        const lift = lifted && frame && typeof frame.animate === 'function'
            ? frame.animate(liftKeyframes(), { duration })
            : undefined;
        const label = meta?.animate([
            { opacity: 0 }, { opacity: 0, offset: lifted ? .8 : .55 }, { opacity: 1 },
        ], { duration, easing: 'linear' });
        const cancel = () => { flip.cancel(); lift?.cancel(); label?.cancel(); };
        signal.addEventListener('abort', cancel, { once: true });
        try { await Promise.all([flip.finished, lift?.finished, label?.finished]); }
        catch { /* Cancellation settles to the actual revealed state. */ }
        finally { signal.removeEventListener('abort', cancel); }
    }

    private renderFaceSvg(width: number, height: number): string {
        if (this.face === 'front' && this.cardName) {
            return getCardArt(this.cardName, width, height) ?? cardBackSvg(width, height);
        }

        return cardBackSvg(width, height);
    }

    private onPointerDown(): void {
        if (!this.previewEnabled) {
            return;
        }

        this.clearLongPressTimer();
        this.clearPreviewCloseTimers();
        this.longPressTimer = setTimeout(() => {
            this.openPreview();
            this.suppressActivate = true;
        }, this.longPressMs);
    }

    private onPointerUp(): void {
        this.clearLongPressTimer();
        if (this.previewState === 'open') {
            this.schedulePreviewClose();
        }
    }

    private onPointerCancel(): void {
        this.clearLongPressTimer();
        if (this.previewState === 'open') {
            this.schedulePreviewClose();
        }
    }

    private onContextMenu(event: Event): void {
        if (!this.previewEnabled) {
            return;
        }

        event.preventDefault();
    }

    private onClick(event: Event): void {
        if (!this.activateOnTap) {
            if (this.suppressActivate) {
                event.preventDefault();
                event.stopPropagation();
            }
            return;
        }

        if (this.suppressActivate) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }

        this.dispatchEvent(new CustomEvent('card-activate', {
            bubbles: true,
            composed: true,
        }));
    }

    private clearLongPressTimer(): void {
        if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
        }
    }

    private openPreview(): void {
        this.previewOrigin = this.renderRoot.querySelector('.card-frame')?.getBoundingClientRect() ?? null;
        this.computePreviewSize();
        this.previewState = 'open';
        this.renderPreviewOverlay();
        void this.audioCueService?.playCardPreviewOpen();
    }

    private schedulePreviewClose(): void {
        this.clearPreviewCloseTimers();
        this.previewReleaseTimer = setTimeout(() => {
            this.previewState = 'closing';
            if (this.experimentalPreview) this.animatePreview(false);
            else if (this.previewMotionDuration > 0) this.previewCardElement?.classList.add('closing');
            void this.audioCueService?.playCardPreviewClose();
            this.previewCloseTimer = setTimeout(() => {
                this.previewState = 'closed';
                this.suppressActivate = false;
                this.teardownPreviewOverlay();
            }, this.previewMotionDuration);
        }, this.experimentalPreview ? Math.max(1000, this.previewMotionDuration) : 1000);
    }

    private clearPreviewCloseTimers(): void {
        if (this.previewReleaseTimer) {
            clearTimeout(this.previewReleaseTimer);
            this.previewReleaseTimer = null;
        }
        if (this.previewCloseTimer) {
            clearTimeout(this.previewCloseTimer);
            this.previewCloseTimer = null;
        }
        if (this.previewState === 'closing') {
            this.previewState = 'open';
            this.previewCardElement?.classList.remove('closing');
            if (this.experimentalPreview) this.animatePreview(true);
        }
    }

    private computePreviewSize(): void {
        const aspectRatio = 200 / 345;
        const maxWidth = window.innerWidth * 0.84;
        const maxHeight = window.innerHeight * 0.76;
        const width = Math.min(maxWidth, maxHeight * aspectRatio);
        this.previewWidth = Math.max(180, Math.round(width));
        this.previewHeight = Math.round(this.previewWidth / aspectRatio);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this.clearLongPressTimer();
        this.clearPreviewCloseTimers();
        this.teardownPreviewOverlay();
    }

    private renderPreviewOverlay(): void {
        this.teardownPreviewOverlay();

        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.inset = '0';
        overlay.style.background = 'rgba(8, 5, 16, 0.72)';
        overlay.style.setProperty('--bg-card', getComputedStyle(this).getPropertyValue('--bg-card') || '#191422');
        overlay.style.backdropFilter = 'blur(6px)';
        overlay.style.zIndex = '10000';
        overlay.style.display = 'flex';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';
        overlay.style.padding = '5vh 5vw';
        overlay.style.pointerEvents = 'none';

        const card = document.createElement('div');
        card.style.width = `${this.previewWidth}px`;
        card.style.height = `${this.previewHeight}px`;
        card.style.borderRadius = '18px';
        card.style.overflow = 'hidden';
        card.style.border = '1px solid rgba(240, 216, 120, 0.5)';
        card.style.boxShadow = '0 24px 70px rgba(0, 0, 0, 0.45)';
        card.style.background = 'var(--bg-card)';
        card.style.transform = 'translateY(-2vh) scale(1)';
        card.style.transformOrigin = 'center center';
        card.style.animation = this.experimentalPreview || this.previewMotionDuration === 0 ? 'none' : 'tarot-preview-grow 220ms ease-out both';
        card.innerHTML = this.renderFaceSvg(420, 725);

        const style = document.createElement('style');
        style.textContent = `
            @keyframes tarot-preview-grow {
                from {
                    opacity: 1;
                    transform: translateY(2vh) scale(0.88);
                }
                to {
                    opacity: 1;
                    transform: translateY(-2vh) scale(1);
                }
            }
            @keyframes tarot-preview-shrink {
                from {
                    opacity: 1;
                    transform: translateY(-2vh) scale(1);
                }
                to {
                    opacity: 1;
                    transform: translateY(1vh) scale(0.84);
                }
            }
            .closing {
                animation: tarot-preview-shrink 240ms ease-in both !important;
            }
        `;

        overlay.appendChild(style);
        overlay.appendChild(card);
        document.body.appendChild(overlay);

        this.previewOverlay = overlay;
        this.previewCardElement = card;
        if (this.experimentalPreview) this.animatePreview(true);
    }

    private animatePreview(open: boolean): void {
        const card = this.previewCardElement, overlay = this.previewOverlay;
        for (const animation of this.previewAnimations) animation.cancel();
        this.previewAnimations = [];
        if (!card || !overlay || typeof card.animate !== 'function' || !this.previewMotionDuration) return;
        const rect = card.getBoundingClientRect(), origin = this.renderRoot.querySelector('.card-frame')?.getBoundingClientRect() ?? this.previewOrigin;
        const dx = origin ? origin.left + origin.width / 2 - rect.left - rect.width / 2 : 0;
        const dy = origin ? origin.top + origin.height / 2 - rect.top - rect.height / 2 : 0;
        const scale = origin && rect.width ? Math.min(1, this.width / rect.width) : .45;
        const small = { opacity: 1, transform: `translate(${dx}px, calc(${dy}px - 2vh)) rotate(${this.tiltDeg}deg) scale(${scale})` };
        const large = { opacity: 1, transform: 'translateY(-2vh) scale(1)' };
        const duration = this.previewMotionDuration;
        this.previewAnimations = [card.animate(open ? [small, large] : [large, small], { duration, fill: 'both', easing: 'cubic-bezier(.25,.1,.2,1)' }),
            overlay.animate(open ? [{backgroundColor:'rgba(8,5,16,0)',backdropFilter:'blur(0px)'},{backgroundColor:'rgba(8,5,16,.72)',backdropFilter:'blur(6px)'}] : [{backgroundColor:'rgba(8,5,16,.72)',backdropFilter:'blur(6px)'},{backgroundColor:'rgba(8,5,16,0)',backdropFilter:'blur(0px)'}], {duration,fill:'both',easing:'ease-in-out'})];
    }

    private teardownPreviewOverlay(): void {
        for (const animation of this.previewAnimations) animation.cancel();
        this.previewAnimations = [];
        this.previewCardElement = null;
        this.previewOverlay?.remove();
        this.previewOverlay = null;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'tarot-card': TarotCard;
    }
}
