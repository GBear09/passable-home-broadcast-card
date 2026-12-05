# Passable Home Broadcast Card

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://github.com/hacs/default)
[![version](https://img.shields.io/github/v/release/GBear09/passable-home-broadcast-card?include_prereleases&sort=date)](https://github.com/GBear09/passable-home-broadcast-card/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A **Material 3 Expressive (M3E)** Home Assistant Lovelace custom card for whole-home announcements and multi-room broadcasts. Built with local Home Assistant `LitElement` extraction, it includes a full Visual UI Editor, **4 layout modes** (`full`, `compact`, `bar`, `tile`), script field auto-discovery, configurable notification targets, volume control, quick message presets, and a built-in M3E popup dialog with recent broadcast history.

---

## ✨ Features

- 🎨 **Material 3 Expressive Design**: Uses `--md-sys-color-surface-container*`, `--md-sys-motion-expressive*` spring curves, M3 shape morphing, `<ha-ripple>`, `:focus-visible` focus rings, and `prefers-reduced-motion` support.
- 🧩 **4 Responsive Layout Modes**:
  - `full`: Full inline composer card with M3E header, message box, chime & volume controls, speaker picker, notification targets, and primary CTA.
  - `compact`: Compact card with routing summary header, inline quick-compose pill bar, optional preset chips, and a 1-tap trigger for the full M3E popup.
  - `bar`: Ultra-slim single-row announcement bar for wall dashboards and headers, with popup options trigger.
  - `tile`: Auto-scaling `1:1` Bento square tile with live routing readout and a connected M3E 2-button dock (`Announce` + `Smart / All` toggle).
- 🛠️ **Full Visual UI Editor**: No-code configuration via Home Assistant's card editor using native `<ha-selector>` pickers (script, icon, label, multi-entity speakers), toggles, presets builder, and notification recipient editor.
- 🔊 **M3E Audio Controls**: Auto-discovers chimes from your script's `fields.chime` selector (with `chimes` override) and includes an M3E announcement volume slider (`0–100%`).
- 🧠 **Intelligent Speaker Routing**: Connected M3E button group for **Intelligent** vs **Whole House**, plus individual speaker selection rendered as M3 Filter Chips (`chips`) or Checkbox List (`list`), with `exclude_speakers` and `hide_ma_duplicates` (`*_ma`) filtering.
- 📲 **Configurable Notification Targets**: Auto-discovers `notify_target` options from your script or lets you define custom recipients (`notify_targets`).
- ⚡ **Quick Message Presets & Recent History**: One-tap preset chips (`fill` or immediate `send`) and a persistent Recent Broadcasts tab in the M3E popup for 1-tap Load or Resend.

---

## 📦 Installation via HACS

1. In Home Assistant, open **HACS** from the sidebar.
2. Click the three dots (top right) and select **Custom repositories**.
3. Paste the repository URL:
   ```text
   https://github.com/GBear09/passable-home-broadcast-card
   ```
4. Set **Type / Category** to **Dashboard**.
5. Click **Add**, find **Passable Home Broadcast Card** in HACS, and click **Download**.
6. Refresh your browser dashboard.

---

## 🚀 Usage & YAML Configuration

You can configure everything in the **Visual UI Editor**, or use YAML directly:

### Full Card (Default)

```yaml
type: custom:passable-home-broadcast-card
title: Home Broadcast
subtitle: Multi-Room Audio Announcement
layout: full
speaker_style: chips
script: script.intelligent_announcement
default_volume: 0.25
```

### Compact Layout (Quick Bar + Popup)

```yaml
type: custom:passable-home-broadcast-card
layout: compact
title: Broadcast
quick_messages:
  - label: Dinner
    icon: mdi:silverware-fork-knife
    message: Dinner is ready!
    chime: bells
  - label: Bedtime
    icon: mdi:bed
    message: Time to get ready for bed.
preset_action: fill
```

### Slim Bar Layout

```yaml
type: custom:passable-home-broadcast-card
layout: bar
placeholder: Announce to the house...
hide_ma_duplicates: true
```

### Bento Square Tile Layout

```yaml
type: custom:passable-home-broadcast-card
layout: tile
title: Announce
speaker_label: broadcast_speakers
```

### Custom Notification Targets

```yaml
type: custom:passable-home-broadcast-card
notify_targets:
  - id: myles
    name: Myles
    icon: mdi:account
  - id: megan
    name: Megan
    icon: mdi:account
```

---

## ⚙️ Configuration Options

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `type` | string | **Required** | `custom:passable-home-broadcast-card` |
| `layout` | string | `full` | Card layout: `full`, `compact`, `bar`, or `tile`. |
| `speaker_style` | string | `chips` | Picker style for speakers & notifications: `chips` or `list`. |
| `title` | string | `Home Broadcast` | Card title. |
| `subtitle` | string | `Multi-Room Audio Announcement` | Card subtitle (`full` layout). |
| `icon` | string | `mdi:bullhorn` | Header/tile icon. |
| `placeholder` | string | `Type your announcement...` | Placeholder text for the message input. |
| `script` | string | `script.intelligent_announcement` | Script entity ID to call on send. |
| `chime` | string | `chord` | Default selected chime sound. |
| `chimes` | list | *auto* | Optional list of chime identifiers (auto-detected from script if omitted). |
| `default_volume` | number | `0.25` | Default announcement volume (`0` to `1`). |
| `default_mode` | string | `intelligent` | Initial speaker mode: `intelligent` or `all`. |
| `speakers` | list | *optional* | Explicit list of `media_player` entity IDs. |
| `speaker_label` | string | *optional* | Filter `media_player` entities by HA label. |
| `exclude_speakers` | list | *optional* | List of `media_player` entity IDs to exclude. |
| `hide_ma_duplicates` | boolean | `false` | Hide `media_player.*_ma` Music Assistant duplicates. |
| `notify_targets` | list | *auto* | List of `{ id, name, icon }` notification recipients (auto-detected from script if omitted). |
| `show_header` | boolean | `true` | Show header in `full` layout. |
| `show_chime` | boolean | `true` | Show chime selector. |
| `show_volume` | boolean | `true` | Show volume slider and pass `volume` to script. |
| `show_speakers` | boolean | `true` | Show target speaker controls. |
| `show_notifications` | boolean | `true` | Show notification recipient controls. |
| `show_notify_all` | boolean | `true` | Show the `All` notification shortcut. |
| `show_presets` | boolean | `true` | Show `quick_messages` preset chips. |
| `quick_messages` | list | `[]` | Array of `{ label, message, icon?, chime? }` quick presets. |
| `preset_action` | string | `fill` | Preset tap action: `fill` or `send`. |
| `show_history` | boolean | `true` | Show the Recent Broadcasts tab in the M3E popup. |
| `close_on_send` | boolean | `true` | Closes built-in popup (or fires `browser_mod.close_popup`) 1.5s after send. |

---

## 🛠️ Script Integration

By default, the card calls your script (`script.intelligent_announcement`) with:

```json
{
  "message": "Dinner is ready!",
  "chime": "chord",
  "force_include_speakers": ["media_player.kitchen", "media_player.living_room"],
  "notify_target": "all",
  "volume": 0.25
}
```

- When **Intelligent** mode is active, `force_include_speakers` is passed as `[]`.
- When specific speakers or **Whole House** are selected, `force_include_speakers` contains the selected entity IDs.
- `notify_target` is `"none"`, `"all"`, a single target `id`, or comma-separated target IDs for partial multi-selection.

---

## 📄 License

Distributed under the MIT License. See [`LICENSE`](LICENSE) for more information.
