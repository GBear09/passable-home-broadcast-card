# Passable Home Broadcast Card

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://github.com/hacs/default)
[![version](https://img.shields.io/github/v/release/GBear09/passable-home-broadcast-card?include_prereleases&sort=date)](https://github.com/GBear09/passable-home-broadcast-card/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A modern, responsive, and feature-rich Home Assistant Lovelace custom card for whole-home announcements and multi-room broadcasts. Built with LitElement, it integrates seamlessly with your Home Assistant scripts (such as `Intelligent Announcement`) to dynamically target occupied rooms, select whole-house or specific speakers, choose customized chimes, and route mobile notifications.

---

## ✨ Features

- 🎙️ **Multi-Line Announcement Input**: Clean and responsive text area for broadcast messages.
- 🔔 **Chime Sound Selection**: Dropdown selector supporting standard and custom chimes (e.g. *Chord*, *Ding Dong*, *Fanfare*, *Glockenspiel*, *Tada*, *Whistle*, and more).
- 🧠 **Intelligent Speaker Routing**: Toggle between **Intelligent** (automatically targets occupied rooms via your Home Assistant presence logic) and **Whole House**.
- 🔊 **Targeted Speaker Selection**: Granularly pick individual media players / speakers directly from an interactive list.
- 📲 **Targeted Push Notifications**: Optionally send companion app notifications alongside the audio broadcast (e.g., *All*, *Myles*, *Megan*).
- ⚡ **Interactive Status Feedback**: Dynamic button states with loading spinner and success confirmation upon broadcast dispatch.
- 🪟 **Popup-Friendly**: Integrates smoothly with `browser_mod` popups with auto-close upon send (`close_on_send: true`).

---

## 📦 Installation via HACS

1. In Home Assistant, open **HACS** from the sidebar.
2. Click the three dots (top right) and select **Custom repositories**.
3. Paste the repository URL:
   ```text
   https://github.com/GBear09/passable-home-broadcast-card
   ```
4. Set **Type / Category** to **Dashboard** (or Plugin).
5. Click **Add**, find **Passable Home Broadcast Card** in HACS, and click **Download**.
6. Refresh your browser dashboard.

---

## 🚀 Usage & YAML Configuration

### Example: Standard Usage

```yaml
type: custom:passable-home-broadcast-card
title: Broadcast Announcement
script: script.intelligent_announcement
close_on_send: false
```

### Example: Browser Mod Popup Usage

```yaml
type: custom:bubble-card
card_type: button
name: Broadcast
icon: mdi:bullhorn
tap_action:
  action: fire-dom-event
  browser_mod:
    service: browser_mod.popup
    data:
      title: Make an Announcement
      content:
        type: custom:passable-home-broadcast-card
        script: script.intelligent_announcement
        close_on_send: true
```

### Example: Filtered Speakers by Entity List

```yaml
type: custom:passable-home-broadcast-card
title: Upstairs Broadcast
script: script.intelligent_announcement
speakers:
  - media_player.master_bedroom_speaker
  - media_player.office
  - media_player.playroom
```

### Example: Filtered Speakers by Label

```yaml
type: custom:passable-home-broadcast-card
speaker_label: broadcast_speakers
```

---

## ⚙️ Configuration Options

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `type` | string | **Required** | `custom:passable-home-broadcast-card` |
| `title` | string | *optional* | Card title displayed at the top. |
| `script` | string | `script.intelligent_announcement` | The script entity ID to call when broadcasting. |
| `speakers` | list | *optional* | Explicit list of `media_player` entity IDs to show. If omitted, all media players are listed. |
| `speaker_label` | string | *optional* | Filter media players by entity label (e.g. `broadcast_speakers`). |
| `chime` | string | `chord` | Default selected chime sound. |
| `chimes` | list | *optional* | Custom array of chime identifiers to display in the dropdown. |
| `close_on_send` | boolean | `true` | Fires `browser_mod.close_popup` 1.5s after successful broadcast. |

---

## 🛠️ Script Integration

By default, the card passes the following parameters to your script (`script.intelligent_announcement`):

```json
{
  "message": "Dinner is ready!",
  "chime": "chord",
  "force_include_speakers": ["media_player.kitchen", "media_player.living_room"],
  "notify_target": "all"
}
```

- When **Intelligent** mode is active, `force_include_speakers` is passed as `[]`, allowing your HA script to intelligently resolve occupied rooms.
- When specific speakers or **Whole House** are selected, `force_include_speakers` contains the selected entity IDs.
- `notify_target` is set to `"none"`, `"myles"`, `"megan"`, or `"all"`.

---

## 📄 License

Distributed under the MIT License. See [`LICENSE`](LICENSE) for more information.
