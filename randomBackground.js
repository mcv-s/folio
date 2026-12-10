(function () {
  const { folioStorage: storage } = globalThis;
  const requestAction = "refreshRandomBackground";
  const cacheKey = "bgRandomCache";
  const displayedKey = "bgRandomDisplayed";
  const dailyKey = "bgRandomOnceADay";
  const enabledKey = "bgRandom";
  const rotateKey = "bgRandomOnPageRefresh";
  let pending = Promise.resolve();

  function localDay() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");
  }

  function readSettings() {
    return new Promise((resolve) => {
      storage.get({
        bgEnabled: true, [enabledKey]: false, [dailyKey]: false, [rotateKey]: true, [cacheKey]: null
      }, resolve);
    });
  }

  async function fetchImage(id) {
    const response = await fetch(`https://picsum.photos/1920/1080?random=${id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const blob = await response.blob();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const chunks = [];
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
    }
    return `data:${blob.type};base64,${btoa(chunks.join(""))}`;
  }

  async function refreshCache({ manual = false, previousId = null } = {}) {
    const settings = await readSettings();
    if (settings.bgEnabled !== true || settings[enabledKey] !== true) return false;

    const daily = settings[dailyKey] === true;
    if (!manual && !daily && settings[rotateKey] === false) return false;
    const cache = settings[cacheKey];
    const cacheId = cache?.id ?? null;
    const hasTodayImage = cache?.day === localDay() && Boolean(cache.image);
    if (!manual && (daily ? hasTodayImage : cacheId !== previousId)) return true;

    const id = Math.random().toString(36).slice(2);
    const image = await fetchImage(id);
    const latest = await readSettings();
    if (latest.bgEnabled !== true || latest[enabledKey] !== true) return false;
    const stillDaily = latest[dailyKey] === true;
    if (!manual && ((!stillDaily && latest[rotateKey] === false) ||
      stillDaily !== daily || (latest[cacheKey]?.id ?? null) !== cacheId)) {
      return true;
    }

    return new Promise((resolve, reject) => {
      storage.set({
        [cacheKey]: { id, image, day: localDay(), kind: manual || daily ? "current" : "preload" }
      }, () => {
        const error = globalThis.chrome?.runtime?.lastError;
        if (error) reject(new Error(error.message));
        else resolve(true);
      });
    });
  }

  async function refresh(options) {
    if (storage.isExtension && typeof window !== "undefined") {
      // An extension page can be open while its background worker is being replaced.
      const response = await chrome.runtime.sendMessage({ action: requestAction, options })
        .catch(() => undefined);
      if (response) {
        if (response.error) throw new Error(response.error);
        return response.ok;
      }
    }

    if (globalThis.navigator?.locks) {
      return navigator.locks.request(requestAction, () => refreshCache(options));
    }
    const result = pending.then(() => refreshCache(options));
    pending = result.catch(() => {});
    return result;
  }

  globalThis.folioRandomBackground = {
    cacheKey, displayedKey, dailyKey, enabledKey, rotateKey, localDay, refresh, requestAction
  };
}());
