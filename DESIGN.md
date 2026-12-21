# Tarot design contract
## Product
Mobile-first mystical reading experience; artwork, reading and question are primary. Preserve the existing themes, selectable asset decks, localization, voice/dictation and reading flow. Use existing Lit/TypeScript and theme tokens; no framework migration or wholesale redesign by default.
## Spread geometry
Source of truth: client/src/ui/components/card-spread.ts and tarot-card.ts.
- 3 cards: Past, Present, Future; fan with larger center, tilted outer cards, existing narrow portrait sizing.
- 5 cards: Core above; Challenge, Past, Future in middle; Guidance below; existing cross geometry.
- 1 card: preserve existing insight layout.
Preserve dimensions, tilts, offsets, order and semantic positions. Do not substitute new layouts when implementing motion. All cards are opaque; revealed cards stack above overlapping face-down cards in the fan. Regression check after every reveal.
## Standard modern UI
Modern (formerly Experimental) is the default for everyone: Classic flip, Cascade deal, Slow 1900ms. Animation controls are available in normal Settings, independent of debug mode; Original is a session-local fallback. Exiting debug does not change motion settings. Existing language preference is preserved. No backend authorization implications.
Reveal styles: classic flip, lift and flip (the card is picked up above its neighbours, grows slightly while it turns, and is set back down at normal size), mystical light, physical deal. Pace: relaxed 1200ms, slow 1900ms default, ceremonial 2800ms. Spread arrival: cascade, fan, starlight or none, sharing the total reveal duration. Long-press preview enlarges from the card location and returns at the same pace. These are deliberate ritual transitions, not generic button feedback. Direct controls stay responsive. Honor reduced motion, stable card identity and audio behavior. Do not change the underlying draw or reading result.
## iPhone PWA
Keep headings below status bar/Dynamic Island; fixed navigation above home indicator. Test standalone startup, navigation after scroll, landscape, keyboard, long press, text scaling, and card overlap. The recent missing heading is a regression scenario; actual iPhone verification is required before declaring it resolved. Ensure safe-area changes do not push content off screen.
## Acceptance
Baseline and after screenshots at identical theme/deck/viewport; 3 and 5 cards before and after each reveal, portrait and landscape, Original vs Modern, reduced motion. Run npm ci, npm run typecheck, npm test, npm run build and relevant browser tests in client. Verify production workflow and actual deployed version. Never claim a real device check from emulation.
## Agent guidance
Read https://github.com/a-tsygankov/tools/tree/main/skills for shared skills once merged. Use ui-design, ui-motion, ui-audit and ui-testing for UI changes; ui-research and ui-ai as needed. Record PR, exact commands, screenshots, blockers and next steps. Keep prototypes reversible; preserve current product decisions.

Card artwork must remain fully opaque throughout all arrival, flip and preview animations. Animate geometry and lighting instead; background and metadata may fade independently. Cards may be outside the viewport or edge-on, but must never show background through their surfaces.

## UI update behavior
Compare the bundled UI version and build SHA with the same-origin network-only /tarot/version.json on startup, foreground and reconnect. Offer an explicit update on Home only when idle and settings closed. Never interrupt a reading or silently reload. Preserve Piper service worker and voice caches; it does not intercept the release manifest or shell. Offline check failure is non-blocking. UI release checks do not depend on API compatibility version.

## Premium motion pass (2.4.15)
Modern spread uses curved perspective dealing and an opaque decorative foil/edge overlay. Original UI remains unchanged; reduced motion suppresses the animated highlight. Long-press preview returns to the current card bounds after viewport changes. No new dependency or changes to draw results, spread geometry, voice or API. Verify actual iPhone and desktop captures before claiming visual acceptance.
