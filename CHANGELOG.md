# Changelog

All notable changes to **Passable Home Broadcast Card** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-05

### Added
- **Four Material 3 Expressive Layouts**: Added `full` (default), `compact` (quick-compose bar + popup), `bar` (slim single-row input), and `tile` (1:1 Bento square tile with connected M3E dock).
- **Full Visual UI Editor**: Replaced the 2-field stub editor with a 5-section M3E editor (`Layout & Appearance`, `Script & Audio Defaults`, `Target Speakers`, `Quick Message Presets`, and `Notification Targets`) using `<ha-selector>` and `<ha-switch>`, plus `getStubConfig(hass)`.
- **Built-In M3E Popup Dialog & Bottom Sheet**: Added native M3E modal/bottom-sheet with leading-left `.close-button`, swipe-to-dismiss, scroll-lock, and connected `Broadcast` / `Recent` tabs.
- **Volume Slider & Script Auto-Discovery**: Added M3E `.slider-track` announcement volume control (`0–100%`) and automatic discovery of `chime` and `notify_target` options from the configured script's service fields.
- **Configurable Notification Targets & Speaker Filtering**: Replaced hardcoded notification rows with dynamic `notify_targets` support, plus `exclude_speakers` and `hide_ma_duplicates` (`*_ma`) filtering and `chips` / `list` picker styles.
- **Quick Message Presets & Recent History**: Added configurable `quick_messages` chips (`fill` or `send`) and persistent recent broadcast history with 1-tap Load, Resend, and inline 2-step Clear confirmation.

### Changed
- **M3E Header & Performance**: Aligned `.header` and `.card-icon-wrap` with `passable-room-card`, added `shouldUpdate()` state diffing to prevent typing lag, and enabled `preview: true` in `window.customCards`.

## [1.2.0] - 2026-12-02

### Changed
- **M3E Checkboxes**: Upgraded `.checkbox` to 18x18px with 2px radius, 2px `--m3-outline` border when unchecked, `--m3-primary` fill with `--m3-on-primary` check when checked, and a 40x40px circular state layer.
- **M3E Connected Button Group**: Upgraded target speaker segmented control to transparent outer track with 2px gap, 8px inner corners, 9999px outer end-caps, and pill active morph.
- **M3 Outlined Fields**: Upgraded `<textarea>` and `<select>` to M3 Outlined style (transparent background, 1px `--m3-outline` border, 4px radius, 44px+ touch target).
- **Ripples & Touch Targets**: Added `<ha-ripple>` to interactive buttons and list rows with `position: relative; overflow: hidden;` and 40–44px+ touch targets with mobile-safe ellipsis truncation.

## [1.1.0] - 2026-12-01

### Changed
- **Material 3 Expressive (M3E) Design Overhaul**: Adopted full M3E `--m3-*` surface hierarchy, accent roles, shape scale, spring motion curves, `:focus-visible` focus rings, and `@media (prefers-reduced-motion: reduce)` support.
- **Tonal Surfaces & Controls**: Upgraded inputs, chime selector, speaker/notification lists (`--m3-surface` / `--m3-surface-highest`), connected `Intelligent` / `Whole House` button group (outer pill + expressive inner press morph), and pill Broadcast CTA with press morph.
- **Resilient Lit Extraction & Grid Options**: Upgraded to 4-element Lit prototype extraction and added `getCardSize()` + `getGridOptions()` for Home Assistant Sections view compatibility.

## [1.0.1] - 2026-10-02

### Changed
- **Design System Alignment**: Rebuilt header into standard horizontal split layout with `.header`, `.header-left`, `<ha-icon icon="mdi:bullhorn">`, 24px title, subtitle, and bottom divider line (`border-bottom: 1px solid var(--divider-color)`).
- **Local LitElement Extraction**: Upgraded runtime from unpkg LitElement 2.4 to local Home Assistant prototype extraction (`hui-entities-card`), removing all external network dependencies.
- **Visual Lovelace Editor**: Implemented and registered `PassableHomeBroadcastCardEditor` with static `getConfigElement()`.
- **Element Registration**: Registered `passable-home-broadcast-card` custom element alongside legacy `broadcast-panel` alias.
- **Registry Metadata**: Standardized `window.customCards` configuration with `documentationURL`.

## [1.0.0] - 2026-09-10

### Added
- Initial release of Passable Home Broadcast Card (broadcast-panel).
