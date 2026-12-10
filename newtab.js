


// ---------------------------------- Set up storage ------------------------------------------

const storage = window.folioStorage || {
  get(keys, callback) {
    callback({});
  },
  set(items, callback) {
    if (typeof callback === "function") setTimeout(() => callback(items), 0);
  },
  watch() {}
};

const runtime = globalThis.chrome?.runtime;

// ------------------------------------------------------------------------------------------



// Storage keys
const SEARCH_BAR_KEY = "showSearchBar";



// Is it a preview?
const pageParams = new URLSearchParams(location.search);
const isPreview = pageParams.get("preview") === "1";
const isSettingsPreview = pageParams.get("settingsPreview") === "1";
if (isPreview) document.getElementById("previewPrompt").hidden = false;
if (isSettingsPreview) document.body.inert = true;

















// newtab.html loads this script after the page elements have been parsed.
(() => {
  /* =========================
     FOLIO DEFAULT CONFIG
     ========================= */

  const FOLIO_DEFAULTS = {
    // Background
    bgEnabled: true,
    starsAnimation: true,
    bgImage: "Images/theme_bg.png",
    bgBlur: 15,
    bgBrightness: 50,
    bgRandom: false,
    bgRandomOnceADay: false,
    bgRandomOnPageRefresh: true,
    bgUseImageLink: false,
    bgImageLink: "",

    // Search
    showSearchBar: true,

    // AI
    selectedAI: localStorage.getItem("selectedAI") || "chatgpt",

    // History
    showHistory: false,

    // Theme
    systemTheme: true
  };


  /* Apply defaults only when missing */
  function applyFolioDefaults() {
    storage.get(Object.keys(FOLIO_DEFAULTS), (data) => {
      const missing = {};

      for (const key in FOLIO_DEFAULTS) {
        if (data[key] === undefined) {
          missing[key] = FOLIO_DEFAULTS[key];
        }
      }

      if (Object.keys(missing).length > 0) {
        console.log("Folio: Applying default settings", missing);

        storage.set(missing);
      }
    });
  }

  if (!isSettingsPreview) applyFolioDefaults();










  function setFavicon() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    const icon = isDark
      ? "https://assets.msn.com/statics/icons/favicon_newtabpage_dark.png"
      : "https://assets.msn.com/statics/icons/favicon_newtabpage.png";

    document.getElementById("favicon").href = icon;
  }

  setFavicon();

  window.matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', setFavicon);

  /* ===== CANVAS STARFIELD ===== */
  const canvas = document.getElementById("c");
  const ctx = canvas?.getContext("2d");

  let w, h;
  const STAR_COUNT = 500;
  let stars = [];

  let pivot = { x: 0, y: 0 };
  let angle = 0;
  let starsFrame = null;
  let starsAnimationEnabled = FOLIO_DEFAULTS.starsAnimation;
  let backgroundEnabled = FOLIO_DEFAULTS.bgEnabled;

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;

    pivot.x = w / 2;
    pivot.y = -h;

    initStars();
  }

  function initStars() {
    stars = [];
    const radius = Math.max(w, h) * 2.6;

    for (let i = 0; i < STAR_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * radius;

      stars.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        r: Math.random() * 0.9 + 0.08,
        alpha: 1,
        targetAlpha: 1
      });
    }
  }

  function rotate(x, y, cx, cy, a) {
    const s = Math.sin(a);
    const c = Math.cos(a);

    x -= cx;
    y -= cy;

    return {
      x: x * c - y * s + cx,
      y: x * s + y * c + cy
    };
  }

  function draw() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    ctx.clearRect(0, 0, w, h);

    angle += 0.00012;

    for (let s of stars) {
      s.alpha += (s.targetAlpha - s.alpha) * 0.12;
      const p = rotate(s.x, s.y, pivot.x, pivot.y, angle);
      ctx.beginPath();
      ctx.arc(p.x, p.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = isDark
        ? `rgba(235,240,255,${s.alpha * 0.85})`
        : `rgba(30,30,60,${s.alpha * 0.6})`;   // dark blue-ish stars on light bg
      ctx.shadowBlur = 2;
      ctx.fill();
    }

    if (!isSettingsPreview) starsFrame = requestAnimationFrame(draw);
  }


  function updateStarsAnimation() {
    if (!ctx) return;

    const visible = starsAnimationEnabled && !backgroundEnabled;
    canvas.hidden = !visible;

    if (isSettingsPreview) {
      if (visible) {
        if (!stars.length || w !== window.innerWidth || h !== window.innerHeight) resize();
        draw();
      }
      return;
    }

    if (visible && starsFrame === null) {
      window.addEventListener("resize", resize);
      resize();
      draw();
    } else if (!visible && starsFrame !== null) {
      cancelAnimationFrame(starsFrame);
      starsFrame = null;
      window.removeEventListener("resize", resize);
    }
  }

  if (isSettingsPreview) {
    window.addEventListener("resize", updateStarsAnimation);
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", updateStarsAnimation);
  }






















  // ==========================================
  // AI SELECTOR
  // ==========================================

  let AI_MAP = {};

  const aiMenu = document.getElementById("aiMenu");
  const aiSelected = document.getElementById("aiSelected");
  const aiBubble = document.getElementById("aiBubble");

  let selectedAI = localStorage.getItem("selectedAI") || "chatgpt";


  // ------------------------------------------
  // Load AI providers from JSON
  // ------------------------------------------

  async function loadAIProviders() {
    try {

      const response = await fetch("aiProviders.json");

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      AI_MAP = await response.json();

      populateAISelector();
      storage.watch("selectedAI", updateSelectedAI);
      storage.get("selectedAI", ({ selectedAI }) => {
        updateSelectedAI(selectedAI ?? localStorage.getItem("selectedAI"));
      });

    } catch (error) {

      console.error(
        "Folio: Failed to load AI providers:",
        error
      );

    }
  }

  function updateSelectedAI(value) {
    selectedAI = AI_MAP[value] ? value : "chatgpt";
    localStorage.setItem("selectedAI", selectedAI);

    aiMenu.querySelectorAll(".ai-option").forEach((option) => {
      option.classList.toggle("active", option.dataset.value === selectedAI);
    });
    if (AI_MAP[selectedAI]) aiSelected.firstChild.textContent = AI_MAP[selectedAI].name + " ";
  }


  // ------------------------------------------
  // Populate dropdown
  // ------------------------------------------

  function populateAISelector() {

    if (!aiMenu) {
      console.error("Folio: #aiMenu not found");
      return;
    }

    aiMenu.innerHTML = "";

    Object.entries(AI_MAP).forEach(([key, ai]) => {

      const option = document.createElement("div");

      option.className = "ai-option";
      option.dataset.value = key;
      option.textContent = ai.name;

      aiMenu.appendChild(option);

    });

    initializeAISelector();
  }


  // ------------------------------------------
  // Initialize selector behavior
  // ------------------------------------------

  function initializeAISelector() {

    if (!aiMenu || !aiSelected || !aiBubble) {
      console.error("Folio: AI selector elements missing");
      return;
    }

    const aiOptions =
      aiMenu.querySelectorAll(".ai-option");


    // Make sure saved provider still exists
    if (!AI_MAP[selectedAI]) {
      selectedAI = "chatgpt";

      if (!AI_MAP[selectedAI]) {
        const firstAI = Object.keys(AI_MAP)[0];

        if (firstAI) {
          selectedAI = firstAI;
        }
      }

      localStorage.setItem(
        "selectedAI",
        selectedAI
      );

      storage.set({
        selectedAI
      });
    }


    // ----------------------------------------
    // Restore selected provider
    // ----------------------------------------

    aiOptions.forEach(opt => {

      const match =
        opt.dataset.value === selectedAI;

      opt.classList.toggle(
        "active",
        match
      );

      if (match) {

        aiSelected.firstChild.textContent =
          opt.textContent + " ";

      }

    });


    // ----------------------------------------
    // Toggle dropdown
    // ----------------------------------------

    aiBubble.onclick = (e) => {

      e.stopPropagation();

      aiBubble.classList.toggle("open");

    };


    // ----------------------------------------
    // Select provider
    // ----------------------------------------

    aiOptions.forEach(opt => {

      opt.addEventListener("click", (e) => {

        e.stopPropagation();

        selectedAI =
          opt.dataset.value;

        localStorage.setItem(
          "selectedAI",
          selectedAI
        );

        storage.set({
          selectedAI
        });


        aiSelected.firstChild.textContent =
          opt.textContent + " ";


        aiOptions.forEach(o => {

          o.classList.remove("active");

        });


        opt.classList.add("active");

        aiBubble.classList.remove("open");

      });

    });

  }


  // ------------------------------------------
  // Close dropdown when clicking elsewhere
  // ------------------------------------------

  document.addEventListener("click", () => {

    if (aiBubble) {
      aiBubble.classList.remove("open");
    }

  });


  // ------------------------------------------
  // ACTUALLY LOAD THE JSON
  // ------------------------------------------

  loadAIProviders();
















  /* --------------------------------- User settings --------------------------------- */













  /* =========================
     CUSTOM BACKGROUND SYSTEM
     ========================= */

  const randomBackground = window.folioRandomBackground;
  const { cacheKey, displayedKey, dailyKey, enabledKey, rotateKey } = randomBackground;
  const lastRandomImageKey = "folio_lastRandomImage";
  const BG_USE_LINK_KEY = "bgUseImageLink";
  const BG_LINK_KEY = "bgImageLink";

  /* ---------- helper: create background layer ---------- */
  function createLayer() {
    const layer = document.createElement("div");
    layer.id = "bg-layer";

    Object.assign(layer.style, {
      position: "fixed",
      inset: "0",
      zIndex: "0",
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundRepeat: "no-repeat",
      pointerEvents: "none",
      opacity: "1"
    });

    document.body.prepend(layer);
    return layer;
  }

  /* ---------- apply image ---------- */
  function applyImage(layer, img, blur) {
    layer.style.backgroundImage = `url(${img})`;
    layer.style.filter = `blur(${blur}px)`;
    layer.style.opacity = "1";
  }

  const backgroundDefaults = {
    bgImage: FOLIO_DEFAULTS.bgImage,
    bgEnabled: FOLIO_DEFAULTS.bgEnabled,
    bgBlur: FOLIO_DEFAULTS.bgBlur,
    [enabledKey]: FOLIO_DEFAULTS.bgRandom,
    [dailyKey]: FOLIO_DEFAULTS.bgRandomOnceADay,
    [rotateKey]: FOLIO_DEFAULTS.bgRandomOnPageRefresh,
    [BG_USE_LINK_KEY]: FOLIO_DEFAULTS.bgUseImageLink,
    [BG_LINK_KEY]: FOLIO_DEFAULTS.bgImageLink
  };
  let backgroundRevision = 0;
  let randomMode;
  let shownRandomImage;
  let waitingForRandomImage = false;
  let midnightTimer;

  function requestRandomBackground(cache) {
    randomBackground.refresh({ previousId: cache?.id ?? null })
      .catch((error) => console.warn("Folio: Failed to load random background:", error));
  }

  function updateBackground(checkDaily = false) {
    const revision = ++backgroundRevision;
    storage.get({
      ...backgroundDefaults,
      starsAnimation: FOLIO_DEFAULTS.starsAnimation,
      [cacheKey]: null,
      [displayedKey]: null
    }, (data) => {
      if (revision !== backgroundRevision) return;

      backgroundEnabled = data.bgEnabled === true;
      starsAnimationEnabled = data.starsAnimation !== false;
      updateStarsAnimation();

      const previousMode = randomMode;
      const randomEnabled = backgroundEnabled && data[enabledKey] === true;
      randomMode = null;
      if (randomEnabled) {
        if (data[dailyKey] === true) randomMode = "daily";
        else randomMode = data[rotateKey] === false ? "manual" : "visit";
      }
      clearTimeout(midnightTimer);
      if (!randomMode) shownRandomImage = undefined;

      let layer = document.getElementById("bg-layer");
      if (!backgroundEnabled) {
        layer?.remove();
        return;
      }
      if (!layer) layer = createLayer();

      const blur = data.bgBlur || 0;
      if (!randomEnabled) {
        const link = data[BG_USE_LINK_KEY] === true && data[BG_LINK_KEY];
        applyImage(layer, link || data.bgImage || "", blur);
        return;
      }

      const cache = data[cacheKey];
      const displayed = data[displayedKey];
      const showDisplayed = randomMode === "manual" || (isSettingsPreview && randomMode === "visit");
      const selected = showDisplayed && cache?.kind === "preload" ? displayed ?? cache : cache;
      const cachedImage = typeof selected === "string" ? selected : selected?.image;
      const imageId = cachedImage ? (selected?.id ?? "legacy") : null;
      if (isSettingsPreview || randomMode === "manual") {
        applyImage(layer, cachedImage || data.bgImage || "", blur);
        if (isSettingsPreview && randomMode !== previousMode && randomMode !== "manual" &&
          (!cachedImage || (randomMode === "daily" && cache?.day !== randomBackground.localDay()))) {
          requestRandomBackground(cache);
        }
        return;
      }

      const lastShownId = sessionStorage.getItem(lastRandomImageKey);

      let shouldRefresh = randomMode !== previousMode;
      let useCachedImage = shouldRefresh;
      if (randomMode === "daily") {
        useCachedImage = true;
        const nextMidnight = new Date();
        nextMidnight.setHours(24, 0, 0, 0);
        midnightTimer = setTimeout(() => updateBackground(true), nextMidnight - Date.now());
        shouldRefresh = (shouldRefresh || checkDaily) &&
          (!cachedImage || cache?.day !== randomBackground.localDay());
      } else if (shouldRefresh) {
        // A quick reload can happen before the previous visit's preload finishes.
        waitingForRandomImage = !cachedImage || (previousMode === undefined && imageId === lastShownId);
      } else if (cachedImage && imageId !== lastShownId &&
        (waitingForRandomImage || cache?.kind === "current")) {
        useCachedImage = true;
        waitingForRandomImage = false;
        shouldRefresh = true;
      }
      if (useCachedImage) {
        shownRandomImage = cachedImage;
        if (imageId !== null) {
          if (imageId !== lastShownId) sessionStorage.setItem(lastRandomImageKey, imageId);
          if (displayed?.id !== imageId) storage.set({ [displayedKey]: { id: imageId, image: cachedImage } });
        }
      }
      applyImage(layer, shownRandomImage || data.bgImage || "", blur);

      if (shouldRefresh) requestRandomBackground(cache);
    });
  }

  updateBackground();
  for (const key of Object.keys(backgroundDefaults)) {
    storage.watch(key, () => updateBackground());
  }
  storage.watch(cacheKey, () => updateBackground());
  storage.watch(displayedKey, () => {
    if (isSettingsPreview || randomMode === "manual") updateBackground();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && randomMode === "daily") updateBackground(true);
  });
  storage.watch("starsAnimation", (enabled) => {
    starsAnimationEnabled = enabled !== false;
    updateStarsAnimation();
  });

  const brightnessLayer = document.getElementById("backgroundBrightness");

  function applyBackgroundBrightness(value) {
    const brightness = Number(value ?? FOLIO_DEFAULTS.bgBrightness);
    const level = Number.isFinite(brightness)
      ? Math.min(100, Math.max(0, brightness))
      : FOLIO_DEFAULTS.bgBrightness;
    const color = level < 50 ? "0 0 0" : "255 255 255";
    const opacity = Math.abs(level - 50) / 50;
    brightnessLayer.style.backgroundColor = `rgb(${color} / ${opacity})`;
  }

  storage.watch("bgBrightness", applyBackgroundBrightness);
  storage.get("bgBrightness", (data) => applyBackgroundBrightness(data.bgBrightness));

  /* Redirect if the user wants */

  storage.get(
    ["redirectEnabled", "redirectUrl"],
    (data) => {
      if (storage.isExtension && !isPreview && !isSettingsPreview && data.redirectEnabled && data.redirectUrl) {
        window.location.href = data.redirectUrl;
      }
    }
  );





  // Keep custom CSS after styles added by widgets after startup.
  let customStyle;
  const headObserver = new MutationObserver(() => {
    if (customStyle.nextElementSibling) document.head.appendChild(customStyle);
  });

  function applyCustomCSS(css) {
    if (!css) {
      headObserver.disconnect();
      customStyle?.remove();
      customStyle = undefined;
      return;
    }

    if (!customStyle) {
      customStyle = document.createElement("style");
      customStyle.id = "custom-css";
      document.head.appendChild(customStyle);
      headObserver.observe(document.head, { childList: true });
    }

    customStyle.textContent = css;
  }

  function updateCustomCSS() {
    storage.get(["customCSS", "customCSSEnabled"], ({ customCSS, customCSSEnabled }) => {
      applyCustomCSS(customCSSEnabled === false ? "" : customCSS);
    });
  }

  updateCustomCSS();
  storage.watch("customCSS", updateCustomCSS);
  storage.watch("customCSSEnabled", updateCustomCSS);

  // Only the search bar waits for the search bar fragment and script.
  const searchBar = document.getElementById("searchBar");
  let searchBarEnabled = true;

  function updateSearchBarVisibility(enabled) {
    searchBarEnabled = enabled ?? true;
    if (aiBubble) aiBubble.hidden = !searchBarEnabled;
    if (searchBar && !searchBar.inert) searchBar.hidden = !searchBarEnabled;
  }

  const searchBarSettings = new Promise((resolve) => {
    storage.get(SEARCH_BAR_KEY, (data) => {
      updateSearchBarVisibility(data[SEARCH_BAR_KEY]);
      resolve();
    });
  });
  storage.watch(SEARCH_BAR_KEY, updateSearchBarVisibility);

  async function initializeSearchBar() {
    if (!searchBar) throw new Error("Search bar container is missing");

    const response = await fetch("bar.html");
    if (!response.ok) throw new Error(`bar.html: HTTP ${response.status}`);
    searchBar.innerHTML = await response.text();

    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "bar.js";
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", () => reject(new Error("Could not load bar.js")), { once: true });
      document.body.appendChild(script);
    });

    await searchBarSettings;
    searchBar.hidden = !searchBarEnabled;
    searchBar.inert = false;
  }

  initializeSearchBar().catch((error) => {
    searchBar?.replaceChildren();
    console.error("Folio: Failed to initialize the search bar:", error);
  });

  const historyPanel = document.getElementById("historyPanel");
  let historyInitialized = false;

  function updateHistoryVisibility(showHistory) {
    if (!historyPanel) return;

    const enabled = showHistory === true && storage.isExtension && !isPreview;
    historyPanel.classList.toggle("hidden", !enabled);
    if (enabled && !historyInitialized) {
      historyInitialized = true;
      loadHistory();
    }
  }

  function getDomain(url) {
    try {
      return new URL(url).hostname.replace("www.", "");
    } catch {
      return url;
    }
  }

  function loadHistory() {
    const el = document.getElementById("historyList");
    if (!el) return;

    if (!runtime?.sendMessage) {
      el.innerHTML = `<div class="history-item"><div class="history-icon"></div><div class="history-text">History is unavailable in browser mode</div></div>`;
      return;
    }

    runtime.sendMessage({ action: "getHistory" }, (results = []) => {
      if (runtime.lastError) {
        console.warn("Folio: Failed to retrieve history:", runtime.lastError.message);
        el.innerHTML = `<div class="history-item"><div class="history-icon"></div><div class="history-text">History is unavailable</div></div>`;
        return;
      }

      el.innerHTML = "";

      if (results.length === 0) {
        el.innerHTML = `<div class="history-item"><div class="history-icon"></div><div class="history-text">No recent activity</div></div>`;
        return;
      }

      results.forEach(item => {
        const domain = getDomain(item.url);

        const div = document.createElement("div");
        div.className = "history-item";
        div.innerHTML = `
        <div class="history-icon" style="background-image: url('https://www.google.com/s2/favicons?sz=32&domain=${domain}')"></div>
        <div class="history-text">${domain}</div>
      `;
        div.onclick = () => location.href = item.url;
        el.appendChild(div);
      });
    });
  }

  storage.get("showHistory", ({ showHistory }) => updateHistoryVisibility(showHistory));
  storage.watch("showHistory", updateHistoryVisibility);











  // Generic fetch helper for widgets

  window.folioFetch = async function (url, options = {}) {

    try {

      const response = await fetch(url, {
        method: options.method || "GET",
        headers: options.headers || {}
      });


      if (!response.ok) {

        console.error(
          "Fetch failed:",
          response.status,
          url
        );

        return null;

      }


      const type =
        options.type || "text";


      if (type === "json")
        return await response.json();


      return await response.text();

    }
    catch (error) {

      console.error(
        "Fetch error:",
        url,
        error
      );

      return null;

    }

  };
})();
