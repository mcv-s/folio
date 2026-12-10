(function () {
  const chromeStorage = typeof chrome !== "undefined" && chrome?.storage?.local;
  const prefix = "folio_";
  const widgetStateKey = "widgetState";

  function getPrefixedKey(key) {
    return prefix + key;
  }

  function parseValue(value) {
    if (value === null || value === undefined) {
      return undefined;
    }

    if (typeof value !== "string") {
      return value;
    }

    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }


  
  function serializeValue(value) {
    return JSON.stringify(value);
  }

  function getAllFromLocalStorage() {
    const data = {};

    for (let i = 0; i < localStorage.length; i++) {
      const fullKey = localStorage.key(i);
      if (!fullKey || !fullKey.startsWith(prefix)) continue;
      data[fullKey.slice(prefix.length)] = parseValue(localStorage.getItem(fullKey));
    }

    return data;
  }

  function get(keys, callback) {
    if (chromeStorage) {
      chrome.storage.local.get(keys, callback);
      return;
    }

    const result = {};

    if (keys == null) {
      callback(getAllFromLocalStorage());
      return;
    }

    if (Array.isArray(keys)) {
      keys.forEach((key) => {
        result[key] = parseValue(localStorage.getItem(getPrefixedKey(key)));
      });
      callback(result);
      return;
    }

    if (typeof keys === "object") {
      Object.keys(keys).forEach((key) => {
        const raw = localStorage.getItem(getPrefixedKey(key));
        result[key] = raw !== null ? parseValue(raw) : keys[key];
      });
      callback(result);
      return;
    }

    const raw = localStorage.getItem(getPrefixedKey(keys));
    result[keys] = raw !== null ? parseValue(raw) : undefined;
    callback(result);
  }

  function set(items, callback) {
    if (chromeStorage) {
      chrome.storage.local.set(items, callback);
      return;
    }

    Object.entries(items).forEach(([key, value]) => {
      localStorage.setItem(getPrefixedKey(key), serializeValue(value));
    });

    if (typeof callback === "function") {
      setTimeout(() => callback(items), 0);
    }
  }



  const watchers = {};

  function watch(key, callback) {

    if (!watchers[key]) {
      watchers[key] = [];
    }

    watchers[key].push(callback);


    // Chrome extension mode
    if (chromeStorage && !watch.watchRegistered) {

      chrome.storage.onChanged.addListener((changes, area) => {

        if (area !== "local")
          return;


        Object.keys(changes).forEach((changedKey) => {

          if (!watchers[changedKey])
            return;


          const value = changes[changedKey].newValue;

          watchers[changedKey].forEach(fn => {
            fn(value);
          });

        });

      });

      watch.watchRegistered = true;
    }
  }



  function exportData(filename, { includeAddonPlacement = true } = {}) {
    const date = new Date();
    const year = String(date.getFullYear()).slice(-2);
    const backupFilename = filename ?? `folio_backup_${date.getMonth() + 1}_${date.getDate()}_${year}.json`;

    const finish = (data) => {
      // Widget layouts are shared across Folio pages through localStorage.
      const backup = { ...data };
      delete backup[widgetStateKey];
      if (includeAddonPlacement) {
        const widgetState = parseValue(localStorage.getItem(widgetStateKey));
        if (isRecord(widgetState)) backup[widgetStateKey] = widgetState;
      }

      const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: "application/json" }
      );

      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = backupFilename;
      a.click();

      setTimeout(() => URL.revokeObjectURL(url), 0);
    };

    get(null, finish);
  }

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isCoordinate(value) {
    return (typeof value === "number" || typeof value === "string") &&
      Number.isFinite(Number.parseFloat(value));
  }

  function restoreAddonPlacement(widgetState) {
    if (!isRecord(widgetState)) return;

    const layouts = Object.entries(widgetState).flatMap(([id, layout]) => {
      if (!id || !isRecord(layout)) return [];

      const { centerX, centerY, left, top, anchor, anchorOffsets, width, height } = layout;
      const hasCenterPosition = isCoordinate(centerX) && isCoordinate(centerY);
      const hasLegacyPosition = isCoordinate(left) && isCoordinate(top);
      const hasAnchor = [-1, 0, 1].includes(anchor?.x) && [-1, 0, 1].includes(anchor?.y);
      const hasAnchorOffsets = Number.isFinite(anchorOffsets?.x) && Number.isFinite(anchorOffsets?.y);
      const hasEdgeAnchor = hasAnchor && hasAnchorOffsets && (anchor.x !== 0 || anchor.y !== 0);
      if (!hasCenterPosition && !hasLegacyPosition && !hasEdgeAnchor) return [];

      const placement = {};
      if (hasCenterPosition) Object.assign(placement, { centerX, centerY });
      else if (hasLegacyPosition) Object.assign(placement, { left, top });
      if (hasAnchor && hasAnchorOffsets) Object.assign(placement, { anchor, anchorOffsets });
      if (typeof width === "string") placement.width = width;
      if (typeof height === "string") placement.height = height;
      return [[id, placement]];
    });

    if (layouts.length) {
      const saved = parseValue(localStorage.getItem(widgetStateKey));
      const current = isRecord(saved) ? saved : {};
      localStorage.setItem(widgetStateKey, serializeValue({ ...current, ...Object.fromEntries(layouts) }));
    }
  }

  function importData(file, callback) {
    const finish = (success) => callback?.(success);
    if (!(file instanceof File)) {
      finish(false);
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!isRecord(data)) {
          finish(false);
          return;
        }
        const { [widgetStateKey]: widgetState, ...settings } = data;

        set(settings, () => {
          if (chromeStorage && chrome.runtime.lastError) {
            finish(false);
            return;
          }

          try {
            restoreAddonPlacement(widgetState);
          } catch (err) {
            console.error("Could not restore addon placement.", err);
            finish(false);
            return;
          }
          finish(true);
        });
      } catch (err) {
        console.error("Invalid backup file.", err);
        finish(false);
      }
    };

    reader.onerror = () => finish(false);
    reader.readAsText(file);
  }







  window.folioStorage = {
    get,
    set,
    watch,
    exportData,
    importData
  };
}());
