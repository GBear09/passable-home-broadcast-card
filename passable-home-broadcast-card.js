const CARD_VERSION = "1.2.0";

const LitElement = Object.getPrototypeOf(
  customElements.get("ha-panel-lovelace") ||
    customElements.get("hui-entities-card") ||
    customElements.get("hui-masonry-view") ||
    customElements.get("hc-main")
);
const html = LitElement.prototype.html;
const css = LitElement.prototype.css;

console.info(
  `%c PASSABLE-HOME-BROADCAST-CARD %c v${CARD_VERSION} IS LOADED `,
  "color: white; background: #0284c7; font-weight: bold; padding: 2px 6px; border-radius: 4px 0 0 4px;",
  "color: #0284c7; background: #e0f2fe; font-weight: bold; padding: 2px 6px; border-radius: 0 4px 4px 0;"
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

  static getConfigElement() {
    return document.createElement("passable-home-broadcast-card-editor");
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

  getCardSize() {
    return 6;
  }

  getGridOptions() {
    return {
      columns: 12,
      min_columns: 6,
      rows: "auto",
      min_rows: 2,
    };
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
        <div class="header">
          <div class="header-left">
            <h1 class="title">
              <ha-icon icon="mdi:bullhorn" style="margin-right: 8px; color: var(--primary-color);"></ha-icon>
              ${this.config.title || "Home Broadcast"}
            </h1>
            <p class="subtitle">${this.config.subtitle || "Multi-Room Audio Announcement"}</p>
          </div>
        </div>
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
          <div class="segmented-control" role="group" aria-label="Target Speakers Mode">
            <button
              type="button"
              class="segment-btn ${isIntelligent ? "active" : ""}"
              @click="${() => {
                this._forceAll = false;
                this._selectedSpeakers = [];
              }}"
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:brain"></ha-icon> <span>Intelligent</span>
            </button>
            <button
              type="button"
              class="segment-btn ${this._forceAll ? "active" : ""}"
              @click="${this._toggleAll}"
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:home-group"></ha-icon>
              <span>Whole House</span>
            </button>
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
                      <ha-ripple></ha-ripple>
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
              <ha-ripple></ha-ripple>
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
              <ha-ripple></ha-ripple>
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
              <ha-ripple></ha-ripple>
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
            <ha-ripple></ha-ripple>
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
        font-family: var(--ha-font-family-body, var(--font-family, inherit));

        /* Material 3 Expressive Surface Hierarchy (Nerwyn Material You v5 + HA fallbacks) */
        --m3-surface-low: var(--md-sys-color-surface-container-low, var(--card-background-color, #fff));
        --m3-surface: var(--md-sys-color-surface-container, rgba(128, 128, 128, 0.08));
        --m3-surface-high: var(--md-sys-color-surface-container-high, rgba(128, 128, 128, 0.12));
        --m3-surface-highest: var(--md-sys-color-surface-container-highest, rgba(128, 128, 128, 0.16));
        --m3-on-surface: var(--md-sys-color-on-surface, var(--primary-text-color));
        --m3-on-surface-variant: var(--md-sys-color-on-surface-variant, var(--secondary-text-color));
        --m3-outline: var(--md-sys-color-outline, var(--secondary-text-color, #79747e));
        --m3-outline-variant: var(--md-sys-color-outline-variant, var(--divider-color, rgba(128, 128, 128, 0.22)));

        /* Material 3 Accent Roles */
        --m3-primary: var(--md-sys-color-primary, var(--primary-color, #03a9f4));
        --m3-on-primary: var(--md-sys-color-on-primary, var(--text-primary-color, #fff));
        --m3-primary-container: var(--md-sys-color-primary-container, color-mix(in srgb, var(--m3-primary) 18%, transparent));
        --m3-on-primary-container: var(--md-sys-color-on-primary-container, var(--m3-primary));
        --m3-secondary-container: var(--md-sys-color-secondary-container, color-mix(in srgb, var(--m3-primary) 14%, var(--m3-surface-high)));
        --m3-on-secondary-container: var(--md-sys-color-on-secondary-container, var(--m3-on-surface));
        --m3-tertiary: var(--md-sys-color-tertiary, #9333ea);
        --m3-tertiary-container: var(--md-sys-color-tertiary-container, color-mix(in srgb, var(--m3-tertiary) 18%, transparent));
        --m3-on-tertiary-container: var(--md-sys-color-on-tertiary-container, var(--m3-tertiary));
        --m3-error: var(--md-sys-color-error, var(--error-color, #dc2626));
        --m3-error-container: var(--md-sys-color-error-container, color-mix(in srgb, var(--m3-error) 18%, transparent));
        --m3-on-error-container: var(--md-sys-color-on-error-container, var(--m3-error));

        /* Harmonized Semantic Colors */
        --m3-good: var(--success-color, #16a34a);
        --m3-warn: var(--warning-color, #d97706);
        --m3-danger: var(--error-color, #dc2626);
        --m3-info: var(--info-color, #0284c7);

        /* Material 3 Expressive Shape Scale */
        --m3-radius-card: var(--ha-card-border-radius, var(--md-sys-shape-corner-extra-large, 28px));
        --m3-radius-inner: clamp(16px, calc(var(--ha-card-border-radius, 28px) - 8px), 20px);
        --m3-radius-lg: var(--md-sys-shape-corner-large, 16px);
        --m3-radius-md: var(--md-sys-shape-corner-medium, 12px);
        --m3-radius-sm: var(--md-sys-shape-corner-small, 8px);
        --m3-radius-full: var(--md-sys-shape-corner-full, 9999px);

        /* Material 3 Expressive Spring Motion */
        --m3-spatial-fast: var(--md-sys-motion-expressive-spatial-fast, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
        --m3-spatial-default: var(--md-sys-motion-expressive-spatial-default, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
        --m3-effects-fast: var(--md-sys-motion-expressive-effects-fast, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
        --m3-effects-default: var(--md-sys-motion-expressive-effects-default, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));

        /* State Layers & Focus */
        --m3-state-hover: color-mix(in srgb, var(--m3-on-surface) 8%, transparent);
        --m3-state-press: color-mix(in srgb, var(--m3-on-surface) 12%, transparent);
        --m3-focus-ring: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--m3-primary)));
      }

      button:focus-visible,
      textarea:focus-visible,
      select:focus-visible,
      .list-row:focus-visible {
        outline: var(--m3-focus-ring);
        outline-offset: 2px;
      }

      ha-card,
      .card-root {
        box-sizing: border-box;
        padding: 16px;
        border-radius: var(--m3-radius-card);
        background: var(--ha-card-background, var(--m3-surface-low));
        box-shadow: var(--ha-card-box-shadow, var(--md-sys-elevation-level1, 0 2px 4px rgba(0, 0, 0, 0.1)));
        overflow: hidden;
        color: var(--m3-on-surface);
      }

      .header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        border-bottom: 1px solid var(--m3-outline-variant);
        padding-bottom: 14px;
        margin-bottom: 16px;
      }
      .header-left {
        display: flex;
        flex-direction: column;
      }
      .title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-emphasized-headline-small-size, 22px);
        font-weight: var(--md-sys-typescale-emphasized-headline-small-weight, 600);
        line-height: var(--md-sys-typescale-headline-small-line-height, 28px);
        letter-spacing: var(--md-sys-typescale-headline-small-tracking, -0.01em);
        margin: 0;
        display: flex;
        align-items: center;
        color: var(--m3-on-surface);
      }
      .subtitle {
        color: var(--m3-on-surface-variant);
        font-size: var(--md-sys-typescale-body-medium-size, 14px);
        line-height: var(--md-sys-typescale-body-medium-line-height, 20px);
        margin: 4px 0 0;
      }

      .card-content {
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
        color: var(--m3-on-surface);
      }

      .section-label {
        font-size: var(--md-sys-typescale-label-medium-size, 12px);
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--m3-on-surface-variant);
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
        border-radius: 4px;
        background: transparent;
        border: 1px solid var(--md-sys-color-outline, var(--m3-outline));
        color: var(--m3-on-surface);
        font-size: 15px;
        transition: border-color var(--m3-effects-fast), box-shadow var(--m3-effects-fast);
      }

      .modern-input::placeholder {
        color: var(--m3-on-surface-variant);
        opacity: 0.8;
      }

      .modern-input:focus {
        border-color: var(--m3-primary);
        box-shadow: 0 0 0 1px var(--m3-primary);
        outline: none;
      }

      .controls-row {
        display: flex;
        gap: 12px;
      }

      .select-wrapper {
        position: relative;
        flex: 1;
        min-width: 0;
      }

      .modern-select {
        width: 100%;
        min-height: 44px;
        box-sizing: border-box;
        appearance: none;
        background: transparent;
        border: 1px solid var(--md-sys-color-outline, var(--m3-outline));
        padding: 10px 38px 10px 14px;
        border-radius: 4px;
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 15px;
        cursor: pointer;
        transition: border-color var(--m3-effects-fast), box-shadow var(--m3-effects-fast);
      }

      .modern-select:focus {
        border-color: var(--m3-primary);
        box-shadow: 0 0 0 1px var(--m3-primary);
        outline: none;
      }

      .select-icon {
        position: absolute;
        right: 12px;
        top: 50%;
        transform: translateY(-50%);
        pointer-events: none;
        color: var(--m3-on-surface-variant);
      }

      /* Connected M3E Button Group */
      .segmented-control {
        display: flex;
        background: transparent;
        border: none;
        padding: 0;
        border-radius: 0;
        gap: 2px;
        width: 100%;
        box-sizing: border-box;
      }

      .segment-btn {
        position: relative;
        overflow: hidden;
        flex: 1;
        min-width: 0;
        min-height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 10px 12px;
        border: none;
        background: var(--m3-surface-high);
        border-radius: 8px;
        cursor: pointer;
        font-family: inherit;
        font-weight: 600;
        font-size: var(--md-sys-typescale-label-large-size, 14px);
        color: var(--m3-on-surface-variant);
        transition: background var(--m3-effects-default), color var(--m3-effects-fast), border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast);
      }

      .segment-btn:first-child {
        border-top-left-radius: 9999px;
        border-bottom-left-radius: 9999px;
      }

      .segment-btn:last-child {
        border-top-right-radius: 9999px;
        border-bottom-right-radius: 9999px;
      }

      .segment-btn:hover:not(.active) {
        background: color-mix(in srgb, var(--m3-on-surface) 8%, var(--m3-surface-high));
        color: var(--m3-on-surface);
      }

      .segment-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.97);
      }

      .segment-btn.active {
        background: var(--m3-secondary-container);
        color: var(--m3-on-secondary-container);
        border-radius: 9999px;
        box-shadow: var(--md-sys-elevation-level1, 0 1px 4px rgba(0, 0, 0, 0.12));
      }

      .list-container {
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        border-radius: var(--m3-radius-inner);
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
        color: var(--m3-on-surface-variant);
        font-size: 14px;
      }

      .list-row {
        position: relative;
        overflow: hidden;
        min-height: 44px;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;
        border-radius: var(--m3-radius-md);
        cursor: pointer;
        transition: background-color var(--m3-effects-fast), transform var(--m3-spatial-fast);
      }

      .list-row:hover {
        background: var(--m3-state-hover);
      }

      .list-row:active {
        background: var(--m3-state-press);
        transform: scale(0.99);
      }

      .row-info {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        flex: 1;
        font-weight: 500;
        font-size: 14px;
        color: var(--m3-on-surface);
      }

      .row-info span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .row-info ha-icon {
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: 20px;
        flex-shrink: 0;
      }

      /* M3E Checkbox */
      .checkbox {
        position: relative;
        flex-shrink: 0;
        width: 18px;
        height: 18px;
        box-sizing: border-box;
        border: 2px solid var(--m3-outline);
        border-radius: 2px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background var(--m3-effects-fast), border-color var(--m3-effects-fast), transform var(--m3-spatial-fast);
      }

      .checkbox::before {
        content: "";
        position: absolute;
        top: 50%;
        left: 50%;
        width: 40px;
        height: 40px;
        border-radius: 50%;
        transform: translate(-50%, -50%);
        background: transparent;
        pointer-events: none;
        transition: background var(--m3-effects-fast);
      }

      .list-row:hover .checkbox::before {
        background: var(--m3-state-hover);
      }

      .list-row:hover .checkbox.checked::before {
        background: color-mix(in srgb, var(--m3-primary) 12%, transparent);
      }

      .list-row:active .checkbox::before {
        background: var(--m3-state-press);
      }

      .checkbox.checked {
        background: var(--m3-primary);
        border-color: var(--m3-primary);
      }

      .checkbox ha-icon {
        --mdc-icon-size: 14px;
        color: var(--m3-on-primary);
      }

      .broadcast-btn {
        position: relative;
        overflow: hidden;
        min-height: 44px;
        background: var(--m3-primary);
        color: var(--m3-on-primary);
        border: none;
        padding: 14px 20px;
        border-radius: var(--m3-radius-full);
        font-family: inherit;
        font-size: var(--md-sys-typescale-title-medium-size, 16px);
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        margin-top: 4px;
        box-shadow: var(--md-sys-elevation-level1, 0 2px 6px rgba(0, 0, 0, 0.14));
        transition: background var(--m3-effects-fast), filter var(--m3-effects-fast), border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast);
      }

      .broadcast-btn:hover:not(:disabled) {
        filter: brightness(1.06);
      }

      .broadcast-btn:active:not(:disabled) {
        border-radius: var(--m3-radius-md);
        transform: scale(0.97);
      }

      .broadcast-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
        box-shadow: none;
      }

      .broadcast-btn.sent {
        background: var(--m3-good);
        color: var(--m3-on-primary);
      }

      @keyframes spin {
        100% {
          transform: rotate(360deg);
        }
      }

      .spin {
        animation: spin 1s linear infinite;
      }

      @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
      }
    `;
  }
}

class PassableHomeBroadcastCardEditor extends LitElement {
  static get properties() {
    return {
      hass: { type: Object },
      _config: { type: Object },
    };
  }

  setConfig(config) {
    this._config = { ...config };
  }

  _valueChanged(ev) {
    if (!this._config || !this.hass) return;
    const target = ev.target;
    const configValue = target.configValue;
    const value = ev.detail && ev.detail.value !== undefined ? ev.detail.value : target.value;
    if (!configValue) return;
    this._config = {
      ...this._config,
      [configValue]: value,
    };
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: this._config },
        bubbles: true,
        composed: true,
      })
    );
  }

  render() {
    if (!this.hass || !this._config) return html``;
    return html`
      <div class="editor-container">
        <ha-textfield
          label="Title"
          .value=${this._config.title || ""}
          .configValue=${"title"}
          @input=${this._valueChanged}
        ></ha-textfield>
        <ha-textfield
          label="Subtitle"
          .value=${this._config.subtitle || ""}
          .configValue=${"subtitle"}
          @input=${this._valueChanged}
        ></ha-textfield>
      </div>
    `;
  }

  static get styles() {
    return css`
      .editor-container {
        padding: 12px 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
        color: var(--md-sys-color-on-surface, var(--primary-text-color));
        font-family: var(--ha-font-family-body, var(--font-family, inherit));
      }
      ha-textfield {
        width: 100%;
      }
    `;
  }
}

if (!customElements.get("passable-home-broadcast-card-editor")) {
  customElements.define(
    "passable-home-broadcast-card-editor",
    PassableHomeBroadcastCardEditor
  );
}
if (!customElements.get("broadcast-panel-editor")) {
  class LegacyBroadcastPanelEditor extends PassableHomeBroadcastCardEditor {}
  customElements.define("broadcast-panel-editor", LegacyBroadcastPanelEditor);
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
