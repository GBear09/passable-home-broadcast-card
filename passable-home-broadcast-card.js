import {
  LitElement,
  html,
  css,
} from "https://unpkg.com/lit-element@2.4.0/lit-element.js?module";

const CARD_VERSION = "1.0.0";

console.info(
  `%c PASSABLE-HOME-BROADCAST-CARD %c v${CARD_VERSION} `,
  "color: white; background: #3b82f6; font-weight: bold; border-radius: 3px 0 0 3px;",
  "color: white; background: #10b981; font-weight: bold; border-radius: 0 3px 3px 0;"
);

const DEFAULT_CHIMES = [
  "chord",
  "bad_dum_tss",
  "bells",
  "bells_2",
  "bright",
  "chirp",
  "choir",
  "classical",
  "crickets",
  "ding_dong",
  "drumroll",
  "dun_dun_dun",
  "error",
  "fanfare",
  "glockenspiel",
  "graceful",
  "hail",
  "knock",
  "knocking",
  "marimba",
  "mario_coin",
  "microphone_tap",
  "sad_trombone",
  "shimmer",
  "shredder",
  "soft",
  "sonar",
  "success",
  "suspense",
  "tada",
  "toast",
  "twenty_four",
  "whistle",
];

class PassableHomeBroadcastCard extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
      _message: { state: true },
      _chime: { state: true },
      _selectedSpeakers: { state: true },
      _forceAll: { state: true },
      _notifyList: { state: true },
      _sending: { state: true },
      _sent: { state: true },
    };
  }

  constructor() {
    super();
    this._message = "";
    this._chime = "chord";
    this._selectedSpeakers = [];
    this._forceAll = false;
    this._notifyList = [];
    this._sending = false;
    this._sent = false;
  }

  setConfig(config) {
    this.config = {
      script: "script.intelligent_announcement",
      chime: "chord",
      ...config,
    };
    if (!this._chime && this.config.chime) {
      this._chime = this.config.chime;
    }
  }

  getSpeakers() {
    if (!this.hass || !this.hass.states) return [];

    let speakers = [];

    if (this.config.speakers && Array.isArray(this.config.speakers)) {
      speakers = this.config.speakers
        .map((id) => this.hass.states[id])
        .filter(Boolean);
    } else if (this.config.speaker_label && this.hass.entities) {
      const labelRaw = this.config.speaker_label;
      const labelSlug = labelRaw.toLowerCase();
      const foundIds = Object.keys(this.hass.entities).filter((eid) => {
        const entry = this.hass.entities[eid];
        if (!entry.labels) return false;
        return (
          entry.labels.includes(labelRaw) || entry.labels.includes(labelSlug)
        );
      });
      speakers = foundIds.map((id) => this.hass.states[id]).filter(Boolean);
    } else {
      speakers = Object.values(this.hass.states).filter((entity) =>
        entity.entity_id.startsWith("media_player.")
      );
    }

    return speakers.sort((a, b) => {
      const nameA = a.attributes?.friendly_name || a.entity_id;
      const nameB = b.attributes?.friendly_name || b.entity_id;
      return nameA.localeCompare(nameB);
    });
  }

  _toggleSpeaker(id) {
    if (this._selectedSpeakers.includes(id)) {
      this._selectedSpeakers = this._selectedSpeakers.filter((s) => s !== id);
    } else {
      this._selectedSpeakers = [...this._selectedSpeakers, id];
    }
    this._forceAll = false;
  }

  _toggleAll() {
    if (this._forceAll) {
      this._forceAll = false;
      this._selectedSpeakers = [];
    } else {
      this._forceAll = true;
      this._selectedSpeakers = this.getSpeakers().map((s) => s.entity_id);
    }
  }

  _toggleNotify(person) {
    if (person === "all") {
      if (this._notifyList.length === 2) {
        this._notifyList = [];
      } else {
        this._notifyList = ["myles", "megan"];
      }
    } else {
      if (this._notifyList.includes(person)) {
        this._notifyList = this._notifyList.filter((p) => p !== person);
      } else {
        this._notifyList = [...this._notifyList, person];
      }
    }
  }

  async _sendBroadcast() {
    if (!this._message || this._sending) return;

    this._sending = true;

    let notifyTarget = "none";
    const hasMyles = this._notifyList.includes("myles");
    const hasMegan = this._notifyList.includes("megan");

    if (hasMyles && hasMegan) {
      notifyTarget = "all";
    } else if (hasMyles) {
      notifyTarget = "myles";
    } else if (hasMegan) {
      notifyTarget = "megan";
    }

    try {
      const rawScript = this.config.script || "script.intelligent_announcement";
      const scriptName = rawScript.startsWith("script.")
        ? rawScript.slice(7)
        : rawScript;

      await this.hass.callService("script", scriptName, {
        message: this._message,
        chime: this._chime,
        force_include_speakers: this._selectedSpeakers,
        notify_target: notifyTarget,
      });

      this._sending = false;
      this._sent = true;

      setTimeout(() => {
        this._sent = false;
        this._message = "";
        if (this.config.close_on_send !== false) {
          this.fire("browser_mod.close_popup");
        }
      }, 1500);
    } catch (err) {
      console.error("Broadcast failed:", err);
      this._sending = false;
    }
  }

  _formatChimeLabel(opt) {
    return opt
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }

  fire(type, detail, options) {
    options = options || {};
    detail = detail === null || detail === undefined ? {} : detail;
    const event = new Event(type, {
      bubbles: options.bubbles === undefined ? true : options.bubbles,
      cancelable: Boolean(options.cancelable),
      composed: options.composed === undefined ? true : options.composed,
    });
    event.detail = detail;
    this.dispatchEvent(event);
    return event;
  }

  render() {
    const speakers = this.getSpeakers();
    const isIntelligent =
      this._selectedSpeakers.length === 0 && !this._forceAll;

    const isAllNotify =
      this._notifyList.includes("myles") && this._notifyList.includes("megan");

    const chimeList = this.config.chimes || DEFAULT_CHIMES;

    return html`
      <ha-card class="card-root">
        ${this.config.title
          ? html`<h1 class="card-header">${this.config.title}</h1>`
          : ""}
        <div class="card-content">
          <!-- Announcement Message -->
          <div class="section-label">Announcement Message</div>
          <div class="input-container">
            <textarea
              class="modern-input"
              rows="3"
              placeholder="Type your announcement..."
              .value="${this._message}"
              @input="${(e) => (this._message = e.target.value)}"
            ></textarea>
          </div>

          <!-- Chime Sound -->
          <div class="section-label">Chime Sound</div>
          <div class="controls-row">
            <div class="select-wrapper">
              <select
                class="modern-select"
                .value="${this._chime}"
                @change="${(e) => (this._chime = e.target.value)}"
              >
                ${chimeList.map(
                  (opt) =>
                    html`<option value="${opt}">
                      ${this._formatChimeLabel(opt)}
                    </option>`
                )}
              </select>
              <ha-icon icon="mdi:chevron-down" class="select-icon"></ha-icon>
            </div>
          </div>

          <!-- Target Speakers -->
          <div class="section-label">Target Speakers</div>
          <div class="segmented-control">
            <div
              class="segment-btn ${isIntelligent ? "active" : ""}"
              @click="${() => {
                this._forceAll = false;
                this._selectedSpeakers = [];
              }}"
            >
              <ha-icon icon="mdi:brain"></ha-icon> <span>Intelligent</span>
            </div>
            <div
              class="segment-btn ${this._forceAll ? "active" : ""}"
              @click="${this._toggleAll}"
            >
              <ha-icon icon="mdi:home-group"></ha-icon>
              <span>Whole House</span>
            </div>
          </div>

          <div class="list-container speaker-list">
            ${speakers.length === 0
              ? html`<div class="empty-list">No speakers found</div>`
              : speakers.map((speaker) => {
                  const isChecked = this._selectedSpeakers.includes(
                    speaker.entity_id
                  );
                  return html`
                    <div
                      class="list-row"
                      @click="${() => this._toggleSpeaker(speaker.entity_id)}"
                    >
                      <div class="row-info">
                        <ha-icon
                          icon="${speaker.attributes.icon || "mdi:speaker"}"
                        ></ha-icon>
                        <span
                          >${speaker.attributes.friendly_name ||
                          speaker.entity_id}</span
                        >
                      </div>
                      <div class="checkbox ${isChecked ? "checked" : ""}">
                        ${isChecked
                          ? html`<ha-icon icon="mdi:check"></ha-icon>`
                          : ""}
                      </div>
                    </div>
                  `;
                })}
          </div>

          <!-- Notifications -->
          <div class="section-label">Notifications</div>
          <div class="list-container">
            <div class="list-row" @click="${() => this._toggleNotify("all")}">
              <div class="row-info">
                <ha-icon icon="mdi:account-group"></ha-icon>
                <span>All</span>
              </div>
              <div class="checkbox ${isAllNotify ? "checked" : ""}">
                ${isAllNotify
                  ? html`<ha-icon icon="mdi:check"></ha-icon>`
                  : ""}
              </div>
            </div>
            <div class="list-row" @click="${() => this._toggleNotify("myles")}">
              <div class="row-info">
                <ha-icon icon="mdi:account"></ha-icon>
                <span>Myles</span>
              </div>
              <div
                class="checkbox ${this._notifyList.includes("myles")
                  ? "checked"
                  : ""}"
              >
                ${this._notifyList.includes("myles")
                  ? html`<ha-icon icon="mdi:check"></ha-icon>`
                  : ""}
              </div>
            </div>
            <div class="list-row" @click="${() => this._toggleNotify("megan")}">
              <div class="row-info">
                <ha-icon icon="mdi:account"></ha-icon>
                <span>Megan</span>
              </div>
              <div
                class="checkbox ${this._notifyList.includes("megan")
                  ? "checked"
                  : ""}"
              >
                ${this._notifyList.includes("megan")
                  ? html`<ha-icon icon="mdi:check"></ha-icon>`
                  : ""}
              </div>
            </div>
          </div>

          <!-- Dynamic Broadcast Button -->
          <button
            class="broadcast-btn ${this._sent ? "sent" : ""}"
            @click="${this._sendBroadcast}"
            ?disabled="${!this._message || this._sending}"
          >
            ${this._sending
              ? html`<ha-icon icon="mdi:loading" class="spin"></ha-icon>
                  Sending...`
              : this._sent
              ? html`<ha-icon icon="mdi:check"></ha-icon> Sent!`
              : html`<ha-icon icon="mdi:send"></ha-icon> Broadcast`}
          </button>
        </div>
      </ha-card>
    `;
  }

  static get styles() {
    return css`
      :host {
        display: block;
        --radius: var(--ha-card-border-radius, 12px);
        --primary: var(--primary-color, #03a9f4);
        --bg-secondary: var(--secondary-background-color, #f0f2f5);
        --text-primary: var(--primary-text-color, #212121);
        --text-secondary: var(--secondary-text-color, #757575);
        --success: var(--success-color, #4caf50);
      }

      .card-root {
        box-sizing: border-box;
        padding: 16px;
        background: var(--ha-card-background, var(--card-background-color, #fff));
        border-radius: var(--radius);
        box-shadow: var(--ha-card-box-shadow, none);
        border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, rgba(0, 0, 0, 0.12)));
      }

      .card-header {
        font-size: 20px;
        font-weight: 600;
        margin: 0 0 12px 0;
        padding: 0;
        color: var(--text-primary);
      }

      .card-content {
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
        color: var(--text-primary);
      }

      .section-label {
        font-size: 13px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--text-secondary);
        margin-top: 4px;
        margin-left: 2px;
      }

      .input-container {
        width: 100%;
      }

      textarea.modern-input {
        resize: vertical;
        font-family: inherit;
        min-height: 80px;
      }

      .modern-input {
        width: 100%;
        box-sizing: border-box;
        padding: 12px 14px;
        border-radius: var(--radius);
        background: var(--bg-secondary);
        border: 2px solid transparent;
        color: var(--text-primary);
        font-size: 15px;
        outline: none;
        transition: border-color 0.2s, background-color 0.2s;
      }

      .modern-input:focus {
        border-color: var(--primary);
      }

      .controls-row {
        display: flex;
        gap: 12px;
      }

      .select-wrapper {
        position: relative;
        flex: 1;
      }

      .modern-select {
        width: 100%;
        appearance: none;
        background: var(--bg-secondary);
        border: 2px solid transparent;
        padding: 12px 14px;
        border-radius: var(--radius);
        color: var(--text-primary);
        font-size: 15px;
        outline: none;
        cursor: pointer;
        transition: border-color 0.2s;
      }

      .modern-select:focus {
        border-color: var(--primary);
      }

      .select-icon {
        position: absolute;
        right: 12px;
        top: 50%;
        transform: translateY(-50%);
        pointer-events: none;
        color: var(--text-secondary);
      }

      .segmented-control {
        display: flex;
        background: var(--bg-secondary);
        padding: 4px;
        border-radius: 50px;
        gap: 4px;
      }

      .segment-btn {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 10px;
        border-radius: 50px;
        cursor: pointer;
        font-weight: 500;
        font-size: 14px;
        color: var(--text-secondary);
        transition: all 0.2s;
      }

      .segment-btn.active {
        background: var(--card-background-color, #ffffff);
        color: var(--text-primary);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
      }

      .list-container {
        background: var(--bg-secondary);
        border-radius: var(--radius);
        padding: 6px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .speaker-list {
        max-height: 200px;
        overflow-y: auto;
      }

      .empty-list {
        padding: 12px;
        text-align: center;
        color: var(--text-secondary);
        font-size: 14px;
      }

      .list-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 12px;
        border-radius: 8px;
        cursor: pointer;
        transition: background-color 0.2s;
      }

      .list-row:hover {
        background: rgba(128, 128, 128, 0.12);
      }

      .row-info {
        display: flex;
        align-items: center;
        gap: 12px;
        font-weight: 500;
        font-size: 14px;
      }

      .row-info ha-icon {
        color: var(--text-secondary);
        --mdc-icon-size: 20px;
      }

      .checkbox {
        width: 22px;
        height: 22px;
        box-sizing: border-box;
        border: 2px solid var(--text-secondary);
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s;
      }

      .checkbox.checked {
        background: var(--primary);
        border-color: var(--primary);
      }

      .checkbox ha-icon {
        --mdc-icon-size: 16px;
        color: var(--text-primary-color, #ffffff);
      }

      .broadcast-btn {
        background: var(--primary);
        color: var(--text-primary-color, #ffffff);
        border: none;
        padding: 14px;
        border-radius: 50px;
        font-size: 16px;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        margin-top: 4px;
        transition: all 0.2s;
      }

      .broadcast-btn:hover:not(:disabled) {
        filter: brightness(1.08);
      }

      .broadcast-btn:active:not(:disabled) {
        transform: scale(0.99);
      }

      .broadcast-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      .broadcast-btn.sent {
        background: var(--success);
      }

      @keyframes spin {
        100% {
          transform: rotate(360deg);
        }
      }

      .spin {
        animation: spin 1s linear infinite;
      }
    `;
  }
}

if (!customElements.get("passable-home-broadcast-card")) {
  customElements.define(
    "passable-home-broadcast-card",
    PassableHomeBroadcastCard
  );
}

if (!customElements.get("broadcast-panel")) {
  class LegacyBroadcastPanel extends PassableHomeBroadcastCard {}
  customElements.define("broadcast-panel", LegacyBroadcastPanel);
}

window.customCards = window.customCards || [];
window.customCards.push({
  type: "passable-home-broadcast-card",
  name: "Passable Home Broadcast Card",
  preview: false,
  description:
    "Dynamic broadcast and announcement card for Home Assistant supporting intelligent multi-room speaker targeting and notifications.",
  documentationURL:
    "https://github.com/GBear09/passable-home-broadcast-card",
});
