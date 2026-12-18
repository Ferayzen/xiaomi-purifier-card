const MODES = { auto: "Automatik", sleep: "Schlaf", manual: "Manuell" };
const PRESETS = { auto: ["Automatisch", "Auto", "Automatic"], sleep: ["Schlaf", "Sleep"], manual: ["Manuell", "Manual"] };

const COMMON_ENTITIES = {
  pm25: "sensor.pm2_5_density_p_3_4",
  humidity: "sensor.relative_humidity_p_3_1",
  filter_life: "sensor.filter_life_level_p_4_1",
  filter_used: "sensor.filter_used_time_p_4_3",
  fault: "sensor.fault_p_2_2",
  child_lock: "switch.physical_controls_locked_p_8_1",
};

const MODELS = {
  "zhimi.airp.mb5": {
    favorite: "number.favorite_level_p_9_5",
    temperature: "sensor.temperature_p_3_7",
    filter_left: "sensor.filter_left_time_p_4_4",
    rpm: "sensor.moto_speed_rpm_p_9_1",
    brightness: "select.brightness_p_13_2",
    sound: "switch.alarm_p_6_1",
    ionizer: "switch.anion_p_2_6",
  },
  "xiaomi.airp.mb6": {
    favorite: "select.fan_level_p_9_1",
    temperature: "sensor.temperature_p_3_2",
    hcho: "sensor.hcho_density_p_3_6",
    pm1: "sensor.pm1_p_3_9",
    pm10: "sensor.pm10_density_p_3_5",
    air_quality: "sensor.air_quality_p_3_3",
    filter_left: "sensor.filter_left_time_p_4_2",
    rpm: "sensor.motor_rpm_feedback_p_13_4",
    brightness: "select.brightness_p_6_2",
    display: "switch.on_p_6_1",
    sound: "switch.alarm_p_7_1",
    uv: "switch.uv_p_2_6",
  },
};

const deviceName = (device) => device?.name_by_user || device?.name;
const displayName = (name) => typeof name === "string" ? name.trim() : "";
const supported = (device) => Object.hasOwn(MODELS, device?.model);

function findPreset(fan, mode) {
  const choices = fan?.attributes.preset_modes;
  if (!Array.isArray(choices)) return PRESETS[mode][0];
  return choices.find((choice) => PRESETS[mode].some((alias) => alias.toLowerCase() === choice.toLowerCase()));
}

export function matchDeviceEntities(model, entries) {
  const selectors = { ...COMMON_ENTITIES, ...MODELS[model] };
  const signature = (entry) => (entry.unique_id || entry.entity_id).toLowerCase().replace(/[- ]/g, "_");
  const find = (domain, suffix) => entries.find((entry) =>
    entry.entity_id.startsWith(domain + ".") && signature(entry).endsWith("_" + suffix)
  )?.entity_id;
  const entity = find("fan", "s_2_air_purifier");
  const entities = {};
  for (const [key, selector] of Object.entries(selectors)) {
    const [domain, suffix] = selector.split(".");
    const entityId = find(domain, suffix);
    if (entityId) entities[key] = entityId;
  }
  return { entity, entities };
}

const METRICS = {
  pm25: "PM2,5", temperature: "Temperatur", humidity: "Luftfeuchte",
  hcho: "Formaldehyd", pm1: "PM1", pm10: "PM10", air_quality: "Luftqualität",
  filter_life: "Filterzustand", filter_left: "Restlaufzeit", filter_used: "Betriebszeit",
  rpm: "Motordrehzahl", fault: "Gerätestatus",
};

const SETTINGS = {
  display: "Display", brightness: "Displayhelligkeit", sound: "Signalton",
  child_lock: "Kindersicherung", ionizer: "Ionisator", uv: "UV",
};

const available = (state) => Boolean(state && !["unknown", "unavailable"].includes(state.state));

export function favoriteOptions(state) {
  if (!available(state)) return [];
  const { options, min, max, step = 1 } = state.attributes;
  if (state.entity_id.startsWith("select.")) return Array.isArray(options) ? options.map(String) : [];
  if (!state.entity_id.startsWith("number.") ||
      ![min, max, step].every(Number.isFinite) || step <= 0 || max < min) return [];
  const count = Math.floor((max - min) / step + 1e-8) + 1;
  if (count > 201) return [];
  return Array.from({ length: count }, (_, index) => String(Number((min + index * step).toFixed(8))));
}

export function favoriteAction(state, value) {
  if (!favoriteOptions(state).includes(value)) return null;
  const target = { entity_id: state.entity_id };
  return state.entity_id.startsWith("number.")
    ? ["number", "set_value", { ...target, value: Number(value) }]
    : ["select", "select_option", { ...target, option: value }];
}

const template = document.createElement("template");
template.innerHTML = `
  <style>
    :host {
      display: block;
      --surface: var(--ha-card-background, var(--card-background-color, #fff));
      --ink: var(--primary-text-color, #182820);
      --muted: var(--secondary-text-color, #53665c);
      --accent: var(--primary-color, #087966);
      --line: var(--divider-color, #dce5df);
      --soft: color-mix(in srgb, var(--accent) 10%, var(--surface));
    }
    [hidden] { display: none !important; }
    .setup-status { padding: 14px; color: var(--muted); }
    button, select, input { font: inherit; color: inherit; }
    button, summary, select { cursor: pointer; }
    button:disabled, select:disabled, input:disabled { cursor: default; opacity: .58; }
    :is(button, a, summary, select, input):focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    .tile {
      appearance: none; display: grid; width: 100%; gap: 12px; text-align: start;
      padding: 14px; border: 0; border-radius: inherit; background: transparent; color: var(--ink);
      container-type: inline-size;
    }
    .tile:hover { background: color-mix(in srgb, var(--accent) 5%, transparent); }
    .tile-head, .heading, .row { display: flex; align-items: center; gap: 10px; }
    .tile-head > div, .heading > div, .row > span { flex: 1; min-width: 0; }
    .tile-head strong {
      display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
      overflow: hidden; overflow-wrap: anywhere; line-height: 1.2;
    }
    .icon { display: grid; place-items: center; flex: none; width: 36px; height: 36px;
      border-radius: 12px; color: var(--accent); background: var(--soft); }
    .status, dt, .hint { color: var(--muted); font-size: .79rem; }
    .chevron { flex: none; color: var(--muted); }
    dl { margin: 0; }
    .tile-values { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 10px; }
    dd { margin: 2px 0 0; font-weight: 650; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .tile-values dd { font-size: .91rem; }
    .history-value {
      display: inline-flex; align-items: center; gap: 4px; max-width: 100%; padding: 3px 4px;
      margin: -3px -4px; border-radius: 6px; color: inherit;
      text-decoration: none; overflow-wrap: anywhere;
    }
    .history-value:hover { background: var(--soft); }
    .history-value ha-icon { flex: none; color: var(--accent); --mdc-icon-size: 15px; }
    dialog {
      --popup-surface: var(--ha-dialog-surface-background, var(--surface));
      --popup-blur: var(--ha-dialog-surface-backdrop-filter, var(--ha-card-backdrop-filter, none));
      box-sizing: border-box; padding: 0; width: min(580px, calc(100% - 24px));
      max-height: min(86dvh, 790px); border: 1px solid var(--line); border-radius: 22px;
      background: var(--popup-surface); color: var(--ink); box-shadow: 0 24px 80px #0005;
      -webkit-backdrop-filter: var(--popup-blur);
      backdrop-filter: var(--popup-blur);
    }
    dialog::backdrop { background: #101b1c88; }
    .heading { position: sticky; top: 0; z-index: 1; padding: 16px 20px;
      background: var(--popup-surface); border-bottom: 1px solid var(--line); }
    h2 { font-size: 1.24rem; line-height: 1.2; margin: 0 0 3px; overflow-wrap: anywhere; }
    h3 { font-size: .97rem; margin: 0 0 11px; }
    .content { display: grid; gap: 14px; padding: 16px 20px 20px; }
    section, details { padding: 14px; border: 1px solid var(--line); border-radius: 15px; }
    .control { display: grid; gap: 12px; }
    .modes { display: flex; flex-wrap: wrap; gap: 7px; }
    .pill, select { padding: 7px 10px; min-height: 36px; border: 1px solid var(--line);
      border-radius: 10px; background: var(--surface); }
    .pill[aria-pressed="true"] { border-color: var(--accent); background: var(--soft); }
    .power, .close {
      display: grid; place-items: center; flex: none; width: 44px; height: 44px;
      padding: 0; border-radius: 10px; background: transparent;
    }
    .power { border: 1px solid var(--line); color: var(--muted); }
    .power[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); background: var(--soft); }
    .close { border: 0; }
    .favorite { display: grid; gap: 6px; }
    .favorite label { font-weight: 600; }
    .favorite output { font-weight: 650; font-variant-numeric: tabular-nums; }
    input[type="range"] { width: 100%; margin: 0; accent-color: var(--accent); min-height: 28px; }
    .details-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 12px 10px; }
    summary { font-weight: 650; }
    details .row { padding-top: 10px; }
    .error { margin: 0; color: var(--error-color, #a63d22); }
    @container (max-width: 190px) {
      .tile-head { gap: 8px; }
      .tile-head .icon { width: 30px; height: 30px; }
      .chevron { display: none; }
    }
    @media (max-width: 450px) {
      dialog { width: calc(100% - 12px); max-width: none; margin: auto auto max(6px, env(safe-area-inset-bottom)); max-height: 91dvh; }
      .heading, .content { padding-inline: 13px; }
    }
  </style>
  <ha-card>
    <div class="setup-status" role="status" hidden></div>
    <button class="tile" type="button" aria-haspopup="dialog">
      <div class="tile-head">
        <span class="icon"><ha-icon icon="mdi:air-purifier"></ha-icon></span>
        <div><strong data-name></strong><span class="status" data-status></span></div>
        <ha-icon class="chevron" icon="mdi:chevron-right"></ha-icon>
      </div>
      <dl class="tile-values"></dl>
    </button>
  </ha-card>
  <dialog aria-labelledby="purifier-title">
    <div class="heading">
      <span class="icon"><ha-icon icon="mdi:air-purifier"></ha-icon></span>
      <div><h2 id="purifier-title" data-name></h2><span class="status" data-status></span></div>
      <button class="power" type="button" aria-label="Luftreiniger ein/aus"><ha-icon icon="mdi:power" aria-hidden="true"></ha-icon></button>
      <button class="close" type="button" aria-label="Schließen" autofocus><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button>
    </div>
    <div class="content">
      <section class="control" aria-label="Steuerung">
        <div class="modes" role="group" aria-label="Betriebsmodus"></div>
        <div class="favorite">
          <div class="row"><span><label for="favorite-level">Lüfterstufe</label></span><output for="favorite-level"></output></div>
          <input type="range" id="favorite-level" min="0" step="1" aria-describedby="favorite-hint">
          <div id="favorite-hint" class="hint"></div>
        </div>
        <p class="error" role="status" hidden></p>
      </section>
      <section><h3>Luftqualität</h3><dl class="details-grid air"></dl></section>
      <section class="filter-section"><h3>Filter</h3><dl class="details-grid filter"></dl></section>
      <details class="settings-section"><summary>Geräteeinstellungen</summary><div class="settings"></div></details>
      <details class="diagnostics-section"><summary>Geräteinformationen</summary><dl class="details-grid diagnostics"></dl></details>
    </div>
  </dialog>
`;

const get = (root, selector) => root.querySelector(selector);
const CARD_TYPE = "xiaomi-home-purifier-card";
const EDITOR_TYPE = `${CARD_TYPE}-editor`;
const POPUP_HISTORY_KEY = "xiaomiHomePurifierPopup";

class XiaomiPurifierCard extends HTMLElement {
  static getConfigElement() { return document.createElement(EDITOR_TYPE); }
  static getStubConfig() { return {}; }

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    this.root.append(template.content.cloneNode(true));
    this.dialog = get(this.root, "dialog");
    this.tile = get(this.root, ".tile");
    this.setupStatus = get(this.root, ".setup-status");
    this.slider = get(this.root, "input");
    this.output = get(this.root, "output");
    this.power = get(this.root, ".power");
    this.error = get(this.root, ".error");
    this.modeButtons = new Map();
    this.settingControls = new Map();
    this.metricFields = new Map();
    this.pending = new Set();
    this.editingLevel = false;

    this.tile.addEventListener("click", () => this.openPopup());
    get(this.root, ".close").addEventListener("click", () => this.closePopup());
    this.dialog.addEventListener("click", (event) => {
      if (event.target !== this.dialog) return;
      const { left, right, top, bottom } = this.dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) this.closePopup();
    });
    this.dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      this.closePopup();
    });
    this.dialog.addEventListener("close", () => {
      if (this.dialog.open) return;
      this.editingLevel = false;
      this.render();
    });
    this.power.addEventListener("click", () => {
      this.run("power", "fan", this.fan.state === "on" ? "turn_off" : "turn_on", { entity_id: this.config.entity });
    });
    for (const [mode, label] of Object.entries(MODES)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pill";
      button.textContent = label;
      button.addEventListener("click", () => {
        const preset_mode = this.preset(mode);
        if (preset_mode) this.run("mode", "fan", "set_preset_mode", { entity_id: this.config.entity, preset_mode });
      });
      get(this.root, ".modes").append(button);
      this.modeButtons.set(mode, button);
    }
    this.slider.addEventListener("input", () => {
      this.editingLevel = true;
      const value = this.levelOptions[Number(this.slider.value)];
      this.output.textContent = value;
      this.slider.setAttribute("aria-valuetext", value);
    });
    this.slider.addEventListener("pointercancel", () => {
      this.editingLevel = false;
      this.render();
    });
    this.slider.addEventListener("change", () => {
      this.editingLevel = false;
      const action = favoriteAction(this.entity("favorite"), this.levelOptions[Number(this.slider.value)]);
      if (action) this.run("level", ...action);
    });
  }

  openPopup() {
    if (this.dialog.open || this.popup) return;
    this.error.hidden = true;
    this.dialog.showModal();

    const listeners = new AbortController();
    const url = window.location.href;
    const state = window.history.state;
    // Reuse a popup entry if Forward brought us back to it.
    const marker = state?.[POPUP_HISTORY_KEY] ?? Math.random().toString(36);
    this.popup = { listeners, url, marker, closing: false };
    if (!state?.[POPUP_HISTORY_KEY]) {
      try {
        window.history.pushState({ ...state, [POPUP_HISTORY_KEY]: marker }, "");
      } catch {
        this.popup.marker = null;
      }
    }

    const options = { signal: listeners.signal };
    window.addEventListener("popstate", () => {
      if (!this.isPopupHistoryEntry()) this.dismissPopup();
    }, options);
    window.addEventListener("pagehide", () => this.dismissPopup(), options);
    window.addEventListener("location-changed", () => {
      if (window.location.href !== url) this.dismissPopup();
    }, options);
  }

  isPopupHistoryEntry() {
    return this.popup?.marker != null &&
      window.location.href === this.popup.url &&
      window.history.state?.[POPUP_HISTORY_KEY] === this.popup.marker;
  }

  closePopup() {
    if (this.popup?.closing) return;
    if (this.isPopupHistoryEntry()) {
      this.popup.closing = true;
      window.history.back();
      return;
    }
    this.dismissPopup();
  }

  dismissPopup() {
    this.popup?.listeners.abort();
    this.popup = null;
    if (this.dialog.open) this.dialog.close();
  }

  disconnectedCallback() {
    this.closePopup();
  }

  setConfig(config) {
    this.sourceConfig = config;
    this.deviceRegistry = null;
    this.entityRegistry = null;
    if (config.device || !config.entity) {
      this.config = null;
      this.showSetup(config.device ? "Gerät wird geladen …" : "Wähle einen Xiaomi-Luftreiniger aus.");
      this.resolveDevice();
      return;
    }
    if (!config.entity?.startsWith("fan.") || !config.entities?.favorite ||
        !Object.keys(MODES).every((mode) => typeof config.modes?.[mode] === "string" && config.modes[mode])) {
      throw new Error("Bitte Lüfter, Favoriten-Entität und die drei Betriebsmodi konfigurieren.");
    }
    this.applyConfig(config);
  }

  showSetup(message = "") {
    this.setupStatus.textContent = message;
    this.setupStatus.hidden = !message;
    this.tile.hidden = Boolean(message);
    if (message) this.closePopup();
  }

  async resolveDevice() {
    const source = this.sourceConfig;
    const hass = this._hass;
    if (!source?.device || !hass?.devices || !hass.entities) return;
    if (this.deviceRegistry === hass.devices && this.entityRegistry === hass.entities) return;
    this.deviceRegistry = hass.devices;
    this.entityRegistry = hass.entities;
    const device = hass.devices[source.device];
    if (!supported(device)) {
      this.config = null;
      this.showSetup("Das ausgewählte Gerät ist kein unterstützter Xiaomi-Luftreiniger.");
      return;
    }
    const snapshot = hass.entities;
    const linked = Object.values(snapshot).filter((entry) => entry.device_id === device.id && entry.platform === "xiaomi_home");
    if (!linked.length) {
      this.config = null;
      this.showSetup("Keine aktiven Xiaomi-Home-Entitäten für dieses Gerät gefunden.");
      return;
    }
    let full = {};
    try {
      full = await hass.callWS({ type: "config/entity_registry/get_entries", entity_ids: linked.map((entry) => entry.entity_id) });
    } catch {
      // Older registries can still be resolved using the integration's original entity IDs.
    }
    if (this.sourceConfig !== source || this.entityRegistry !== snapshot || this.deviceRegistry !== hass.devices) return;
    const matched = matchDeviceEntities(device.model, linked.map((entry) => full?.[entry.entity_id] ?? entry));
    if (!matched.entity) {
      this.config = null;
      this.showSetup("Die Lüfter-Entität des ausgewählten Geräts wurde nicht gefunden.");
      return;
    }
    const name = displayName(source.name) || deviceName(device);
    if (this.config?.entity === matched.entity && this.config?.name === name &&
        JSON.stringify(this.config.entities) === JSON.stringify(matched.entities)) return;
    this.applyConfig({ ...matched, name });
  }

  applyConfig(config) {
    this.config = config;
    this.showSetup();
    this.editingLevel = false;
    this.createFields(".tile-values", ["level", "temperature", "pm25", "hcho"]);
    this.createFields(".air", ["pm25", "temperature", "humidity", "pm1", "pm10", "hcho", "air_quality"]);
    this.createFields(".filter", ["filter_life", "filter_left", "filter_used"]);
    this.createFields(".diagnostics", ["rpm", "fault"]);
    for (const [key, selector] of [["filter_life", ".filter-section"], ["rpm", ".diagnostics-section"]]) {
      const group = key === "filter_life" ? ["filter_life", "filter_left", "filter_used"] : ["rpm", "fault"];
      get(this.root, selector).hidden = !group.some((metric) => config.entities[metric]);
    }
    this.createSettings();
    this.render();
  }

  set hass(hass) {
    this._hass = hass;
    this.resolveDevice();
    this.render();
  }

  getCardSize() { return 3; }
  getGridOptions() { return { columns: 6, rows: "auto", min_columns: 3 }; }
  get fan() { return this._hass?.states[this.config.entity]; }
  entity(key) { return this._hass?.states[this.config.entities[key]]; }
  preset(mode) { return this.config.modes?.[mode] ?? findPreset(this.fan, mode); }

  createFields(selector, keys) {
    const list = get(this.root, selector);
    list.replaceChildren();
    const fields = new Map();
    for (const key of keys.filter((key) => key === "level" || this.config.entities[key])) {
      const group = document.createElement("div");
      const name = document.createElement("dt");
      const value = document.createElement("dd");
      name.textContent = METRICS[key] ?? "Lüfterstufe";
      const text = document.createElement("span");
      if (selector === ".tile-values") {
        value.append(text);
      } else {
        const link = document.createElement("a");
        link.className = "history-value";
        const params = new URLSearchParams({ entity_id: this.config.entities[key], back: "1" });
        link.href = `/history?${params}`;
        link.title = `Verlauf anzeigen: ${METRICS[key]}`;
        link.addEventListener("click", (event) => {
          if (event.defaultPrevented || event.button !== 0 ||
              event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
              !this.isPopupHistoryEntry()) return;
          event.preventDefault();
          // Use the popup entry for the destination so Back returns to the dashboard.
          window.location.replace(link.href);
        });
        const icon = document.createElement("ha-icon");
        icon.setAttribute("icon", "mdi:chart-line");
        icon.setAttribute("aria-hidden", "true");
        link.append(text, icon);
        value.append(link);
      }
      fields.set(key, text);
      group.append(name, value);
      list.append(group);
    }
    this.metricFields.set(selector, fields);
  }

  createSettings() {
    const settings = get(this.root, ".settings");
    settings.replaceChildren();
    this.settingControls.clear();
    for (const [key, label] of Object.entries(SETTINGS)) {
      const id = this.config.entities[key];
      if (!id) continue;
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("span");
      name.textContent = label;
      const isSelect = id.startsWith("select.");
      const control = document.createElement(isSelect ? "select" : "button");
      control.setAttribute("aria-label", label);
      if (isSelect) {
        control.addEventListener("change", () => {
          this.run(key, "select", "select_option", { entity_id: id, option: control.value });
        });
      } else {
        control.className = "pill";
        control.type = "button";
        control.addEventListener("click", () => {
          this.run(key, "switch", this.entity(key).state === "on" ? "turn_off" : "turn_on", { entity_id: id });
        });
      }
      row.append(name, control);
      settings.append(row);
      this.settingControls.set(key, control);
    }
    get(this.root, ".settings-section").hidden = !this.settingControls.size;
  }

  format(state, key) {
    if (!available(state)) return "—";
    if (key === "fault" && state.state === "No Faults") return "Kein Fehler";
    if (key === "rpm" && !state.attributes.unit_of_measurement) {
      return new Intl.NumberFormat(this._hass?.language || "de").format(Number(state.state)) + " U/min";
    }
    return this._hass.formatEntityState?.(state) ??
      [state.state, state.attributes.unit_of_measurement].filter(Boolean).join(" ");
  }

  render() {
    if (!this.config || !this._hass) return;
    const fan = this.fan;
    const running = fan?.state === "on";
    const online = available(fan);
    const activeMode = Object.keys(MODES).find((mode) => fan?.attributes.preset_mode && this.preset(mode) === fan.attributes.preset_mode);
    const status = !online ? "Nicht verfügbar" : !running ? "Aus" : MODES[activeMode] ?? "An";
    const deviceId = this._hass.entities?.[this.config.entity]?.device_id;
    const name = displayName(this.config.name) || deviceName(this._hass.devices?.[deviceId]) ||
      fan?.attributes.friendly_name || "Luftreiniger";
    this.root.querySelectorAll("[data-name]").forEach((item) => { item.textContent = name; });
    this.tile.title = name;
    this.root.querySelectorAll("[data-status]").forEach((item) => { item.textContent = status; });

    this.power.title = !online ? "Luftreiniger nicht verfügbar" :
      running ? "Luftreiniger ausschalten" : "Luftreiniger einschalten";
    this.power.setAttribute("aria-pressed", String(running));
    this.power.disabled = !online || this.pending.has("power") || this.pending.has("mode");
    const supportedModes = fan?.attributes.preset_modes;
    for (const [mode, button] of this.modeButtons) {
      const preset = this.preset(mode);
      button.setAttribute("aria-pressed", String(running && mode === activeMode));
      button.disabled = !running || this.pending.has("mode") || this.pending.has("power") ||
        !preset || Boolean(supportedModes && !supportedModes.includes(preset));
    }

    const favorite = this.entity("favorite");
    this.levelOptions = favoriteOptions(favorite);
    const actualIndex = this.levelOptions.indexOf(favorite?.state);
    const level = actualIndex >= 0 ? this.levelOptions[actualIndex] : "—";
    this.slider.max = String(Math.max(0, this.levelOptions.length - 1));
    const locked = !running || activeMode !== "manual" || !this.levelOptions.length || this.pending.has("mode") ||
      this.pending.has("power");
    this.slider.disabled = locked || this.pending.has("level");
    if (!this.editingLevel || locked) {
      this.editingLevel = false;
      this.slider.value = String(Math.max(0, actualIndex));
      this.slider.setAttribute("aria-valuetext", level);
      this.output.textContent = level;
    }
    get(this.root, ".hint").textContent = !online ? "Gerät nicht verfügbar" :
      !running ? "Luftreiniger einschalten" : activeMode !== "manual" ? "Modus Manuell wählen" :
        !this.levelOptions.length ? "Favoritenstufe nicht verfügbar" : "";

    for (const fields of this.metricFields.values()) {
      for (const [key, text] of fields) {
        text.textContent = key === "level" ? (running ? (activeMode === "manual" ? level : status) : status) :
          this.format(this.entity(key), key);
      }
    }
    for (const [key, control] of this.settingControls) {
      const state = this.entity(key);
      const enabled = available(state);
      control.disabled = !enabled || this.pending.has(key);
      if (control instanceof HTMLSelectElement) {
        const options = enabled ? state.attributes.options ?? [] : [];
        const values = options.includes(state?.state) ? options : ["", ...options];
        const signature = JSON.stringify(values);
        if (control.dataset.options !== signature) {
          control.replaceChildren(...values.map((value) => new Option(value || "—", value, false, false)));
          if (values[0] === "") control.options[0].disabled = true;
          control.dataset.options = signature;
        }
        control.value = options.includes(state?.state) ? state.state : "";
        control.disabled ||= !options.length;
      } else {
        control.textContent = !enabled ? "—" : state.state === "on" ? "An" : "Aus";
        control.setAttribute("aria-pressed", String(enabled && state.state === "on"));
      }
    }
  }

  async run(key, domain, action, data) {
    if (this.pending.has(key)) return;
    this.pending.add(key);
    this.error.hidden = true;
    this.render();
    try {
      await this._hass.callService(domain, action, data);
    } catch (error) {
      this.error.textContent = "Änderung fehlgeschlagen. " + (error?.message ?? "Bitte erneut versuchen.");
      this.error.hidden = false;
    } finally {
      this.pending.delete(key);
      this.render();
    }
  }
}

class XiaomiPurifierCardEditor extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { display: grid; gap: 8px; }
        label { font-weight: 600; }
        input, select { box-sizing: border-box; width: 100%; min-width: 0;
          padding: 10px 12px; border: 1px solid var(--divider-color, #aaa);
          border-radius: 8px; font: inherit; color: var(--primary-text-color, #222);
          background: var(--card-background-color, #fff); }
        small { color: var(--secondary-text-color, #555); }
      </style>
      <label for="device">Xiaomi-Luftreiniger</label>
      <select id="device"></select>
      <label for="name">Anzeigename (optional)</label>
      <input id="name" type="text" aria-describedby="name-hint">
      <small id="name-hint">Leer lassen, um den Gerätenamen zu verwenden.</small>
    `;
    this.select = get(root, "select");
    this.nameInput = get(root, "input");
    this.select.addEventListener("change", () => {
      const { entity, entities, modes, ...config } = this.config;
      this.updateConfig({ ...config, device: this.select.value });
    });
    this.nameInput.addEventListener("input", () => {
      const { name, ...config } = this.config;
      const value = this.nameInput.value;
      this.updateConfig(value ? { ...config, name: value } : config);
    });
  }

  updateConfig(config) {
    this.config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }

  setConfig(config) {
    this.config = config;
    this.render();
  }

  set hass(hass) {
    const changed = this._hass?.devices !== hass.devices || this._hass?.entities !== hass.entities;
    this._hass = hass;
    if (changed) this.render();
  }

  render() {
    if (!this.config) return;
    const devices = Object.values(this._hass?.devices ?? {}).filter(supported);
    devices.sort((left, right) => (deviceName(left) ?? "").localeCompare(deviceName(right) ?? ""));
    const currentDevice = this.config.device ?? this._hass?.entities?.[this.config.entity]?.device_id;
    const name = this.config.name ?? "";
    if (this.nameInput.value !== name) this.nameInput.value = name;
    this.nameInput.placeholder = deviceName(this._hass?.devices?.[currentDevice]) ?? "";
    const placeholder = new Option(devices.length ? "Gerät auswählen" : "Keine unterstützten Geräte gefunden", "");
    placeholder.disabled = true;
    this.select.replaceChildren(placeholder, ...devices.map((device) => new Option(deviceName(device) || device.model, device.id)));
    this.select.value = devices.some((device) => device.id === currentDevice) ? currentDevice : "";
    this.select.disabled = devices.length === 0;
  }
}

if (!customElements.get(EDITOR_TYPE)) customElements.define(EDITOR_TYPE, XiaomiPurifierCardEditor);
if (!customElements.get(CARD_TYPE)) customElements.define(CARD_TYPE, XiaomiPurifierCard);
window.customCards ??= [];
if (!window.customCards.some((card) => card.type === CARD_TYPE)) {
  window.customCards.push({
    type: CARD_TYPE, name: "Xiaomi Luftreiniger",
    description: "Xiaomi-Home-Gerät auswählen und Lüfter, Messwerte und Filter im Dashboard sehen.",
  });
}
