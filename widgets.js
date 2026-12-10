import { set24HourPreference } from "./widgetCore.js";

const widgetStateKey = "widgetState";
const isSettingsPreview = new URLSearchParams(location.search).get("settingsPreview") === "1";

async function getWidgetDefinitions() {
  const res = await fetch("./widgetSettings.json");

  if (!res.ok) {
    throw new Error("Failed to load widget settings");
  }

  const settings = await res.json();
  return settings.widgets || [];
}

function resetDisabledWidgetState(integrations, widgetDefinitions) {
  const state = JSON.parse(localStorage.getItem(widgetStateKey) || "{}");

  widgetDefinitions.forEach((widget) => {
    const widgetId = `${widget.key}-widget`;
    const enabled = integrations?.[widget.key]?.enabled;

    if (!enabled) {
      delete state[widgetId];

      const existing = document.getElementById(widgetId);
      if (existing) {
        existing.remove();
      }
    }
  });

  localStorage.setItem(widgetStateKey, JSON.stringify(state));
}

const storage = window.folioStorage;
const widgetSettingsKeys = ["integrations", "24hourTime"];

function activeWidgetSettings({ integrations, "24hourTime": use24HourTime }, widgetDefinitions) {
  const enabled = widgetDefinitions
    .filter(({ key }) => integrations?.[key]?.enabled)
    .map(({ key }) => [key, integrations[key]]);
  return enabled.length ? JSON.stringify([enabled, use24HourTime === true]) : "";
}

let appliedWidgetSettings;
let widgetRefreshTimer;

function scheduleWidgetRefresh(widgetDefinitions) {
  clearTimeout(widgetRefreshTimer);
  widgetRefreshTimer = setTimeout(() => {
    storage.get(widgetSettingsKeys, (data) => {
      if (appliedWidgetSettings !== undefined && activeWidgetSettings(data, widgetDefinitions) !== appliedWidgetSettings) {
        // Reopen widgets in a fresh document so existing timers and listeners are released.
        location.reload();
      }
    });
  }, 150);
}

function syncGridSnap(enabled) {
  if (enabled !== undefined) localStorage.setItem("widgetGridSnap", String(enabled === true));
}
storage.watch("widgetGridSnap", syncGridSnap);
storage.get("widgetGridSnap", ({ widgetGridSnap }) => syncGridSnap(widgetGridSnap));

async function loadEnabledWidgets(integrations, widgetDefinitions) {
  const enabledWidgets = widgetDefinitions.filter((widget) => {
    return integrations?.[widget.key]?.enabled;
  });

  await Promise.all(
    enabledWidgets.map(async (widget) => {
      try {
        const module = await import(`./widgets/${widget.module ?? widget.key}.js`);
        await module.init?.(integrations[widget.key], { preview: isSettingsPreview });
      } catch (err) {
        console.error(`Failed to load widget module ${widget.key}:`, err);
      }
    })
  );
}

try {
  const widgetDefinitions = (await getWidgetDefinitions()).filter((widget) => storage.isExtension || !widget.requiresExtension);
  widgetSettingsKeys.forEach((key) => storage.watch(key, () => scheduleWidgetRefresh(widgetDefinitions)));
  const data = await new Promise((resolve) => storage.get(widgetSettingsKeys, resolve));
  appliedWidgetSettings = activeWidgetSettings(data, widgetDefinitions);
  const integrations = data.integrations || {};
  set24HourPreference(data["24hourTime"] === true);
  if (!isSettingsPreview) resetDisabledWidgetState(integrations, widgetDefinitions);
  await loadEnabledWidgets(integrations, widgetDefinitions);
} catch (error) {
  console.error("Widget bootstrap failed:", error);
}
