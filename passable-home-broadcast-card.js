/**
 * Passable Home Broadcast Card
 * Version: 2.0.0
 * GitHub: https://github.com/GBear09/passable-home-broadcast-card
 *
 * Dynamic Home Assistant Multi-Room Broadcast & Announcement Custom Card.
 * Supports Material 3 Expressive Full, Compact, Bar, and Tile layouts,
 * script field auto-discovery, configurable notification targets, quick
 * presets, broadcast history, and a full Visual UI Editor.
 */

const CARD_VERSION = "2.0.0";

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

const DEFAULT_NOTIFY_TARGETS = [
  { id: "myles", name: "Myles", icon: "mdi:account" },
  { id: "megan", name: "Megan", icon: "mdi:account" },
];

const VALID_LAYOUTS = ["full", "compact", "bar", "tile"];
const HISTORY_STORAGE_KEY = "passable_home_broadcast_history_v1";
const MAX_HISTORY_ITEMS = 10;
const nothingTemplate = html``;

function formatLabel(raw) {
  return String(raw || "")
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function formatHistoryTime(ts) {
  if (!Number.isFinite(ts)) return "";
  try {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return "Just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch (_e) {
    return "";
  }
}

class PassableHomeBroadcastCard extends LitElement {
  static get properties() {
    return {
      hass: {},
      config: {},
      _message: { state: true },
      _chime: { state: true },
      _volume: { state: true },
      _selectedSpeakers: { state: true },
      _forceAll: { state: true },
      _notifyList: { state: true },
      _sending: { state: true },
      _sent: { state: true },
      _modalOpen: { state: true },
      _modalClosing: { state: true },
      _modalTab: { state: true },
      _history: { state: true },
      _confirmClearHistory: { state: true },
      _toastMessage: { state: true },
      _toastVisible: { state: true },
    };
  }

  static getConfigElement() {
    return document.createElement("passable-home-broadcast-card-editor");
  }

  static getStubConfig(hass) {
    let defaultScript = "script.intelligent_announcement";
    if (hass?.states && !hass.states[defaultScript]) {
      const candidate = Object.keys(hass.states).find(
        (eid) => eid.startsWith("script.") && /announce|broadcast|tts/i.test(eid)
      );
      if (candidate) defaultScript = candidate;
    }
    return {
      type: "custom:passable-home-broadcast-card",
      title: "Home Broadcast",
      subtitle: "Multi-Room Audio Announcement",
      layout: "full",
      speaker_style: "chips",
      script: defaultScript,
      chime: "chord",
      default_volume: 0.25,
    };
  }

  constructor() {
    super();
    this._message = "";
    this._chime = "chord";
    this._volume = 0.25;
    this._selectedSpeakers = [];
    this._forceAll = false;
    this._notifyList = [];
    this._sending = false;
    this._sent = false;
    this._modalOpen = false;
    this._modalClosing = false;
    this._modalTab = "compose";
    this._modalOpenedAt = 0;
    this._history = this._loadHistory();
    this._confirmClearHistory = false;
    this._confirmClearTimer = null;
    this._toastMessage = "";
    this._toastVisible = false;
    this._toastTimer = null;
    this._sentResetTimer = null;
    this._closeModalTimer = null;
    this._swipeResetTimer = null;
    this._scrollLockedElements = null;
    this._scrollGuardOverlay = null;
    this._guardTouchY = 0;
    this._guardTouchX = 0;
    this._popupTouchStartY = undefined;
    this._popupTouchStartX = undefined;
    this._popupTouchCurrentY = undefined;
    this._popupTouchTarget = null;
    this._popupTouchDragging = false;
    this._popupTouchLockedHorizontal = false;
    this._initializedFromConfig = false;

    this._onOverlayWheel = this._onOverlayWheel.bind(this);
    this._onOverlayTouchStart = this._onOverlayTouchStart.bind(this);
    this._onOverlayTouchMove = this._onOverlayTouchMove.bind(this);
    this._handlePopupTouchStart = this._handlePopupTouchStart.bind(this);
    this._handlePopupTouchMove = this._handlePopupTouchMove.bind(this);
    this._handlePopupTouchEnd = this._handlePopupTouchEnd.bind(this);
    this._onKeyDown = (ev) => {
      if (ev.key === "Escape" && this._modalOpen) {
        this._closeModal();
      }
    };
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    const prevConfig = this.config;
    const rawLayout = String(config.layout || "full").toLowerCase();
    const layout = VALID_LAYOUTS.includes(rawLayout) ? rawLayout : "full";
    const speakerStyle = config.speaker_style === "list" ? "list" : "chips";
    const defaultMode = config.default_mode === "all" ? "all" : "intelligent";
    const presetAction = config.preset_action === "send" ? "send" : "fill";
    const rawVol = Number(config.default_volume);
    const defaultVolume = Number.isFinite(rawVol) ? Math.min(1, Math.max(0, rawVol)) : 0.25;
    const defaultChime = config.chime || "chord";

    this.config = {
      title: "Home Broadcast",
      subtitle: "Multi-Room Audio Announcement",
      icon: "mdi:bullhorn",
      placeholder: "Type your announcement...",
      script: "script.intelligent_announcement",
      ...config,
      layout,
      speaker_style: speakerStyle,
      default_mode: defaultMode,
      preset_action: presetAction,
      default_volume: defaultVolume,
      chime: defaultChime,
      show_header: config.show_header !== false,
      show_chime: config.show_chime !== false,
      show_volume: config.show_volume !== false,
      show_speakers: config.show_speakers !== false,
      show_notifications: config.show_notifications !== false,
      show_notify_all: config.show_notify_all !== false,
      show_presets: config.show_presets !== false,
      show_history: config.show_history !== false,
      hide_ma_duplicates: Boolean(config.hide_ma_duplicates),
      close_on_send: config.close_on_send !== false,
    };

    if (!this._initializedFromConfig) {
      this._initializedFromConfig = true;
      this._chime = defaultChime;
      this._volume = defaultVolume;
      this._forceAll = defaultMode === "all";
    } else {
      if (prevConfig?.chime !== defaultChime) {
        this._chime = defaultChime;
      }
      if (prevConfig?.default_volume !== defaultVolume) {
        this._volume = defaultVolume;
      }
      if (prevConfig?.default_mode !== defaultMode) {
        this._forceAll = defaultMode === "all";
        if (!this._forceAll) {
          this._selectedSpeakers = [];
        }
      }
    }
  }

  getCardSize() {
    const layout = this.config?.layout || "full";
    if (layout === "bar") return 1;
    if (layout === "compact") return 2;
    if (layout === "tile") return 3;
    return 6;
  }

  getGridOptions() {
    const layout = this.config?.layout || "full";
    if (layout === "bar") {
      return { columns: 12, min_columns: 4, rows: "auto", min_rows: 1 };
    }
    if (layout === "compact") {
      return { columns: 6, min_columns: 4, rows: "auto", min_rows: 2 };
    }
    if (layout === "tile") {
      return { columns: 6, min_columns: 3, rows: "auto", min_rows: 2 };
    }
    return { columns: 12, min_columns: 6, rows: "auto", min_rows: 3 };
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener("keydown", this._onKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("keydown", this._onKeyDown);
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._sentResetTimer) clearTimeout(this._sentResetTimer);
    if (this._closeModalTimer) clearTimeout(this._closeModalTimer);
    if (this._swipeResetTimer) clearTimeout(this._swipeResetTimer);
    if (this._confirmClearTimer) clearTimeout(this._confirmClearTimer);
    this._detachOverlayScrollGuard();
    this._unlockBackgroundScroll();
  }

  updated() {
    if (this._modalOpen) {
      this._attachOverlayScrollGuard();
    } else {
      this._detachOverlayScrollGuard();
    }
  }

  shouldUpdate(changedProps) {
    if (!changedProps.has("hass")) return true;
    for (const key of changedProps.keys()) {
      if (key !== "hass") return true;
    }
    const oldHass = changedProps.get("hass");
    const newHass = this.hass;
    if (
      !oldHass ||
      !newHass ||
      !oldHass.states ||
      !newHass.states ||
      !this.config ||
      oldHass.themes !== newHass.themes ||
      oldHass.entities !== newHass.entities ||
      oldHass.services?.script !== newHass.services?.script
    ) {
      return true;
    }

    const oldMediaIds = Object.keys(oldHass.states).filter((id) => id.startsWith("media_player."));
    const newMediaIds = Object.keys(newHass.states).filter((id) => id.startsWith("media_player."));
    if (oldMediaIds.length !== newMediaIds.length) return true;

    for (const id of newMediaIds) {
      const a = oldHass.states[id];
      const b = newHass.states[id];
      if (!a || !b) return true;
      if (a.state !== b.state || a.attributes?.friendly_name !== b.attributes?.friendly_name) {
        return true;
      }
    }
    return false;
  }

  _getScriptName() {
    const rawScript = this.config?.script || "script.intelligent_announcement";
    return rawScript.startsWith("script.") ? rawScript.slice(7) : rawScript;
  }

  _getScriptFields() {
    const scriptName = this._getScriptName();
    return this.hass?.services?.script?.[scriptName]?.fields || null;
  }

  _getChimeList() {
    if (Array.isArray(this.config?.chimes) && this.config.chimes.length > 0) {
      return this.config.chimes;
    }
    const fields = this._getScriptFields();
    const options = fields?.chime?.selector?.select?.options;
    if (Array.isArray(options) && options.length > 0) {
      return options.map((opt) => (typeof opt === "string" ? opt : opt?.value)).filter(Boolean);
    }
    return DEFAULT_CHIMES;
  }

  _getNotifyTargets() {
    if (Array.isArray(this.config?.notify_targets) && this.config.notify_targets.length > 0) {
      return this.config.notify_targets
        .filter((t) => t && t.id)
        .map((t) => ({
          id: String(t.id),
          name: t.name ? String(t.name) : formatLabel(t.id),
          icon: t.icon || "mdi:account",
        }));
    }
    const fields = this._getScriptFields();
    const options = fields?.notify_target?.selector?.select?.options;
    if (Array.isArray(options) && options.length > 0) {
      const resolved = options
        .map((opt) => (typeof opt === "string" ? opt : opt?.value))
        .filter((val) => val && val !== "none" && val !== "all")
        .map((val) => ({
          id: String(val),
          name: formatLabel(val),
          icon: "mdi:account",
        }));
      if (resolved.length > 0) return resolved;
    }
    return DEFAULT_NOTIFY_TARGETS;
  }

  getSpeakers() {
    if (!this.hass || !this.hass.states) return [];

    let speakers = [];
    if (Array.isArray(this.config?.speakers) && this.config.speakers.length > 0) {
      speakers = this.config.speakers.map((id) => this.hass.states[id]).filter(Boolean);
    } else if (this.config?.speaker_label && this.hass.entities) {
      const labelRaw = String(this.config.speaker_label);
      const labelSlug = labelRaw.toLowerCase();
      const foundIds = Object.keys(this.hass.entities).filter((eid) => {
        if (!eid.startsWith("media_player.")) return false;
        const entry = this.hass.entities[eid];
        if (!Array.isArray(entry?.labels)) return false;
        return entry.labels.includes(labelRaw) || entry.labels.includes(labelSlug);
      });
      speakers = foundIds.map((id) => this.hass.states[id]).filter(Boolean);
    } else {
      speakers = Object.values(this.hass.states).filter((entity) =>
        entity.entity_id.startsWith("media_player.")
      );
    }

    const excluded = new Set(
      Array.isArray(this.config?.exclude_speakers) ? this.config.exclude_speakers : []
    );
    const hideMa = Boolean(this.config?.hide_ma_duplicates);

    return speakers
      .filter((s) => !excluded.has(s.entity_id) && (!hideMa || !s.entity_id.endsWith("_ma")))
      .sort((a, b) => {
        const nameA = a.attributes?.friendly_name || a.entity_id;
        const nameB = b.attributes?.friendly_name || b.entity_id;
        return nameA.localeCompare(nameB);
      });
  }

  _toggleSpeaker(id) {
    this._fireHaptic("selection");
    if (this._selectedSpeakers.includes(id)) {
      this._selectedSpeakers = this._selectedSpeakers.filter((s) => s !== id);
    } else {
      this._selectedSpeakers = [...this._selectedSpeakers, id];
    }
    this._forceAll = false;
  }

  _toggleAll() {
    this._fireHaptic("selection");
    if (this._forceAll) {
      this._forceAll = false;
      this._selectedSpeakers = [];
    } else {
      this._forceAll = true;
      this._selectedSpeakers = this.getSpeakers().map((s) => s.entity_id);
    }
  }

  _setIntelligentMode() {
    this._fireHaptic("selection");
    this._forceAll = false;
    this._selectedSpeakers = [];
  }

  _toggleNotify(personId) {
    this._fireHaptic("selection");
    const targets = this._getNotifyTargets();
    const validIds = targets.map((t) => t.id);
    if (personId === "all") {
      const allSelected = validIds.length > 0 && validIds.every((id) => this._notifyList.includes(id));
      this._notifyList = allSelected ? [] : [...validIds];
      return;
    }
    if (this._notifyList.includes(personId)) {
      this._notifyList = this._notifyList.filter((p) => p !== personId);
    } else {
      this._notifyList = [...this._notifyList, personId];
    }
  }

  _computeNotifyTarget() {
    const targets = this._getNotifyTargets();
    const validIds = new Set(targets.map((t) => t.id));
    const selected = this._notifyList.filter((id) => validIds.has(id));
    if (selected.length === 0) return "none";
    if (targets.length > 1 && selected.length === targets.length) return "all";
    if (selected.length === 1) return selected[0];
    return selected.join(",");
  }

  _getSpeakerSummary(speakers) {
    if (this._forceAll) return "Whole House";
    if (this._selectedSpeakers.length === 0) return "Intelligent";
    if (this._selectedSpeakers.length === 1) {
      const match = speakers.find((s) => s.entity_id === this._selectedSpeakers[0]);
      return match?.attributes?.friendly_name || "1 Speaker";
    }
    return `${this._selectedSpeakers.length} Speakers`;
  }

  _getNotifySummary() {
    const targets = this._getNotifyTargets();
    const validIds = targets.map((t) => t.id);
    const selected = this._notifyList.filter((id) => validIds.includes(id));
    if (selected.length === 0) return "None";
    if (targets.length > 1 && selected.length === targets.length) return "All";
    return selected
      .map((id) => targets.find((t) => t.id === id)?.name || formatLabel(id))
      .join(", ");
  }

  _resetDraft() {
    this._fireHaptic("light");
    this._message = "";
    this._chime = this.config?.chime || "chord";
    this._volume = this.config?.default_volume ?? 0.25;
    this._forceAll = this.config?.default_mode === "all";
    this._selectedSpeakers = [];
    this._notifyList = [];
  }

  _loadHistory() {
    try {
      const raw = window.localStorage?.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : [];
    } catch (_e) {
      return [];
    }
  }

  _saveHistory(entries) {
    this._history = entries.slice(0, MAX_HISTORY_ITEMS);
    try {
      window.localStorage?.setItem(HISTORY_STORAGE_KEY, JSON.stringify(this._history));
    } catch (_e) {
      // Ignore storage quota or private-mode errors
    }
  }

  _recordHistory(entry) {
    const deduped = this._history.filter(
      (item) => !(item.message === entry.message && item.chime === entry.chime)
    );
    this._saveHistory([entry, ...deduped]);
  }

  _clearHistory() {
    if (!this._confirmClearHistory) {
      this._confirmClearHistory = true;
      if (this._confirmClearTimer) clearTimeout(this._confirmClearTimer);
      this._confirmClearTimer = setTimeout(() => {
        this._confirmClearHistory = false;
      }, 3500);
      return;
    }
    if (this._confirmClearTimer) clearTimeout(this._confirmClearTimer);
    this._confirmClearHistory = false;
    this._saveHistory([]);
    this._showToast("History cleared");
  }

  _handlePresetTap(preset) {
    if (!preset?.message) return;
    this._fireHaptic("light");
    if (preset.chime) {
      this._chime = preset.chime;
    }
    if (this.config?.preset_action === "send") {
      this._sendBroadcast(preset.message, preset.chime || this._chime);
      return;
    }
    this._message = preset.message;
    if (this._modalOpen && this._modalTab !== "compose") {
      this._modalTab = "compose";
    }
    this.updateComplete.then(() => {
      const input =
        this.shadowRoot?.querySelector(".modal-scroll-area textarea.modern-input") ||
        this.shadowRoot?.querySelector("textarea.modern-input, input.quick-input");
      if (input) input.focus();
    });
  }

  async _sendBroadcast(overrideMessage, overrideChime) {
    const rawMsg = overrideMessage !== undefined ? overrideMessage : this._message;
    const msg = String(rawMsg || "").trim();
    if (!msg || this._sending || !this.hass) return;

    this._fireHaptic("light");
    this._sending = true;
    const activeChime = overrideChime || this._chime || this.config?.chime || "chord";
    const speakers = this.getSpeakers();
    const forceSpeakers = this._forceAll
      ? speakers.map((s) => s.entity_id)
      : [...this._selectedSpeakers];
    const notifyTarget = this._computeNotifyTarget();

    const payload = {
      message: msg,
      chime: activeChime,
      force_include_speakers: forceSpeakers,
      notify_target: notifyTarget,
    };

    if (this.config?.show_volume !== false || this.config?.default_volume !== undefined) {
      payload.volume = Number(this._volume.toFixed(2));
    }

    try {
      const scriptName = this._getScriptName();
      await this.hass.callService("script", scriptName, payload);

      this._sending = false;
      this._sent = true;
      this._fireHaptic("success");
      this._showToast("Broadcast sent");

      this._recordHistory({
        message: msg,
        chime: activeChime,
        volume: Number(this._volume.toFixed(2)),
        speakerSummary: this._getSpeakerSummary(speakers),
        notifyTarget,
        timestamp: Date.now(),
      });

      if (this._sentResetTimer) clearTimeout(this._sentResetTimer);
      this._sentResetTimer = setTimeout(() => {
        this._sent = false;
        if (overrideMessage === undefined) {
          this._message = "";
        }
        if (this.config?.close_on_send !== false) {
          if (this._modalOpen) {
            this._closeModal();
          } else {
            this.fire("browser_mod.close_popup");
          }
        }
      }, 1500);
    } catch (err) {
      console.error("Broadcast failed:", err);
      this._sending = false;
      this._fireHaptic("failure");
      this._showToast("Broadcast failed");
    }
  }

  _showToast(msg) {
    this._toastMessage = msg;
    this._toastVisible = true;
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this._toastVisible = false;
    }, 2400);
  }

  _fireHaptic(type = "light") {
    this.dispatchEvent(new CustomEvent("haptic", { detail: type, bubbles: true, composed: true }));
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

  _openModal(tab = "compose", ev) {
    if (ev) ev.stopPropagation();
    this._fireHaptic("light");
    if (this._closeModalTimer) clearTimeout(this._closeModalTimer);
    if (this._swipeResetTimer) clearTimeout(this._swipeResetTimer);
    this._modalOpenedAt = Date.now();
    this._modalClosing = false;
    this._modalTab = tab === "history" && this.config?.show_history !== false ? "history" : "compose";
    this._modalOpen = true;
    this._lockBackgroundScroll();
    if (this._modalTab === "compose") {
      this.updateComplete.then(() => {
        const ta = this.shadowRoot?.querySelector(".modal-scroll-area textarea.modern-input");
        if (ta) ta.focus();
      });
    }
  }

  _closeModal(ev) {
    if (ev) ev.stopPropagation();
    if (!this._modalOpen || this._modalClosing) return;
    this._fireHaptic("light");
    if (this._swipeResetTimer) clearTimeout(this._swipeResetTimer);
    this._modalClosing = true;
    const overlay = this.shadowRoot?.querySelector(".popup-overlay");
    const content = this.shadowRoot?.querySelector(".popup-content");
    if (overlay) overlay.classList.add("closing");
    if (content) content.classList.add("closing");
    if (this._closeModalTimer) clearTimeout(this._closeModalTimer);
    this._closeModalTimer = setTimeout(() => {
      this._modalOpen = false;
      this._modalClosing = false;
      this._confirmClearHistory = false;
      this._detachOverlayScrollGuard();
      this._unlockBackgroundScroll();
    }, 180);
  }

  _lockBackgroundScroll() {
    if (this._scrollLockedElements) return;
    const lockMap = (window.__passableScrollLocks =
      window.__passableScrollLocks || new Map());
    const targets = new Set();
    if (document.documentElement) targets.add(document.documentElement);
    if (document.body) targets.add(document.body);
    if (document.scrollingElement) targets.add(document.scrollingElement);

    let node = this.parentNode;
    while (node) {
      if (node.nodeType === 1) {
        const oy = window.getComputedStyle(node).overflowY;
        if (oy === "auto" || oy === "scroll" || oy === "overlay" || node.id === "view") {
          targets.add(node);
        }
      }
      node = node.parentNode || node.host || null;
    }

    const locked = [];
    targets.forEach((el) => {
      let entry = lockMap.get(el);
      if (!entry) {
        entry = {
          count: 0,
          overflow: el.style.overflow,
          overflowY: el.style.overflowY,
          overscrollBehavior: el.style.overscrollBehavior,
        };
        lockMap.set(el, entry);
      }
      if (entry.count === 0) {
        el.style.overflowY = "hidden";
        el.style.overscrollBehavior = "none";
      }
      entry.count += 1;
      locked.push(el);
    });
    this._scrollLockedElements = locked;
  }

  _unlockBackgroundScroll() {
    if (!this._scrollLockedElements) return;
    const lockMap = window.__passableScrollLocks;
    this._scrollLockedElements.forEach((el) => {
      const entry = lockMap && lockMap.get(el);
      if (!entry) return;
      entry.count -= 1;
      if (entry.count <= 0) {
        el.style.overflow = entry.overflow;
        el.style.overflowY = entry.overflowY;
        el.style.overscrollBehavior = entry.overscrollBehavior;
        lockMap.delete(el);
      }
    });
    this._scrollLockedElements = null;
  }

  _attachOverlayScrollGuard() {
    const overlay = this.shadowRoot?.querySelector(".popup-overlay");
    if (overlay === this._scrollGuardOverlay) return;
    this._detachOverlayScrollGuard();
    if (!overlay) return;
    overlay.addEventListener("wheel", this._onOverlayWheel, { passive: false });
    overlay.addEventListener("touchstart", this._onOverlayTouchStart, { passive: true });
    overlay.addEventListener("touchmove", this._onOverlayTouchMove, { passive: false });
    this._scrollGuardOverlay = overlay;
  }

  _detachOverlayScrollGuard() {
    if (!this._scrollGuardOverlay) return;
    this._scrollGuardOverlay.removeEventListener("wheel", this._onOverlayWheel);
    this._scrollGuardOverlay.removeEventListener("touchstart", this._onOverlayTouchStart);
    this._scrollGuardOverlay.removeEventListener("touchmove", this._onOverlayTouchMove);
    this._scrollGuardOverlay = null;
  }

  _findModalScrollContainer(ev, overlay) {
    const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
    const contentEl = overlay ? overlay.querySelector(".popup-content") : null;
    if (!contentEl || !path.includes(contentEl)) return null;
    for (const el of path) {
      if (el === overlay) break;
      if (!el || el.nodeType !== 1 || !contentEl.contains(el)) continue;
      const oy = window.getComputedStyle(el).overflowY;
      if ((oy === "auto" || oy === "scroll" || oy === "overlay") && el.scrollHeight > el.clientHeight + 1) {
        return el;
      }
    }
    return null;
  }

  _onOverlayWheel(ev) {
    const scroller = this._findModalScrollContainer(ev, this._scrollGuardOverlay);
    if (!scroller) {
      if (ev.cancelable) ev.preventDefault();
      return;
    }
    const atTop = scroller.scrollTop <= 0;
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    if ((ev.deltaY < 0 && atTop) || (ev.deltaY > 0 && atBottom)) {
      if (ev.cancelable) ev.preventDefault();
    }
  }

  _onOverlayTouchStart(ev) {
    if (ev.touches && ev.touches.length === 1) {
      this._guardTouchY = ev.touches[0].clientY;
      this._guardTouchX = ev.touches[0].clientX;
    }
  }

  _onOverlayTouchMove(ev) {
    if (!ev.touches || ev.touches.length !== 1) return;
    const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
    if (path.some((el) => el?.tagName === "INPUT" && el.type === "range")) return;
    const curY = ev.touches[0].clientY;
    const curX = ev.touches[0].clientX;
    const dy = curY - this._guardTouchY;
    const dx = curX - this._guardTouchX;
    this._guardTouchY = curY;
    this._guardTouchX = curX;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 4) return;
    const scroller = this._findModalScrollContainer(ev, this._scrollGuardOverlay);
    if (!scroller) {
      if (ev.cancelable) ev.preventDefault();
      return;
    }
    const atTop = scroller.scrollTop <= 0;
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    if ((dy > 0 && atTop) || (dy < 0 && atBottom)) {
      if (ev.cancelable) ev.preventDefault();
    }
  }

  _handlePopupTouchStart(e) {
    if (!e.touches || e.touches.length !== 1) return;
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    if (path.some((el) => el?.tagName === "INPUT" || el?.tagName === "SELECT" || el?.tagName === "TEXTAREA")) return;
    const popupContent = e.currentTarget;
    const scrollArea = popupContent.querySelector(".modal-scroll-area");
    if (scrollArea && e.target && scrollArea.contains(e.target) && scrollArea.scrollTop > 0) return;
    clearTimeout(this._swipeResetTimer);
    this._popupTouchStartY = e.touches[0].clientY;
    this._popupTouchStartX = e.touches[0].clientX;
    this._popupTouchCurrentY = this._popupTouchStartY;
    this._popupTouchTarget = popupContent;
    this._popupTouchDragging = false;
    this._popupTouchLockedHorizontal = false;
  }

  _handlePopupTouchMove(e) {
    if (this._popupTouchStartY === undefined || !this._popupTouchTarget || this._popupTouchLockedHorizontal) return;
    if (!e.touches || e.touches.length !== 1) return;
    const popupContent = this._popupTouchTarget;
    const curY = e.touches[0].clientY;
    const curX = e.touches[0].clientX;
    const dy = curY - this._popupTouchStartY;
    const dx = curX - (this._popupTouchStartX ?? curX);
    if (!this._popupTouchDragging) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
        this._popupTouchLockedHorizontal = true;
        return;
      }
      if (dy > 6) {
        this._popupTouchDragging = true;
        popupContent.style.animation = "none";
        popupContent.style.transition = "none";
      } else {
        return;
      }
    }
    if (dy > 0) {
      if (e.cancelable) e.preventDefault();
      this._popupTouchCurrentY = curY;
      popupContent.style.transform = `translateY(${dy}px)`;
      const overlay = this.shadowRoot?.querySelector(".popup-overlay");
      if (overlay) {
        overlay.style.animation = "none";
        overlay.style.opacity = String(Math.max(0.2, 1 - dy / 360));
      }
    }
  }

  _handlePopupTouchEnd() {
    if (this._popupTouchStartY === undefined || !this._popupTouchTarget) return;
    const popupContent = this._popupTouchTarget;
    const overlay = this.shadowRoot?.querySelector(".popup-overlay");
    const deltaY =
      this._popupTouchDragging && this._popupTouchCurrentY !== undefined
        ? this._popupTouchCurrentY - this._popupTouchStartY
        : 0;
    const wasDragging = this._popupTouchDragging;
    this._popupTouchStartY = undefined;
    this._popupTouchStartX = undefined;
    this._popupTouchCurrentY = undefined;
    this._popupTouchTarget = null;
    this._popupTouchDragging = false;
    this._popupTouchLockedHorizontal = false;

    if (deltaY > 80) {
      this._fireHaptic("light");
      popupContent.style.transition = "transform 180ms ease-in, opacity 180ms ease-in";
      popupContent.style.transform = "translateY(100%)";
      popupContent.style.opacity = "0";
      if (overlay) {
        overlay.style.transition = "opacity 180ms ease-in";
        overlay.style.opacity = "0";
      }
      clearTimeout(this._closeModalTimer);
      this._closeModalTimer = setTimeout(() => {
        this._modalOpen = false;
        this._modalClosing = false;
        this._detachOverlayScrollGuard();
        this._unlockBackgroundScroll();
        this.requestUpdate();
      }, 180);
    } else if (wasDragging) {
      popupContent.style.transition = "transform 250ms cubic-bezier(0.2, 0, 0, 1)";
      popupContent.style.transform = "translateY(0px)";
      if (overlay) {
        overlay.style.transition = "opacity 250ms cubic-bezier(0.2, 0, 0, 1)";
        overlay.style.opacity = "1";
      }
      this._swipeResetTimer = setTimeout(() => {
        popupContent.style.transition = "";
        popupContent.style.transform = "";
        popupContent.style.animation = "";
        if (overlay) {
          overlay.style.transition = "";
          overlay.style.opacity = "";
          overlay.style.animation = "";
        }
      }, 260);
    }
  }

  _renderPresetsRow() {
    const presets = Array.isArray(this.config?.quick_messages)
      ? this.config.quick_messages.filter((p) => p && p.label && p.message)
      : [];
    if (this.config?.show_presets === false || presets.length === 0) {
      return nothingTemplate;
    }
    return html`
      <div class="chip-wrap preset-row">
        ${presets.map(
          (preset) => html`
            <button
              type="button"
              class="m3-pill preset-pill"
              title="${preset.message}"
              @click=${(e) => {
                e.stopPropagation();
                this._handlePresetTap(preset);
              }}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="${preset.icon || "mdi:lightning-bolt"}"></ha-icon>
              <span class="pill-truncate">${preset.label}</span>
            </button>
          `
        )}
      </div>
    `;
  }

  _renderComposerBody(inModal = false) {
    const speakers = this.getSpeakers();
    const chimeList = this._getChimeList();
    const notifyTargets = this._getNotifyTargets();
    const isIntelligent = this._selectedSpeakers.length === 0 && !this._forceAll;
    const isAllNotify =
      notifyTargets.length > 0 && notifyTargets.every((t) => this._notifyList.includes(t.id));
    const useChips = this.config?.speaker_style !== "list";
    const volPct = Math.round(this._volume * 100);
    const hasMessage = Boolean(this._message && this._message.trim());

    return html`
      <div class="composer-body ${inModal ? "in-modal" : ""}">
        ${this._renderPresetsRow()}

        <!-- Message Input Tile -->
        <div class="m3-tile">
          <div class="tile-top">
            <span class="tile-kicker">Announcement Message</span>
            <div class="tile-top-right">
              ${this._message
                ? html`
                    <span class="char-count">${this._message.length}</span>
                    <button
                      type="button"
                      class="icon-clear-btn"
                      title="Clear message"
                      aria-label="Clear message"
                      @click=${() => {
                        this._message = "";
                      }}
                    >
                      <ha-ripple></ha-ripple>
                      <ha-icon icon="mdi:close-circle-outline"></ha-icon>
                    </button>
                  `
                : nothingTemplate}
            </div>
          </div>
          <div class="input-container">
            <textarea
              class="modern-input"
              rows="3"
              placeholder="${this.config?.placeholder || "Type your announcement..."}"
              .value=${this._message}
              @input=${(e) => {
                this._message = e.target.value;
              }}
              @keydown=${(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  this._sendBroadcast();
                }
              }}
            ></textarea>
          </div>
        </div>

        <!-- Audio Controls Tile (Chime + Volume) -->
        ${this.config?.show_chime !== false || this.config?.show_volume !== false
          ? html`
              <div class="m3-tile">
                <div class="audio-grid ${this.config?.show_chime === false || this.config?.show_volume === false ? "single" : ""}">
                  ${this.config?.show_chime !== false
                    ? html`
                        <div class="audio-col">
                          <span class="tile-kicker">Chime Sound</span>
                          <div class="select-wrapper">
                            <select
                              class="modern-select"
                              aria-label="Chime Sound"
                              .value=${this._chime}
                              @change=${(e) => {
                                this._chime = e.target.value;
                              }}
                            >
                              ${chimeList.map(
                                (opt) => html`<option value="${opt}">${formatLabel(opt)}</option>`
                              )}
                            </select>
                            <ha-icon icon="mdi:chevron-down" class="select-icon"></ha-icon>
                          </div>
                        </div>
                      `
                    : nothingTemplate}
                  ${this.config?.show_volume !== false
                    ? html`
                        <div class="audio-col">
                          <span class="tile-kicker">Announcement Volume</span>
                          <div class="slider-row">
                            <ha-icon icon="${volPct === 0 ? "mdi:volume-off" : volPct < 50 ? "mdi:volume-medium" : "mdi:volume-high"}" class="vol-icon"></ha-icon>
                            <div class="slider-track">
                              <div class="slider-fill primary" style="width: ${volPct}%"></div>
                              <input
                                type="range"
                                class="dimmer-range primary"
                                min="0"
                                max="100"
                                step="1"
                                aria-label="Announcement Volume"
                                .value=${String(volPct)}
                                @input=${(e) => {
                                  this._volume = Number(e.target.value) / 100;
                                }}
                              />
                            </div>
                            <span class="slider-val">${volPct}%</span>
                          </div>
                        </div>
                      `
                    : nothingTemplate}
                </div>
              </div>
            `
          : nothingTemplate}

        <!-- Target Speakers Tile -->
        ${this.config?.show_speakers !== false
          ? html`
              <div class="m3-tile">
                <div class="tile-top">
                  <span class="tile-kicker">Target Speakers</span>
                  <span class="m3-pill compact-pill ${this._forceAll || this._selectedSpeakers.length > 0 ? "primary" : ""}">
                    ${this._getSpeakerSummary(speakers)}
                  </span>
                </div>

                <div class="segmented-control" role="group" aria-label="Target Speakers Mode">
                  <button
                    type="button"
                    class="segment-btn ${isIntelligent ? "active" : ""}"
                    @click=${() => this._setIntelligentMode()}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:brain"></ha-icon>
                    <span>Intelligent</span>
                  </button>
                  <button
                    type="button"
                    class="segment-btn ${this._forceAll ? "active" : ""}"
                    @click=${() => this._toggleAll()}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:home-group"></ha-icon>
                    <span>Whole House</span>
                  </button>
                </div>

                ${speakers.length === 0
                  ? html`<div class="empty-list">No speakers found</div>`
                  : useChips
                    ? html`
                        <div class="chip-wrap speaker-chips">
                          ${speakers.map((speaker) => {
                            const isChecked = this._selectedSpeakers.includes(speaker.entity_id);
                            return html`
                              <button
                                type="button"
                                class="m3-pill filter-chip ${isChecked ? "primary" : ""}"
                                @click=${() => this._toggleSpeaker(speaker.entity_id)}
                              >
                                <ha-ripple></ha-ripple>
                                <ha-icon icon="${isChecked ? "mdi:check" : speaker.attributes?.icon || "mdi:speaker"}"></ha-icon>
                                <span class="pill-truncate">${speaker.attributes?.friendly_name || speaker.entity_id}</span>
                              </button>
                            `;
                          })}
                        </div>
                      `
                    : html`
                        <div class="list-container speaker-list">
                          ${speakers.map((speaker) => {
                            const isChecked = this._selectedSpeakers.includes(speaker.entity_id);
                            return html`
                              <div
                                class="list-row"
                                tabindex="0"
                                role="checkbox"
                                aria-checked="${isChecked ? "true" : "false"}"
                                @click=${() => this._toggleSpeaker(speaker.entity_id)}
                                @keydown=${(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    this._toggleSpeaker(speaker.entity_id);
                                  }
                                }}
                              >
                                <ha-ripple></ha-ripple>
                                <div class="row-info">
                                  <ha-icon icon="${speaker.attributes?.icon || "mdi:speaker"}"></ha-icon>
                                  <span>${speaker.attributes?.friendly_name || speaker.entity_id}</span>
                                </div>
                                <div class="checkbox ${isChecked ? "checked" : ""}">
                                  ${isChecked ? html`<ha-icon icon="mdi:check"></ha-icon>` : nothingTemplate}
                                </div>
                              </div>
                            `;
                          })}
                        </div>
                      `}
              </div>
            `
          : nothingTemplate}

        <!-- Notifications Tile -->
        ${this.config?.show_notifications !== false && notifyTargets.length > 0
          ? html`
              <div class="m3-tile">
                <div class="tile-top">
                  <span class="tile-kicker">Notifications</span>
                  <span class="m3-pill compact-pill ${this._notifyList.length > 0 ? "primary" : ""}">
                    ${this._getNotifySummary()}
                  </span>
                </div>

                ${useChips
                  ? html`
                      <div class="chip-wrap">
                        ${this.config?.show_notify_all !== false && notifyTargets.length > 1
                          ? html`
                              <button
                                type="button"
                                class="m3-pill filter-chip ${isAllNotify ? "primary" : ""}"
                                @click=${() => this._toggleNotify("all")}
                              >
                                <ha-ripple></ha-ripple>
                                <ha-icon icon="${isAllNotify ? "mdi:check" : "mdi:account-group"}"></ha-icon>
                                <span>All</span>
                              </button>
                            `
                          : nothingTemplate}
                        ${notifyTargets.map((target) => {
                          const isChecked = this._notifyList.includes(target.id);
                          return html`
                            <button
                              type="button"
                              class="m3-pill filter-chip ${isChecked ? "primary" : ""}"
                              @click=${() => this._toggleNotify(target.id)}
                            >
                              <ha-ripple></ha-ripple>
                              <ha-icon icon="${isChecked ? "mdi:check" : target.icon || "mdi:account"}"></ha-icon>
                              <span>${target.name}</span>
                            </button>
                          `;
                        })}
                      </div>
                    `
                  : html`
                      <div class="list-container">
                        ${this.config?.show_notify_all !== false && notifyTargets.length > 1
                          ? html`
                              <div
                                class="list-row"
                                tabindex="0"
                                role="checkbox"
                                aria-checked="${isAllNotify ? "true" : "false"}"
                                @click=${() => this._toggleNotify("all")}
                                @keydown=${(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    this._toggleNotify("all");
                                  }
                                }}
                              >
                                <ha-ripple></ha-ripple>
                                <div class="row-info">
                                  <ha-icon icon="mdi:account-group"></ha-icon>
                                  <span>All</span>
                                </div>
                                <div class="checkbox ${isAllNotify ? "checked" : ""}">
                                  ${isAllNotify ? html`<ha-icon icon="mdi:check"></ha-icon>` : nothingTemplate}
                                </div>
                              </div>
                            `
                          : nothingTemplate}
                        ${notifyTargets.map((target) => {
                          const isChecked = this._notifyList.includes(target.id);
                          return html`
                            <div
                              class="list-row"
                              tabindex="0"
                              role="checkbox"
                              aria-checked="${isChecked ? "true" : "false"}"
                              @click=${() => this._toggleNotify(target.id)}
                              @keydown=${(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  this._toggleNotify(target.id);
                                }
                              }}
                            >
                              <ha-ripple></ha-ripple>
                              <div class="row-info">
                                <ha-icon icon="${target.icon || "mdi:account"}"></ha-icon>
                                <span>${target.name}</span>
                              </div>
                              <div class="checkbox ${isChecked ? "checked" : ""}">
                                ${isChecked ? html`<ha-icon icon="mdi:check"></ha-icon>` : nothingTemplate}
                              </div>
                            </div>
                          `;
                        })}
                      </div>
                    `}
              </div>
            `
          : nothingTemplate}

        <!-- Broadcast CTA -->
        <button
          type="button"
          class="broadcast-btn ${this._sent ? "sent" : ""}"
          @click=${() => this._sendBroadcast()}
          ?disabled=${!hasMessage || this._sending}
        >
          <ha-ripple></ha-ripple>
          ${this._sending
            ? html`<ha-icon icon="mdi:loading" class="spin"></ha-icon> Sending...`
            : this._sent
              ? html`<ha-icon icon="mdi:check"></ha-icon> Sent!`
              : html`<ha-icon icon="mdi:send"></ha-icon> Broadcast`}
        </button>
      </div>
    `;
  }

  _renderHistoryTab() {
    if (this._history.length === 0) {
      return html`
        <div class="m3-tile empty-history">
          <ha-icon icon="mdi:history"></ha-icon>
          <div class="tile-heading">No Recent Broadcasts</div>
          <div class="subtitle">Sent announcements appear here for quick replay.</div>
        </div>
      `;
    }
    return html`
      <div class="history-wrap">
        <div class="row-between">
          <span class="tile-kicker">Recent Announcements</span>
          <button
            type="button"
            class="m3-pill compact-pill ${this._confirmClearHistory ? "danger" : ""}"
            @click=${() => this._clearHistory()}
          >
            <ha-ripple></ha-ripple>
            <ha-icon icon="${this._confirmClearHistory ? "mdi:alert-circle-outline" : "mdi:delete-outline"}"></ha-icon>
            <span>${this._confirmClearHistory ? "Tap again to clear" : "Clear History"}</span>
          </button>
        </div>

        <div class="history-list">
          ${this._history.map(
            (item) => html`
              <div class="m3-tile history-item">
                <div class="history-msg">${item.message}</div>
                <div class="history-meta">
                  <span>${formatLabel(item.chime || "chord")}</span>
                  <span>•</span>
                  <span>${item.speakerSummary || "Intelligent"}</span>
                  ${item.volume !== undefined ? html`<span>•</span><span>${Math.round(item.volume * 100)}%</span>` : nothingTemplate}
                  ${item.timestamp ? html`<span>•</span><span>${formatHistoryTime(item.timestamp)}</span>` : nothingTemplate}
                </div>
                <div class="history-actions">
                  <button
                    type="button"
                    class="m3-pill compact-pill"
                    @click=${() => {
                      this._message = item.message || "";
                      if (item.chime) this._chime = item.chime;
                      if (typeof item.volume === "number") this._volume = item.volume;
                      this._modalTab = "compose";
                    }}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:pencil-outline"></ha-icon>
                    <span>Load</span>
                  </button>
                  <button
                    type="button"
                    class="m3-pill compact-pill primary"
                    @click=${() => this._sendBroadcast(item.message, item.chime)}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:replay"></ha-icon>
                    <span>Resend</span>
                  </button>
                </div>
              </div>
            `
          )}
        </div>
      </div>
    `;
  }

  _renderFullCard() {
    const speakers = this.getSpeakers();
    const icon = this.config?.icon || "mdi:bullhorn";
    const speakerSummary = this._getSpeakerSummary(speakers);
    const hasDraftChanges =
      Boolean(this._message) ||
      this._selectedSpeakers.length > 0 ||
      this._notifyList.length > 0 ||
      this._forceAll !== (this.config?.default_mode === "all");

    return html`
      <ha-card class="card-root">
        ${this.config?.show_header !== false
          ? html`
              <div class="header">
                <div class="header-left">
                  <div class="card-icon-wrap ${this._sent ? "sent" : this._sending ? "active" : ""}">
                    <ha-icon icon="${this._sent ? "mdi:check" : icon}"></ha-icon>
                  </div>
                  <div class="identity-text">
                    <div class="title-row">
                      <h2 class="title">${this.config?.title || "Home Broadcast"}</h2>
                      <span class="m3-pill compact-pill ${this._forceAll || this._selectedSpeakers.length > 0 ? "primary" : ""}">
                        ${speakerSummary}
                      </span>
                    </div>
                    <div class="subtitle">${this.config?.subtitle || "Multi-Room Audio Announcement"}</div>
                  </div>
                </div>
                <div class="header-right">
                  ${hasDraftChanges
                    ? html`
                        <button
                          type="button"
                          class="m3-circle-btn sm"
                          title="Reset Draft"
                          aria-label="Reset Draft"
                          @click=${() => this._resetDraft()}
                        >
                          <ha-ripple></ha-ripple>
                          <ha-icon icon="mdi:refresh"></ha-icon>
                        </button>
                      `
                    : nothingTemplate}
                  ${this.config?.show_history !== false && this._history.length > 0
                    ? html`
                        <button
                          type="button"
                          class="m3-circle-btn sm"
                          title="Recent Broadcasts"
                          aria-label="Recent Broadcasts"
                          @click=${(e) => this._openModal("history", e)}
                        >
                          <ha-ripple></ha-ripple>
                          <ha-icon icon="mdi:history"></ha-icon>
                        </button>
                      `
                    : nothingTemplate}
                </div>
              </div>
            `
          : nothingTemplate}
        <div class="card-content ${this.config?.show_header === false ? "no-header" : ""}">
          ${this._renderComposerBody(false)}
        </div>
      </ha-card>
    `;
  }

  _renderCompactCard() {
    const speakers = this.getSpeakers();
    const icon = this.config?.icon || "mdi:bullhorn";
    const metaParts = [this._getSpeakerSummary(speakers)];
    if (this.config?.show_chime !== false) metaParts.push(formatLabel(this._chime));
    if (this.config?.show_volume !== false) metaParts.push(`${Math.round(this._volume * 100)}%`);
    const hasMessage = Boolean(this._message && this._message.trim());

    return html`
      <ha-card class="card-root">
        <div class="compact-wrap">
          <div class="compact-header">
            <div class="compact-identity" @click=${(e) => this._openModal("compose", e)}>
              <div class="card-icon-wrap ${this._sent ? "sent" : this._sending ? "active" : ""}">
                <ha-icon icon="${this._sent ? "mdi:check" : icon}"></ha-icon>
              </div>
              <div class="identity-text">
                <div class="compact-title">${this.config?.title || "Home Broadcast"}</div>
                <div class="compact-meta">${metaParts.join(" · ")}</div>
              </div>
            </div>
            <button
              type="button"
              class="m3-circle-btn"
              title="Open Broadcast Options"
              aria-label="Open Broadcast Options"
              @click=${(e) => this._openModal("compose", e)}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:tune-variant"></ha-icon>
            </button>
          </div>

          <div class="quick-bar">
            <input
              type="text"
              class="quick-input"
              placeholder="${this.config?.placeholder || "Type your announcement..."}"
              .value=${this._message}
              @input=${(e) => {
                this._message = e.target.value;
              }}
              @keydown=${(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  this._sendBroadcast();
                }
              }}
            />
            <button
              type="button"
              class="quick-send-btn ${this._sent ? "sent" : ""}"
              title="Send Broadcast"
              aria-label="Send Broadcast"
              ?disabled=${!hasMessage || this._sending}
              @click=${() => this._sendBroadcast()}
            >
              <ha-ripple></ha-ripple>
              <ha-icon
                class="${this._sending ? "spin" : ""}"
                icon="${this._sending ? "mdi:loading" : this._sent ? "mdi:check" : "mdi:send"}"
              ></ha-icon>
            </button>
          </div>

          ${this._renderPresetsRow()}
        </div>
      </ha-card>
    `;
  }

  _renderBarCard() {
    const icon = this.config?.icon || "mdi:bullhorn";
    const hasCustomOptions =
      this._forceAll || this._selectedSpeakers.length > 0 || this._notifyList.length > 0;
    const hasMessage = Boolean(this._message && this._message.trim());

    return html`
      <ha-card class="card-root bar-card">
        <div class="bar-inner">
          <div class="bar-row">
            <button
              type="button"
              class="bar-icon-btn ${this._sent ? "sent" : this._sending ? "active" : ""}"
              title="Open Broadcast Options"
              aria-label="Open Broadcast Options"
              @click=${(e) => this._openModal("compose", e)}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="${this._sent ? "mdi:check" : icon}"></ha-icon>
              ${hasCustomOptions ? html`<span class="bar-dot"></span>` : nothingTemplate}
            </button>

            <input
              type="text"
              class="quick-input bar-input"
              placeholder="${this.config?.placeholder || "Type your announcement..."}"
              .value=${this._message}
              @input=${(e) => {
                this._message = e.target.value;
              }}
              @keydown=${(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  this._sendBroadcast();
                }
              }}
            />

            <button
              type="button"
              class="m3-circle-btn sm"
              title="Broadcast Options"
              aria-label="Broadcast Options"
              @click=${(e) => this._openModal("compose", e)}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:tune-variant"></ha-icon>
            </button>

            <button
              type="button"
              class="quick-send-btn sm ${this._sent ? "sent" : ""}"
              title="Send Broadcast"
              aria-label="Send Broadcast"
              ?disabled=${!hasMessage || this._sending}
              @click=${() => this._sendBroadcast()}
            >
              <ha-ripple></ha-ripple>
              <ha-icon
                class="${this._sending ? "spin" : ""}"
                icon="${this._sending ? "mdi:loading" : this._sent ? "mdi:check" : "mdi:send"}"
              ></ha-icon>
            </button>
          </div>
          ${this._renderPresetsRow()}
        </div>
      </ha-card>
    `;
  }

  _renderTileCard() {
    const speakers = this.getSpeakers();
    const icon = this.config?.icon || "mdi:bullhorn";
    const speakerSummary = this._getSpeakerSummary(speakers);
    const subParts = [];
    if (this.config?.show_chime !== false) subParts.push(formatLabel(this._chime));
    if (this.config?.show_volume !== false) subParts.push(`${Math.round(this._volume * 100)}%`);
    const subText = this._sent
      ? "Broadcast sent!"
      : this._sending
        ? "Sending..."
        : subParts.join(" · ") || `${speakers.length} speakers`;

    return html`
      <ha-card
        class="square-card ${this._sent ? "state-sent" : this._forceAll ? "state-all" : ""}"
        @click=${(e) => this._openModal("compose", e)}
      >
        <ha-ripple></ha-ripple>
        <div class="bento-inner">
          <div class="bento-header">
            <div class="bento-icon ${this._sent ? "sent" : this._sending || this._forceAll ? "active" : ""}">
              <ha-icon icon="${this._sent ? "mdi:check" : icon}"></ha-icon>
            </div>
            <div class="bento-title-col">
              <div class="bento-title">${this.config?.title || "Home Broadcast"}</div>
              <div class="bento-counts">${speakers.length} ${speakers.length === 1 ? "speaker" : "speakers"}</div>
            </div>
          </div>

          <div class="bento-hero">
            <div class="bento-hero-val ${this._sent ? "sent" : this._forceAll ? "active" : ""}">
              ${speakerSummary}
            </div>
            <div class="bento-hero-sub">${subText}</div>
          </div>

          <div class="bento-dock">
            <button
              type="button"
              class="bento-dock-btn left active"
              @click=${(e) => this._openModal("compose", e)}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:bullhorn-outline"></ha-icon>
              <span class="bento-dock-label">Announce</span>
            </button>
            <button
              type="button"
              class="bento-dock-btn right ${this._forceAll ? "active" : ""}"
              title="Toggle Intelligent / Whole House"
              @click=${(e) => {
                e.stopPropagation();
                this._toggleAll();
              }}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="${this._forceAll ? "mdi:home-group" : "mdi:brain"}"></ha-icon>
              <span class="bento-dock-label">${this._forceAll ? "All" : "Smart"}</span>
            </button>
          </div>
        </div>
      </ha-card>
    `;
  }

  _renderModal() {
    if (!this._modalOpen) return nothingTemplate;
    const icon = this.config?.icon || "mdi:bullhorn";
    const speakers = this.getSpeakers();
    const subParts = [this._getSpeakerSummary(speakers)];
    if (this.config?.show_chime !== false) subParts.push(formatLabel(this._chime));
    if (this.config?.show_volume !== false) subParts.push(`${Math.round(this._volume * 100)}%`);

    return html`
      <div
        class="popup-overlay ${this._modalClosing ? "closing" : ""}"
        @click=${(ev) => {
          if (ev.target === ev.currentTarget && Date.now() - (this._modalOpenedAt || 0) >= 250) {
            this._closeModal(ev);
          }
        }}
      >
        <div
          class="popup-content ${this._modalClosing ? "closing" : ""}"
          role="dialog"
          aria-modal="true"
          aria-label="${this.config?.title || "Home Broadcast"}"
          @click=${(ev) => ev.stopPropagation()}
          @touchstart=${this._handlePopupTouchStart}
          @touchmove=${this._handlePopupTouchMove}
          @touchend=${this._handlePopupTouchEnd}
          @touchcancel=${this._handlePopupTouchEnd}
        >
          <div class="drag-handle"></div>
          <div class="toast ${this._toastVisible ? "show" : ""}" role="status" aria-live="polite">
            <ha-icon icon="mdi:check-circle" style="--mdc-icon-size:16px;"></ha-icon>
            <span>${this._toastMessage}</span>
          </div>

          <!-- Passable M3 Expressive Popup Header (Close X on LEFT) -->
          <div class="popup-header">
            <button
              type="button"
              class="close-button"
              @click=${(e) => this._closeModal(e)}
              aria-label="Close"
              title="Close"
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="mdi:close"></ha-icon>
            </button>

            <div class="popup-header-left">
              <div class="popup-badge-icon ${this._sent ? "sent" : ""}">
                <ha-icon icon="${this._sent ? "mdi:check" : icon}" style="--mdc-icon-size:20px;"></ha-icon>
              </div>
              <div class="popup-title-stack">
                <h3>${this.config?.title || "Home Broadcast"}</h3>
                <div class="popup-header-sub">${subParts.join(" • ")}</div>
              </div>
            </div>
          </div>

          ${this.config?.show_history !== false
            ? html`
                <div class="popup-tabs" role="tablist">
                  <button
                    type="button"
                    class="popup-tab ${this._modalTab === "compose" ? "active-tab" : ""}"
                    @click=${() => {
                      this._modalTab = "compose";
                    }}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:bullhorn"></ha-icon>
                    <span>Broadcast</span>
                  </button>
                  <button
                    type="button"
                    class="popup-tab ${this._modalTab === "history" ? "active-tab" : ""}"
                    @click=${() => {
                      this._modalTab = "history";
                    }}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:history"></ha-icon>
                    <span>Recent (${this._history.length})</span>
                  </button>
                </div>
              `
            : nothingTemplate}

          <div class="modal-scroll-area thin-scroll">
            ${this.config?.show_history === false || this._modalTab === "compose"
              ? this._renderComposerBody(true)
              : this._renderHistoryTab()}
          </div>
        </div>
      </div>
    `;
  }

  render() {
    if (!this.config) return html``;
    const layout = this.config.layout || "full";

    return html`
      ${layout === "compact"
        ? this._renderCompactCard()
        : layout === "bar"
          ? this._renderBarCard()
          : layout === "tile"
            ? this._renderTileCard()
            : this._renderFullCard()}
      ${this._renderModal()}
      ${!this._modalOpen
        ? html`
            <div class="toast ${this._toastVisible ? "show" : ""}" role="status" aria-live="polite">
              <ha-icon icon="mdi:check-circle" style="--mdc-icon-size:16px;"></ha-icon>
              <span>${this._toastMessage}</span>
            </div>
          `
        : nothingTemplate}
    `;
  }

  static get styles() {
    return css`
      :host {
        display: block;
        width: 100%;
        box-sizing: border-box;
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
        --m3-error: var(--md-sys-color-error, var(--error-color, #dc2626));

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
      input:focus-visible,
      .list-row:focus-visible {
        outline: var(--m3-focus-ring);
        outline-offset: 2px;
      }

      ha-card,
      .card-root {
        position: relative;
        box-sizing: border-box;
        border-radius: var(--m3-radius-card);
        background: var(--ha-card-background, var(--m3-surface-low));
        box-shadow: var(--ha-card-box-shadow, var(--md-sys-elevation-level1, 0 2px 4px rgba(0, 0, 0, 0.1)));
        overflow: hidden;
        color: var(--m3-on-surface);
        transition: box-shadow var(--m3-effects-default), border-color var(--m3-effects-fast), background var(--m3-effects-default);
      }

      /* Full Card Header */
      .header {
        padding: 16px 16px 14px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        border-bottom: 1px solid var(--m3-outline-variant);
      }
      .header-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        flex: 1;
      }
      .header-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .identity-text {
        min-width: 0;
        flex: 1;
      }
      .title-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: 20px;
        font-weight: 600;
        line-height: 1.25;
        margin: 0;
        color: var(--m3-on-surface);
      }
      .subtitle {
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .card-icon-wrap {
        width: 44px;
        height: 44px;
        border-radius: var(--m3-radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        background: var(--m3-primary-container);
        color: var(--m3-on-primary-container);
        border: 1px solid color-mix(in srgb, var(--m3-primary) 30%, transparent);
        --mdc-icon-size: 22px;
        transition: border-radius var(--m3-spatial-fast), background var(--m3-effects-default), color var(--m3-effects-default), border-color var(--m3-effects-fast);
      }
      .card-icon-wrap.active {
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
        color: var(--m3-on-primary);
      }
      .card-icon-wrap.sent {
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-good) 18%, transparent);
        color: var(--m3-good);
        border-color: color-mix(in srgb, var(--m3-good) 45%, transparent);
      }

      .card-content {
        padding: 14px;
        container-type: inline-size;
      }
      .card-content.no-header {
        padding: 14px;
      }

      .composer-body {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 0;
        width: 100%;
        box-sizing: border-box;
      }

      /* M3 Surface Tiles & Typography */
      .m3-tile {
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        border-radius: var(--m3-radius-inner);
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
        box-sizing: border-box;
      }
      .tile-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .tile-top-right {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .tile-kicker {
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--m3-on-surface-variant);
      }
      .tile-heading {
        font-size: 14px;
        font-weight: 700;
        color: var(--m3-on-surface);
      }
      .char-count {
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface-variant);
      }
      .icon-clear-btn {
        position: relative;
        overflow: hidden;
        background: transparent;
        border: none;
        padding: 2px;
        width: 26px;
        height: 26px;
        border-radius: var(--m3-radius-full);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--m3-on-surface-variant);
        cursor: pointer;
        --mdc-icon-size: 16px;
      }
      .icon-clear-btn:hover {
        background: var(--m3-state-hover);
        color: var(--m3-on-surface);
      }

      /* M3 Outlined Inputs */
      .input-container {
        width: 100%;
      }
      textarea.modern-input {
        resize: vertical;
        font-family: inherit;
        min-height: 76px;
      }
      .modern-input {
        width: 100%;
        box-sizing: border-box;
        padding: 12px 14px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        background: transparent;
        border: 1px solid var(--m3-outline);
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

      /* Audio Controls Grid */
      .audio-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
        align-items: center;
      }
      .audio-grid.single {
        grid-template-columns: minmax(0, 1fr);
      }
      @container (max-width: 440px) {
        .audio-grid {
          grid-template-columns: minmax(0, 1fr);
        }
      }
      .audio-col {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
      }

      .select-wrapper {
        position: relative;
        width: 100%;
        min-width: 0;
      }
      .modern-select {
        width: 100%;
        min-height: 44px;
        box-sizing: border-box;
        appearance: none;
        background: transparent;
        border: 1px solid var(--m3-outline);
        padding: 10px 38px 10px 14px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: border-color var(--m3-effects-fast), box-shadow var(--m3-effects-fast);
      }
      .modern-select option {
        background: var(--ha-card-background, var(--m3-surface-low));
        color: var(--m3-on-surface);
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

      /* M3 Expressive Slider Track (Parity with passable-room-card & passable-lighting-card) */
      .slider-row {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 44px;
      }
      .vol-icon {
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: 20px;
        flex-shrink: 0;
      }
      .slider-track {
        position: relative;
        flex: 1;
        min-width: 64px;
        height: 16px;
        border-radius: 8px;
        background: var(--md-sys-color-secondary-container, var(--m3-surface-highest));
        display: flex;
        align-items: center;
      }
      .slider-track::after {
        content: "";
        position: absolute;
        right: 6px;
        top: 50%;
        transform: translateY(-50%);
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: var(--m3-primary);
        pointer-events: none;
        z-index: 1;
      }
      .slider-fill {
        height: 100%;
        border-radius: 8px 2px 2px 8px;
        background: var(--m3-primary);
        pointer-events: none;
        z-index: 1;
      }
      .dimmer-range {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        -webkit-appearance: none;
        appearance: none;
        background: transparent;
        cursor: pointer;
        z-index: 2;
      }
      .dimmer-range::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 4px;
        height: 26px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
        border: none;
        box-shadow: 0 0 0 3px var(--m3-surface-low);
        transition: width var(--m3-effects-fast), height var(--m3-effects-fast);
      }
      .dimmer-range:active::-webkit-slider-thumb {
        width: 2px;
        height: 30px;
      }
      .dimmer-range::-moz-range-thumb {
        width: 4px;
        height: 26px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
        border: none;
        box-shadow: 0 0 0 3px var(--m3-surface-low);
      }
      .dimmer-range:active::-moz-range-thumb {
        width: 2px;
        height: 30px;
      }
      .slider-val {
        font-size: 12.5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface-variant);
        width: 38px;
        text-align: right;
        flex-shrink: 0;
      }

      /* Connected M3E Button Group */
      .segmented-control {
        display: flex;
        background: transparent;
        border: none;
        padding: 0;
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
        padding: 8px 12px;
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 45%, transparent);
        background: var(--m3-surface-highest);
        border-radius: 8px;
        cursor: pointer;
        font-family: inherit;
        font-weight: 600;
        font-size: var(--md-sys-typescale-label-large-size, 13.5px);
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: 18px;
        transition: background var(--m3-effects-default), color var(--m3-effects-fast), border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), border-color var(--m3-effects-fast);
      }
      .segment-btn:first-child {
        border-start-start-radius: var(--m3-radius-full);
        border-end-start-radius: var(--m3-radius-full);
      }
      .segment-btn:last-child {
        border-start-end-radius: var(--m3-radius-full);
        border-end-end-radius: var(--m3-radius-full);
      }
      .segment-btn:hover:not(.active) {
        background: color-mix(in srgb, var(--m3-on-surface) 8%, var(--m3-surface-highest));
        color: var(--m3-on-surface);
      }
      .segment-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.97);
      }
      .segment-btn.active {
        background: var(--m3-secondary-container);
        color: var(--m3-on-secondary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 40%, transparent);
        border-radius: var(--m3-radius-full);
        font-weight: 700;
        box-shadow: var(--md-sys-elevation-level1, 0 1px 4px rgba(0, 0, 0, 0.12));
      }

      /* M3 Pills & Filter Chips */
      .chip-wrap {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .speaker-chips {
        max-height: 180px;
        overflow-y: auto;
      }
      .m3-pill {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 32px;
        padding: 4px 12px;
        border-radius: var(--m3-radius-full);
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        cursor: pointer;
        user-select: none;
        max-width: 100%;
        --mdc-icon-size: 16px;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .m3-pill.compact-pill {
        min-height: 26px;
        padding: 2px 10px;
      }
      .m3-pill:hover {
        border-color: color-mix(in srgb, var(--m3-primary) 45%, transparent);
      }
      .m3-pill:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .m3-pill.primary {
        background: var(--m3-primary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 45%, transparent);
        color: var(--m3-on-primary-container);
      }
      .m3-pill.danger {
        background: color-mix(in srgb, var(--m3-danger) 18%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-danger) 48%, transparent);
        color: var(--m3-danger);
      }
      .pill-truncate {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 170px;
      }

      .m3-circle-btn {
        position: relative;
        overflow: hidden;
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-full);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        color: var(--m3-on-surface);
        cursor: pointer;
        padding: 0;
        flex-shrink: 0;
        --mdc-icon-size: 18px;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .m3-circle-btn.sm {
        width: 32px;
        height: 32px;
        --mdc-icon-size: 16px;
      }
      .m3-circle-btn:hover {
        border-color: var(--m3-primary);
        background: color-mix(in srgb, var(--m3-primary) 12%, var(--m3-surface-highest));
      }
      .m3-circle-btn:active {
        border-radius: var(--m3-radius-md);
        transform: scale(0.92);
      }

      /* List Mode Rows & Checkboxes */
      .list-container {
        background: var(--m3-surface-low);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        border-radius: var(--m3-radius-md);
        padding: 4px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .speaker-list {
        max-height: 200px;
        overflow-y: auto;
      }
      .empty-list {
        padding: 12px;
        text-align: center;
        color: var(--m3-on-surface-variant);
        font-size: 13px;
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
        padding: 8px 12px;
        border-radius: var(--m3-radius-sm);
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

      /* Broadcast Primary CTA */
      .broadcast-btn {
        position: relative;
        overflow: hidden;
        min-height: 46px;
        background: var(--m3-primary);
        color: var(--m3-on-primary);
        border: none;
        padding: 12px 20px;
        border-radius: var(--m3-radius-full);
        font-family: inherit;
        font-size: var(--md-sys-typescale-title-medium-size, 15px);
        font-weight: 700;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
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

      /* COMPACT LAYOUT */
      .compact-wrap {
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        container-type: inline-size;
      }
      .compact-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .compact-identity {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        flex: 1;
        cursor: pointer;
      }
      .compact-title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: 16px;
        font-weight: 700;
        color: var(--m3-on-surface);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .compact-meta {
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        margin-top: 2px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .quick-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 4px 4px 14px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 60%, transparent);
        transition: border-color var(--m3-effects-fast), box-shadow var(--m3-effects-fast);
      }
      .quick-bar:focus-within {
        border-color: var(--m3-primary);
        box-shadow: 0 0 0 1px var(--m3-primary);
      }
      .quick-input {
        flex: 1;
        min-width: 0;
        border: none;
        background: transparent;
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 14px;
        padding: 6px 0;
        outline: none;
      }
      .quick-input::placeholder {
        color: var(--m3-on-surface-variant);
        opacity: 0.8;
      }
      .quick-send-btn {
        position: relative;
        overflow: hidden;
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-full);
        border: none;
        background: var(--m3-primary);
        color: var(--m3-on-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        cursor: pointer;
        --mdc-icon-size: 18px;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), opacity var(--m3-effects-fast);
      }
      .quick-send-btn.sm {
        width: 32px;
        height: 32px;
        --mdc-icon-size: 16px;
      }
      .quick-send-btn:active:not(:disabled) {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.92);
      }
      .quick-send-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .quick-send-btn.sent {
        background: var(--m3-good);
      }

      /* BAR LAYOUT */
      ha-card.bar-card {
        padding: 8px 10px;
      }
      .bar-inner {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .bar-row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .bar-icon-btn {
        position: relative;
        overflow: visible;
        width: 34px;
        height: 34px;
        border-radius: var(--m3-radius-md);
        border: 1px solid color-mix(in srgb, var(--m3-primary) 30%, transparent);
        background: var(--m3-primary-container);
        color: var(--m3-on-primary-container);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        cursor: pointer;
        padding: 0;
        --mdc-icon-size: 18px;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast);
      }
      .bar-icon-btn.sent {
        background: color-mix(in srgb, var(--m3-good) 18%, transparent);
        color: var(--m3-good);
        border-color: color-mix(in srgb, var(--m3-good) 45%, transparent);
      }
      .bar-icon-btn:active {
        transform: scale(0.93);
      }
      .bar-dot {
        position: absolute;
        top: -2px;
        right: -2px;
        width: 8px;
        height: 8px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
        border: 2px solid var(--m3-surface-low);
      }
      .bar-input {
        padding: 6px 8px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 45%, transparent);
      }
      .bar-input:focus {
        border-color: var(--m3-primary);
      }

      /* BENTO SQUARE TILE LAYOUT (Parity with passable-room-card) */
      ha-card.square-card {
        container-type: inline-size;
        aspect-ratio: 1 / 1;
        cursor: pointer;
        position: relative;
        overflow: hidden;
      }
      ha-card.square-card:active {
        transform: scale(0.985);
      }
      ha-card.square-card.state-all {
        border-color: color-mix(in srgb, var(--m3-primary) 50%, transparent);
      }
      ha-card.square-card.state-sent {
        border-color: color-mix(in srgb, var(--m3-good) 55%, transparent);
      }
      .bento-inner {
        position: relative;
        z-index: 1;
        width: 100%;
        height: 100%;
        aspect-ratio: 1 / 1;
        padding: clamp(10px, 7cqi, 16px);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: clamp(6px, 3.5cqi, 10px);
        box-sizing: border-box;
      }
      .bento-header {
        display: flex;
        align-items: center;
        gap: clamp(6px, 4cqi, 10px);
        min-width: 0;
      }
      .bento-icon {
        width: clamp(28px, 19cqi, 38px);
        height: clamp(28px, 19cqi, 38px);
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        background: var(--m3-primary-container);
        color: var(--m3-on-primary-container);
        --mdc-icon-size: clamp(16px, 10.5cqi, 21px);
        transition: border-radius var(--m3-spatial-fast), background var(--m3-effects-default), color var(--m3-effects-default);
      }
      .bento-icon.active {
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
        color: var(--m3-on-primary);
      }
      .bento-icon.sent {
        border-radius: var(--m3-radius-full);
        background: color-mix(in srgb, var(--m3-good) 20%, transparent);
        color: var(--m3-good);
      }
      .bento-title-col {
        min-width: 0;
        flex: 1;
      }
      .bento-title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: clamp(12.5px, 8cqi, 17px);
        font-weight: 700;
        line-height: 1.15;
        color: var(--m3-on-surface);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bento-counts {
        font-size: clamp(10px, 5cqi, 11.5px);
        font-weight: 600;
        color: var(--m3-on-surface-variant);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bento-hero {
        display: flex;
        flex-direction: column;
        gap: clamp(2px, 1.5cqi, 4px);
        min-width: 0;
        margin: auto 0;
      }
      .bento-hero-val {
        font-size: clamp(18px, 13cqi, 28px);
        font-weight: 800;
        line-height: 1.08;
        letter-spacing: -0.02em;
        color: var(--m3-on-surface);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bento-hero-val.active {
        color: var(--m3-primary);
      }
      .bento-hero-val.sent {
        color: var(--m3-good);
      }
      .bento-hero-sub {
        font-size: clamp(10px, 5.8cqi, 12.5px);
        font-weight: 600;
        color: var(--m3-on-surface-variant);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bento-dock {
        display: flex;
        gap: 2px;
        width: 100%;
        min-width: 0;
      }
      .bento-dock-btn {
        position: relative;
        overflow: hidden;
        flex: 1 1 0;
        min-width: 0;
        height: clamp(30px, 19cqi, 38px);
        padding: 0 clamp(6px, 3.8cqi, 10px);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 48%, transparent);
        background: var(--m3-surface-highest);
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: clamp(10px, 5.8cqi, 12px);
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: clamp(3px, 2cqi, 5px);
        cursor: pointer;
        --mdc-icon-size: clamp(13px, 8cqi, 16px);
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .bento-dock-btn:active {
        transform: scale(0.95);
      }
      .bento-dock-btn.left {
        border-radius: var(--m3-radius-full) 8px 8px var(--m3-radius-full);
      }
      .bento-dock-btn.right {
        border-radius: 8px var(--m3-radius-full) var(--m3-radius-full) 8px;
      }
      .bento-dock-btn.active {
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 50%, transparent);
        color: var(--m3-on-primary-container);
      }
      .bento-dock-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
      }

      /* History Tab */
      .history-wrap {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .row-between {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .history-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .history-item {
        gap: 8px;
      }
      .history-msg {
        font-size: 14px;
        font-weight: 600;
        color: var(--m3-on-surface);
        line-height: 1.35;
        word-break: break-word;
      }
      .history-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        font-size: 11.5px;
        color: var(--m3-on-surface-variant);
      }
      .history-actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
      .empty-history {
        align-items: center;
        text-align: center;
        padding: 28px 16px;
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: 32px;
      }

      /* M3 EXPRESSIVE POPUP OVERLAY & SHEET (Parity with passable-room-card & passable-safety-card) */
      @keyframes ha-popup-backdrop-fade-in { from { opacity: 0; } to { opacity: 1; } }
      @keyframes ha-popup-backdrop-fade-out { from { opacity: 1; } to { opacity: 0; } }
      @keyframes ha-popup-dialog-in {
        from { opacity: 0; transform: scale(0.94) translateY(10px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      @keyframes ha-popup-dialog-out {
        from { opacity: 1; transform: scale(1) translateY(0); }
        to { opacity: 0; transform: scale(0.96) translateY(8px); }
      }
      @keyframes ha-popup-sheet-in {
        from { opacity: 0; transform: translateY(100%); }
        to { opacity: 1; transform: translateY(0); }
      }
      @keyframes ha-popup-sheet-out {
        from { opacity: 1; transform: translateY(0); }
        to { opacity: 0; transform: translateY(100%); }
      }

      .popup-overlay {
        position: fixed;
        inset: 0;
        background-color: var(--mdc-dialog-scrim-color, var(--dialog-backdrop-background, rgba(0, 0, 0, 0.32)));
        backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, none));
        -webkit-backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, none));
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        box-sizing: border-box;
        overscroll-behavior: contain;
        z-index: 9999;
        animation: ha-popup-backdrop-fade-in var(--m3-effects-default) forwards;
      }
      .popup-overlay.closing {
        animation: ha-popup-backdrop-fade-out var(--m3-effects-fast) forwards;
      }
      .popup-content {
        background-color: var(--ha-dialog-surface-background, var(--m3-surface-high));
        color: var(--m3-on-surface);
        border: none;
        border-radius: var(--ha-dialog-border-radius, var(--m3-radius-card));
        width: 100%;
        max-width: 640px;
        max-height: 90vh;
        padding: 16px 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-shadow: var(--md-sys-elevation-level3, 0 16px 40px rgba(0, 0, 0, 0.35));
        box-sizing: border-box;
        overflow-x: hidden;
        overscroll-behavior: contain;
        animation: ha-popup-dialog-in var(--m3-spatial-default) forwards;
      }
      .popup-content.closing {
        animation: ha-popup-dialog-out var(--m3-effects-fast) forwards;
      }
      .drag-handle {
        display: none;
      }

      .popup-header {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 10px;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--m3-outline-variant);
        flex-shrink: 0;
      }
      .popup-header-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex: 1;
      }
      .popup-badge-icon {
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        background: var(--m3-primary-container);
        color: var(--m3-on-primary-container);
      }
      .popup-badge-icon.sent {
        background: color-mix(in srgb, var(--m3-good) 16%, transparent);
        color: var(--m3-good);
      }
      .popup-title-stack {
        min-width: 0;
        flex: 1;
      }
      .popup-title-stack h3 {
        margin: 0;
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-title-large-size, 1.15rem);
        font-weight: var(--md-sys-typescale-emphasized-title-large-weight, 600);
        line-height: var(--md-sys-typescale-title-large-line-height, 1.3);
        color: var(--ha-dialog-header-title-color, var(--m3-on-surface));
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .popup-header-sub {
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        font-variant-numeric: tabular-nums;
      }

      .close-button {
        position: relative;
        overflow: hidden;
        background: transparent;
        border: none;
        width: 40px;
        height: 40px;
        padding: 0;
        border-radius: var(--m3-radius-full);
        color: var(--m3-on-surface-variant);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .close-button:hover {
        background-color: var(--m3-state-hover);
        color: var(--m3-on-surface);
      }
      .close-button:active {
        background-color: var(--m3-state-press);
        border-radius: var(--m3-radius-md);
        transform: scale(0.92);
      }
      .close-button ha-icon {
        --mdc-icon-size: 20px;
      }

      /* Connected M3E Popup Tabs */
      .popup-tabs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        background: transparent;
        padding: 0;
        gap: 2px;
        width: 100%;
        box-sizing: border-box;
        flex-shrink: 0;
      }
      .popup-tab {
        position: relative;
        overflow: hidden;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        padding: 8px 4px;
        min-height: 40px;
        border-radius: 8px;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 45%, transparent);
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: 0.75rem;
        line-height: 1.15;
        font-weight: 600;
        text-align: center;
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .popup-tab:first-child {
        border-start-start-radius: var(--m3-radius-full);
        border-end-start-radius: var(--m3-radius-full);
      }
      .popup-tab:last-child {
        border-start-end-radius: var(--m3-radius-full);
        border-end-end-radius: var(--m3-radius-full);
      }
      .popup-tab ha-icon {
        --mdc-icon-size: 16px;
        flex-shrink: 0;
      }
      .popup-tab:hover {
        color: var(--m3-on-surface);
        background: var(--m3-state-hover);
      }
      .popup-tab:active {
        border-radius: 10px;
        transform: scale(0.96);
      }
      .popup-tab.active-tab {
        border-radius: var(--m3-radius-full);
        background: var(--m3-secondary-container);
        color: var(--m3-on-secondary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 40%, transparent);
        font-weight: 700;
        box-shadow: var(--md-sys-elevation-level1, 0 2px 6px rgba(0, 0, 0, 0.14));
      }

      .modal-scroll-area {
        overflow-y: auto;
        overflow-x: hidden;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        touch-action: pan-y;
        max-height: 66vh;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
        width: 100%;
        box-sizing: border-box;
        padding-right: 3px;
        container-type: inline-size;
      }
      .thin-scroll::-webkit-scrollbar {
        width: 5px;
      }
      .thin-scroll::-webkit-scrollbar-thumb {
        background: color-mix(in srgb, var(--m3-on-surface-variant) 35%, transparent);
        border-radius: var(--m3-radius-full);
      }

      /* Toast */
      .toast {
        position: fixed;
        bottom: max(18px, env(safe-area-inset-bottom, 18px));
        left: 50%;
        transform: translateX(-50%) translateY(14px);
        background: var(--md-sys-color-inverse-surface, #313033);
        color: var(--md-sys-color-inverse-on-surface, #f4eff4);
        padding: 10px 16px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        font-size: 13px;
        font-weight: 600;
        pointer-events: none;
        opacity: 0;
        transition: opacity var(--m3-effects-default), transform var(--m3-spatial-fast);
        z-index: 10005;
        display: flex;
        align-items: center;
        gap: 8px;
        max-width: calc(100vw - 32px);
        box-shadow: var(--md-sys-elevation-level3, 0 8px 24px rgba(0, 0, 0, 0.28));
      }
      .toast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @keyframes spin {
        100% {
          transform: rotate(360deg);
        }
      }
      .spin {
        animation: spin 1s linear infinite;
      }

      @media (max-width: 768px) {
        .popup-overlay {
          align-items: flex-end;
          padding: 0;
        }
        .popup-content {
          width: 100%;
          max-width: 100%;
          border-radius: var(--ha-dialog-border-radius, 28px) var(--ha-dialog-border-radius, 28px) 0 0;
          padding-bottom: max(24px, env(safe-area-inset-bottom, 24px));
          animation: ha-popup-sheet-in var(--m3-spatial-default) forwards;
        }
        .popup-content.closing {
          animation: ha-popup-sheet-out var(--m3-effects-fast) forwards;
        }
        .drag-handle {
          display: block;
          width: 36px;
          height: 4px;
          border-radius: 2px;
          background: color-mix(in srgb, var(--m3-on-surface-variant) 40%, transparent);
          margin: 0 auto 4px;
        }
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

// --- VISUAL UI EDITOR ---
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

  _emitConfig(updated) {
    this._config = updated;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: this._config },
        bubbles: true,
        composed: true,
      })
    );
  }

  _valueChanged(ev) {
    if (!this._config || !this.hass) return;
    const target = ev.target;
    const configValue = target.configValue;
    if (!configValue) return;

    let newValue;
    if (ev.detail && ev.detail.value !== undefined) {
      newValue = ev.detail.value;
    } else if (target.type === "checkbox" || target.tagName === "HA-SWITCH") {
      newValue = target.checked;
    } else {
      newValue = target.value;
    }

    const updated = { ...this._config };
    if (
      newValue === "" ||
      newValue === undefined ||
      newValue === null ||
      (Array.isArray(newValue) && newValue.length === 0)
    ) {
      delete updated[configValue];
    } else {
      updated[configValue] = newValue;
    }
    this._emitConfig(updated);
  }

  _updateVolumePct(ev) {
    const raw = Number(ev.target.value);
    const clamped = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 25;
    this._emitConfig({
      ...this._config,
      default_volume: Number((clamped / 100).toFixed(2)),
    });
  }

  _updateChimesCsv(ev) {
    const raw = String(ev.target.value || "");
    const list = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const updated = { ...this._config };
    if (list.length === 0) {
      delete updated.chimes;
    } else {
      updated.chimes = list;
    }
    this._emitConfig(updated);
  }

  _getChimeOptions() {
    if (Array.isArray(this._config?.chimes) && this._config.chimes.length > 0) {
      return this._config.chimes;
    }
    const rawScript = this._config?.script || "script.intelligent_announcement";
    const scriptName = rawScript.startsWith("script.") ? rawScript.slice(7) : rawScript;
    const options = this.hass?.services?.script?.[scriptName]?.fields?.chime?.selector?.select?.options;
    if (Array.isArray(options) && options.length > 0) {
      return options.map((opt) => (typeof opt === "string" ? opt : opt?.value)).filter(Boolean);
    }
    return DEFAULT_CHIMES;
  }

  _addPreset() {
    const list = [...(this._config.quick_messages || [])];
    list.push({ label: "New Preset", message: "", icon: "mdi:bullhorn" });
    this._emitConfig({ ...this._config, quick_messages: list });
  }

  _updatePreset(idx, key, val) {
    const list = [...(this._config.quick_messages || [])];
    const item = { ...(list[idx] || {}) };
    if (val === "" || val === undefined || val === null) {
      delete item[key];
    } else {
      item[key] = val;
    }
    list[idx] = item;
    this._emitConfig({ ...this._config, quick_messages: list });
  }

  _movePreset(idx, dir) {
    const list = [...(this._config.quick_messages || [])];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    this._emitConfig({ ...this._config, quick_messages: list });
  }

  _removePreset(idx) {
    const list = [...(this._config.quick_messages || [])];
    list.splice(idx, 1);
    const updated = { ...this._config };
    if (list.length === 0) {
      delete updated.quick_messages;
    } else {
      updated.quick_messages = list;
    }
    this._emitConfig(updated);
  }

  _addNotifyTarget() {
    const list = [...(this._config.notify_targets || [])];
    list.push({ id: "", name: "", icon: "mdi:account" });
    this._emitConfig({ ...this._config, notify_targets: list });
  }

  _seedDefaultNotifyTargets() {
    this._emitConfig({
      ...this._config,
      notify_targets: DEFAULT_NOTIFY_TARGETS.map((t) => ({ ...t })),
    });
  }

  _clearCustomNotifyTargets() {
    const updated = { ...this._config };
    delete updated.notify_targets;
    this._emitConfig(updated);
  }

  _updateNotifyTarget(idx, key, val) {
    const list = [...(this._config.notify_targets || [])];
    const item = { ...(list[idx] || {}) };
    if (val === "" || val === undefined || val === null) {
      delete item[key];
    } else {
      item[key] = val;
    }
    list[idx] = item;
    this._emitConfig({ ...this._config, notify_targets: list });
  }

  _moveNotifyTarget(idx, dir) {
    const list = [...(this._config.notify_targets || [])];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    this._emitConfig({ ...this._config, notify_targets: list });
  }

  _removeNotifyTarget(idx) {
    const list = [...(this._config.notify_targets || [])];
    list.splice(idx, 1);
    const updated = { ...this._config };
    if (list.length === 0) {
      delete updated.notify_targets;
    } else {
      updated.notify_targets = list;
    }
    this._emitConfig(updated);
  }

  render() {
    if (!this.hass || !this._config) return html``;
    const c = this._config;
    const layout = VALID_LAYOUTS.includes(String(c.layout || "full").toLowerCase())
      ? String(c.layout || "full").toLowerCase()
      : "full";
    const chimeOptions = this._getChimeOptions();
    const volPct = Math.round((Number.isFinite(Number(c.default_volume)) ? Number(c.default_volume) : 0.25) * 100);

    return html`
      <div class="editor-container">
        <details class="section-card" open>
          <summary class="section-header">Layout & Appearance</summary>
          <div class="section-content">
            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Layout Mode</label>
                <select class="input-select" .value=${layout} .configValue=${"layout"} @change=${this._valueChanged}>
                  <option value="full">Full Card (Inline Composer)</option>
                  <option value="compact">Compact (Quick Bar + Popup)</option>
                  <option value="bar">Slim Bar (Single-Row Input)</option>
                  <option value="tile">Bento Square Tile (Opens Popup)</option>
                </select>
              </div>
              <div class="field-col">
                <label class="field-label">Speaker & Notify Picker Style</label>
                <select class="input-select" .value=${c.speaker_style || "chips"} .configValue=${"speaker_style"} @change=${this._valueChanged}>
                  <option value="chips">M3 Filter Chips</option>
                  <option value="list">Checkbox List</option>
                </select>
              </div>
            </div>

            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Title</label>
                <input class="input-text" type="text" placeholder="Home Broadcast" .value=${c.title || ""} .configValue=${"title"} @change=${this._valueChanged} />
              </div>
              <div class="field-col">
                <label class="field-label">Subtitle</label>
                <input class="input-text" type="text" placeholder="Multi-Room Audio Announcement" .value=${c.subtitle || ""} .configValue=${"subtitle"} @change=${this._valueChanged} />
              </div>
            </div>

            <div class="grid-2">
              <ha-selector
                .hass=${this.hass}
                .selector=${{ icon: {} }}
                .value=${c.icon || "mdi:bullhorn"}
                .label=${"Header Icon"}
                .configValue=${"icon"}
                @value-changed=${this._valueChanged}
              ></ha-selector>
              <div class="field-col">
                <label class="field-label">Input Placeholder</label>
                <input class="input-text" type="text" placeholder="Type your announcement..." .value=${c.placeholder || ""} .configValue=${"placeholder"} @change=${this._valueChanged} />
              </div>
            </div>

            ${layout === "full"
              ? html`
                  <div class="toggle-row">
                    <span>Show Card Header</span>
                    <ha-switch .checked=${c.show_header !== false} .configValue=${"show_header"} @change=${this._valueChanged}></ha-switch>
                  </div>
                `
              : nothingTemplate}
            <div class="toggle-row">
              <span>Show Chime Selector</span>
              <ha-switch .checked=${c.show_chime !== false} .configValue=${"show_chime"} @change=${this._valueChanged}></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Show Volume Slider</span>
              <ha-switch .checked=${c.show_volume !== false} .configValue=${"show_volume"} @change=${this._valueChanged}></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Show Target Speakers</span>
              <ha-switch .checked=${c.show_speakers !== false} .configValue=${"show_speakers"} @change=${this._valueChanged}></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Show Notifications</span>
              <ha-switch .checked=${c.show_notifications !== false} .configValue=${"show_notifications"} @change=${this._valueChanged}></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Show Recent History Tab (Popup)</span>
              <ha-switch .checked=${c.show_history !== false} .configValue=${"show_history"} @change=${this._valueChanged}></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Close Popup After Send</span>
              <ha-switch .checked=${c.close_on_send !== false} .configValue=${"close_on_send"} @change=${this._valueChanged}></ha-switch>
            </div>
          </div>
        </details>

        <details class="section-card">
          <summary class="section-header">Script & Audio Defaults</summary>
          <div class="section-content">
            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "script" } }}
              .value=${c.script || "script.intelligent_announcement"}
              .label=${"Broadcast Script"}
              .configValue=${"script"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Default Chime</label>
                <select class="input-select" .value=${c.chime || "chord"} .configValue=${"chime"} @change=${this._valueChanged}>
                  ${chimeOptions.map((opt) => html`<option value="${opt}">${formatLabel(opt)}</option>`)}
                </select>
              </div>
              <div class="field-col">
                <label class="field-label">Default Volume (%)</label>
                <input class="input-text" type="number" min="0" max="100" step="5" .value=${String(volPct)} @change=${this._updateVolumePct} />
              </div>
            </div>

            <div class="field-col">
              <label class="field-label">Default Speaker Mode</label>
              <select class="input-select" .value=${c.default_mode || "intelligent"} .configValue=${"default_mode"} @change=${this._valueChanged}>
                <option value="intelligent">Intelligent (Occupied Rooms)</option>
                <option value="all">Whole House</option>
              </select>
            </div>

            <div class="field-col">
              <label class="field-label">Custom Chimes Override (comma-separated, optional)</label>
              <input
                class="input-text"
                type="text"
                placeholder="Auto from script or built-in list"
                .value=${Array.isArray(c.chimes) ? c.chimes.join(", ") : ""}
                @change=${this._updateChimesCsv}
              />
            </div>
          </div>
        </details>

        <details class="section-card">
          <summary class="section-header">Target Speakers</summary>
          <div class="section-content">
            <ha-selector
              .hass=${this.hass}
              .selector=${{ label: {} }}
              .value=${c.speaker_label || ""}
              .label=${"Filter Speakers by Label (Optional)"}
              .configValue=${"speaker_label"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "media_player", multiple: true } }}
              .value=${c.speakers || []}
              .label=${"Explicit Speakers (Overrides Label)"}
              .configValue=${"speakers"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <ha-selector
              .hass=${this.hass}
              .selector=${{ entity: { domain: "media_player", multiple: true } }}
              .value=${c.exclude_speakers || []}
              .label=${"Exclude Speakers"}
              .configValue=${"exclude_speakers"}
              @value-changed=${this._valueChanged}
            ></ha-selector>

            <div class="toggle-row">
              <span>Hide Music Assistant (_ma) Duplicates</span>
              <ha-switch .checked=${Boolean(c.hide_ma_duplicates)} .configValue=${"hide_ma_duplicates"} @change=${this._valueChanged}></ha-switch>
            </div>
          </div>
        </details>

        <details class="section-card">
          <summary class="section-header">Quick Message Presets (${(c.quick_messages || []).length})</summary>
          <div class="section-content">
            <div class="toggle-row">
              <span>Show Quick Presets</span>
              <ha-switch .checked=${c.show_presets !== false} .configValue=${"show_presets"} @change=${this._valueChanged}></ha-switch>
            </div>

            <div class="field-col">
              <label class="field-label">Preset Tap Behavior</label>
              <select class="input-select" .value=${c.preset_action || "fill"} .configValue=${"preset_action"} @change=${this._valueChanged}>
                <option value="fill">Fill Message Input</option>
                <option value="send">Send Immediately</option>
              </select>
            </div>

            <div class="row-between">
              <span class="field-label">Configured Presets</span>
              <button type="button" class="btn-small" @click=${this._addPreset}>+ Add Preset</button>
            </div>

            ${(c.quick_messages || []).map(
              (preset, idx) => html`
                <div class="item-card">
                  <div class="row-between">
                    <span class="field-label">Preset ${idx + 1}: ${preset.label || "Untitled"}</span>
                    <div class="btn-group">
                      <button type="button" class="btn-small" @click=${() => this._movePreset(idx, -1)}>↑</button>
                      <button type="button" class="btn-small" @click=${() => this._movePreset(idx, 1)}>↓</button>
                      <button type="button" class="btn-small danger" @click=${() => this._removePreset(idx)}>✕</button>
                    </div>
                  </div>
                  <div class="grid-2">
                    <input class="input-text" type="text" placeholder="Chip Label (e.g. Dinner)" .value=${preset.label || ""} @change=${(e) => this._updatePreset(idx, "label", e.target.value)} />
                    <input class="input-text" type="text" placeholder="Icon (mdi:silverware-fork-knife)" .value=${preset.icon || ""} @change=${(e) => this._updatePreset(idx, "icon", e.target.value)} />
                  </div>
                  <div class="grid-2">
                    <input class="input-text" type="text" placeholder="Announcement message" .value=${preset.message || ""} @change=${(e) => this._updatePreset(idx, "message", e.target.value)} />
                    <select class="input-select" .value=${preset.chime || ""} @change=${(e) => this._updatePreset(idx, "chime", e.target.value)}>
                      <option value="">Use Selected Chime</option>
                      ${chimeOptions.map((opt) => html`<option value="${opt}">${formatLabel(opt)}</option>`)}
                    </select>
                  </div>
                </div>
              `
            )}
          </div>
        </details>

        <details class="section-card">
          <summary class="section-header">Notification Targets (${(c.notify_targets || []).length || "Auto"})</summary>
          <div class="section-content">
            <div class="hint-text">
              Leave empty to auto-detect recipients from your script's <code>notify_target</code> options.
            </div>

            <div class="toggle-row">
              <span>Show "All" Shortcut</span>
              <ha-switch .checked=${c.show_notify_all !== false} .configValue=${"show_notify_all"} @change=${this._valueChanged}></ha-switch>
            </div>

            <div class="row-between">
              <div class="btn-group">
                <button type="button" class="btn-small" @click=${this._addNotifyTarget}>+ Add Recipient</button>
                ${(c.notify_targets || []).length === 0
                  ? html`<button type="button" class="btn-small" @click=${this._seedDefaultNotifyTargets}>Customize Defaults</button>`
                  : html`<button type="button" class="btn-small danger" @click=${this._clearCustomNotifyTargets}>Reset to Auto</button>`}
              </div>
            </div>

            ${(c.notify_targets || []).map(
              (target, idx) => html`
                <div class="item-card">
                  <div class="row-between">
                    <span class="field-label">Recipient ${idx + 1}: ${target.name || target.id || "New"}</span>
                    <div class="btn-group">
                      <button type="button" class="btn-small" @click=${() => this._moveNotifyTarget(idx, -1)}>↑</button>
                      <button type="button" class="btn-small" @click=${() => this._moveNotifyTarget(idx, 1)}>↓</button>
                      <button type="button" class="btn-small danger" @click=${() => this._removeNotifyTarget(idx)}>✕</button>
                    </div>
                  </div>
                  <div class="grid-3">
                    <input class="input-text" type="text" placeholder="ID (e.g. myles)" .value=${target.id || ""} @change=${(e) => this._updateNotifyTarget(idx, "id", e.target.value)} />
                    <input class="input-text" type="text" placeholder="Display Name" .value=${target.name || ""} @change=${(e) => this._updateNotifyTarget(idx, "name", e.target.value)} />
                    <input class="input-text" type="text" placeholder="Icon (mdi:account)" .value=${target.icon || ""} @change=${(e) => this._updateNotifyTarget(idx, "icon", e.target.value)} />
                  </div>
                </div>
              `
            )}
          </div>
        </details>
      </div>
    `;
  }

  static get styles() {
    return css`
      :host {
        font-family: var(--ha-font-family-body, var(--font-family, inherit));
        --m3-surface-low: var(--md-sys-color-surface-container-low, var(--card-background-color, #fff));
        --m3-surface: var(--md-sys-color-surface-container, rgba(128, 128, 128, 0.08));
        --m3-on-surface: var(--md-sys-color-on-surface, var(--primary-text-color));
        --m3-on-surface-variant: var(--md-sys-color-on-surface-variant, var(--secondary-text-color));
        --m3-outline-variant: var(--md-sys-color-outline-variant, var(--divider-color, rgba(128, 128, 128, 0.22)));
        --m3-primary: var(--md-sys-color-primary, var(--primary-color, #03a9f4));
        --m3-radius-lg: var(--md-sys-shape-corner-large, 16px);
        --m3-focus-ring: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--m3-primary)));
      }
      select:focus-visible,
      input:focus-visible,
      summary:focus-visible,
      button:focus-visible {
        outline: var(--m3-focus-ring);
        outline-offset: 2px;
      }
      .editor-container {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 8px 0;
        color: var(--m3-on-surface);
      }
      .section-card {
        border: 1px solid var(--m3-outline-variant);
        border-radius: var(--m3-radius-lg);
        background: var(--m3-surface);
        overflow: hidden;
      }
      .section-header {
        padding: 12px 14px;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
        color: var(--m3-on-surface);
      }
      .section-content {
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        border-top: 1px solid var(--m3-outline-variant);
      }
      .grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .grid-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
      }
      .field-col {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }
      .field-label {
        font-size: 12px;
        font-weight: 600;
        color: var(--m3-on-surface-variant);
      }
      .input-select,
      .input-text {
        min-height: 40px;
        padding: 8px 10px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        border: 1px solid var(--md-sys-color-outline, var(--m3-outline-variant));
        background: transparent;
        color: var(--m3-on-surface);
        font-family: inherit;
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
      }
      .input-select option {
        background: var(--ha-card-background, var(--m3-surface-low));
        color: var(--m3-on-surface);
      }
      .toggle-row,
      .row-between {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 13px;
        font-weight: 500;
        gap: 8px;
      }
      .btn-group {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .btn-small {
        padding: 5px 10px;
        border-radius: 9999px;
        border: 1px solid var(--m3-outline-variant);
        background: transparent;
        color: var(--m3-on-surface);
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .btn-small.danger {
        color: var(--error-color, #dc2626);
      }
      .item-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px;
        border: 1px solid var(--m3-outline-variant);
        border-radius: 12px;
      }
      .hint-text {
        font-size: 12px;
        color: var(--m3-on-surface-variant);
        line-height: 1.4;
      }
      @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
          animation-duration: 0.01ms !important;
          transition-duration: 0.01ms !important;
        }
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
if (!window.customCards.some((c) => c.type === "passable-home-broadcast-card")) {
  window.customCards.push({
    type: "passable-home-broadcast-card",
    name: "Passable Home Broadcast Card",
    preview: true,
    description:
      "Material 3 Expressive multi-room broadcast card with Full, Compact, Bar, and Bento Tile layouts, visual editor, quick presets, and recent history.",
    documentationURL:
      "https://github.com/GBear09/passable-home-broadcast-card",
  });
}
