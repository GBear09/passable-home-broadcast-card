# Changelog

All notable changes to **Passable Home Broadcast Card** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
