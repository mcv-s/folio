const storage = window.folioStorage || {
  get(keys, callback) {
    callback({});
  },

  set(items, callback) {
    if (typeof callback === "function") {
      setTimeout(() => callback(items), 0);
    }
  },

  watch(key, callback) {
    // fallback does nothing
  },

  exportData(filename) {
    console.warn("Folio storage unavailable. Cannot export.");
  },

  importData(file, callback) {
    console.warn("Folio storage unavailable. Cannot import.");

    if (typeof callback === "function") {
      callback(false);
    }
  }
};

const hasChromeTabs = typeof chrome !== "undefined" && chrome?.tabs?.create;
const runtimeGetURL = typeof chrome !== "undefined" && chrome?.runtime?.getURL ? chrome.runtime.getURL.bind(chrome.runtime) : (path) => path;
const pageParams = new URLSearchParams(location.search);
const isPreview = pageParams.get("preview") === "1";
const isTab = isPreview || pageParams.has("tab");

// ===== STORAGE KEYS =====
const ENTER_KEY = "enterLaunch";
const SEARCH_BAR_KEY = "showSearchBar";
const REDIRECT_ENABLED_KEY = "redirectEnabled";
const REDIRECT_URL_KEY = "redirectUrl";
const SHOW_HISTORY_KEY = "showHistory";
const SITELAUNCHER_KEY = "siteLauncher";
const AUTO_SUGGEST_KEY = "autoSuggest";
const CONTEXT_MENU_KEY = "askAiContextMenu";

function observeSetting(key, render) {
  storage.watch(key, render);
  storage.get(key, (data) => render(data[key]));
}

function bindToggle(id, key, defaultValue = false) {
  const toggle = document.getElementById(id);
  observeSetting(key, (value) => {
    toggle.checked = value ?? defaultValue;
  });
  toggle.addEventListener("change", () => storage.set({ [key]: toggle.checked }));
}

function bindTextInput(input, key) {
  const render = (value) => {
    if (document.activeElement !== input) input.value = value || "";
  };
  observeSetting(key, render);
  input.addEventListener("input", () => storage.set({ [key]: input.value }));
  input.addEventListener("blur", () => storage.get(key, (data) => render(data[key])));
}

function observeLocalPreference(input, key) {
  const render = (value) => {
    input.checked = value !== "false";
  };
  render(localStorage.getItem(key));
  window.addEventListener("storage", (event) => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) {
      render(event.newValue);
    }
  });
  input.addEventListener("change", () => localStorage.setItem(key, String(input.checked)));
}

// Extension APIs are unavailable when Settings is opened as a web page.
if (!storage.isExtension) {
  for (const id of ["siteLauncher", "autoSuggest", "askAiContextMenu", "showHistory", "redirectToggle", "redirectUrl"]) {
    const input = document.getElementById(id);
    const row = input.closest(".row") || input.parentElement;
    input.disabled = true;
    row.classList.add("unavailable-setting");
    row.title = "Unavailable without the extension installed.";
    row.tabIndex = 0;
  }
}



// ===== ENTER TO SUBMIT =====
const enterToggle = document.getElementById("enterToggle");
observeLocalPreference(enterToggle, ENTER_KEY);





// ===== SHOW SEARCH BAR =====
bindToggle("searchBarToggle", SEARCH_BAR_KEY, true);















// ===== SYSTEM THEME AUTO =====
function applyTheme() {
  const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;

  if (prefersLight) {
    document.body.classList.add("light");
  } else {
    document.body.classList.remove("light");
  }
}

applyTheme();

window.matchMedia('(prefers-color-scheme: light)')
  .addEventListener('change', applyTheme);






// ===== CUSTOM CSS STORAGE =====
const cssBox = document.getElementById("cssBox");
const customCSSToggle = document.getElementById("customCSSToggle");
let customCSSSaveTimer;

observeSetting("customCSS", (value) => {
  if (customCSSSaveTimer === undefined && cssBox.value !== (value || "")) cssBox.value = value || "";
});
observeSetting("customCSSEnabled", (enabled) => {
  customCSSToggle.checked = enabled !== false;
});

function savePendingCustomCSS() {
  if (customCSSSaveTimer === undefined) return;
  clearTimeout(customCSSSaveTimer);
  customCSSSaveTimer = undefined;
  storage.set({ customCSS: cssBox.value });
}

cssBox.addEventListener("input", () => {
  clearTimeout(customCSSSaveTimer);
  customCSSSaveTimer = setTimeout(savePendingCustomCSS, 400);
});
cssBox.addEventListener("blur", savePendingCustomCSS);
window.addEventListener("pagehide", savePendingCustomCSS);

customCSSToggle.addEventListener("change", () => {
  savePendingCustomCSS();
  storage.set({ customCSSEnabled: customCSSToggle.checked });
});

















// ===== 24-HOUR TIME =====
bindToggle("_24hourTimeToggle", "24hourTime");













// ===== SHOW HISTORY =====
bindToggle("showHistory", SHOW_HISTORY_KEY);







// ===== SITE LAUNCHER =====
bindToggle("siteLauncher", SITELAUNCHER_KEY, true);
bindToggle("askAiContextMenu", CONTEXT_MENU_KEY, true);





// ===== AUTOSUGGEST =====
bindToggle("autoSuggest", AUTO_SUGGEST_KEY, true);









// ==========================================
// AI PROVIDER SELECTOR
// ==========================================

const AI_PROVIDER_KEY = "selectedAI";

let AI_MAP = {};

const aiProviderSelect =
  document.getElementById("aiProvider");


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

    console.log(
      "Folio: Loaded AI providers:",
      AI_MAP
    );

    populateAIProviderSelector();

  } catch (error) {

    console.error(
      "Folio: Failed to load AI providers:",
      error
    );

  }

}


// ------------------------------------------
// Populate selector
// ------------------------------------------

function populateAIProviderSelector() {

  if (!aiProviderSelect) {
    console.error(
      "Folio: #aiProvider not found"
    );
    return;
  }

  aiProviderSelect.innerHTML = "";

  Object.entries(AI_MAP).forEach(
    ([key, ai]) => {

      const option =
        document.createElement("option");

      option.value = key;
      option.textContent = ai.name;

      aiProviderSelect.appendChild(option);

    }
  );


  // ----------------------------------------
  // Restore saved provider
  // ----------------------------------------

  observeSetting(AI_PROVIDER_KEY, (value) => {
    const provider = value ?? localStorage.getItem(AI_PROVIDER_KEY);
    aiProviderSelect.value = AI_MAP[provider] ? provider : "chatgpt";
  });
}


// ------------------------------------------
// Save provider when changed
// ------------------------------------------

if (aiProviderSelect) {

  aiProviderSelect.addEventListener(
    "change",
    () => {

      const selectedAI =
        aiProviderSelect.value;


      // SAME storage used by newtab.js
      localStorage.setItem(
        AI_PROVIDER_KEY,
        selectedAI
      );


      // Also keep Folio storage synchronized
      storage.set({
        [AI_PROVIDER_KEY]: selectedAI
      });


      console.log(
        "Folio: Selected AI saved:",
        selectedAI
      );

    }
  );

}


// ------------------------------------------
// Start
// ------------------------------------------

loadAIProviders();



































// Image enabled storage

const BG_ENABLED_KEY = "bgEnabled";
const STARS_ANIMATION_KEY = "starsAnimation";
const BG_USE_LINK_KEY = "bgUseImageLink";
const BG_LINK_KEY = "bgImageLink";
const bgToggle = document.getElementById("bgToggle");
const starsAnimationToggle = document.getElementById("starsAnimationToggle");
const bgLinkInput = document.getElementById("bgLink");
let starsAnimationEnabled = true;

function updateStarsAnimationToggle() {
  starsAnimationToggle.disabled = bgToggle.checked;
  starsAnimationToggle.checked = starsAnimationEnabled && !bgToggle.checked;
}

observeSetting(BG_ENABLED_KEY, (enabled = true) => {
  bgToggle.checked = enabled === true;
  updateStarsAnimationToggle();
});

observeSetting(STARS_ANIMATION_KEY, (enabled) => {
  starsAnimationEnabled = enabled !== false;
  updateStarsAnimationToggle();
});

// save state on change
bgToggle.addEventListener("change", (e) => {
  updateStarsAnimationToggle();
  storage.set({
    [BG_ENABLED_KEY]: e.target.checked
  });
});

starsAnimationToggle.addEventListener("change", (e) => {
  starsAnimationEnabled = e.target.checked;
  storage.set({ [STARS_ANIMATION_KEY]: starsAnimationEnabled });
});

bindToggle("bgLinkToggle", BG_USE_LINK_KEY);
bindTextInput(bgLinkInput, BG_LINK_KEY);

const BRIGHTNESS_KEY = "bgBrightness";
const brightnessSlider = document.getElementById("brightnessSlider");
const brightnessValue = document.getElementById("brightnessValue");

function renderBrightness(value) {
  brightnessSlider.value = value ?? 50;
  brightnessValue.value = `${brightnessSlider.value}%`;
}

observeSetting(BRIGHTNESS_KEY, (value) => {
  if (document.activeElement !== brightnessSlider) renderBrightness(value);
});

brightnessSlider.addEventListener("input", () => {
  brightnessValue.value = `${brightnessSlider.value}%`;
  storage.set({ [BRIGHTNESS_KEY]: brightnessSlider.valueAsNumber });
});

brightnessSlider.addEventListener("blur", () => {
  storage.get(BRIGHTNESS_KEY, (data) => {
    if (document.activeElement !== brightnessSlider) renderBrightness(data[BRIGHTNESS_KEY]);
  });
});

















// ===== BACKGROUND IMAGE STORAGE =====
const BG_KEY = "bgImage";

// elements
const bgUpload = document.getElementById("bgUpload");

// create preview element (insert above upload button)
// wrapper gives us proper cropping behavior
const previewWrapper = document.createElement("div");
previewWrapper.style.width = "100%";
previewWrapper.style.aspectRatio = "16 / 9";
previewWrapper.style.borderRadius = "10px";
previewWrapper.style.overflow = "hidden";
previewWrapper.style.marginBottom = "8px";

previewWrapper.style.display = "none";

// actual image
const preview = document.createElement("img");
preview.style.width = "100%";
preview.style.height = "100%";
preview.style.objectFit = "cover";
preview.style.display = "none";

// build structure
previewWrapper.appendChild(preview);

const uploadBtn = bgUpload.closest(".upload-btn");
uploadBtn.parentNode.insertBefore(previewWrapper, uploadBtn);

// load saved image
observeSetting(BG_KEY, (img) => {
  if (img) {
    preview.src = img;
    preview.style.display = "block";
    previewWrapper.style.display = "block";
  } else {
    previewWrapper.style.display = "none";
  }
});

// when user uploads image
bgUpload.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    const imgData = reader.result;

    // save to storage
    storage.set({
      [BG_KEY]: imgData
    });

  };

  reader.readAsDataURL(file);
});


const BLUR_KEY = "bgBlur";
const blurSlider = document.getElementById("blurSlider");

// restore
observeSetting(BLUR_KEY, (value) => {
  if (document.activeElement !== blurSlider) blurSlider.value = value ?? 15;
  preview.style.filter = `blur(${blurSlider.value}px)`;
});
blurSlider.addEventListener("blur", () => {
  storage.get(BLUR_KEY, (data) => {
    blurSlider.value = data[BLUR_KEY] ?? 15;
    preview.style.filter = `blur(${blurSlider.value}px)`;
  });
});

// save
blurSlider.addEventListener("input", (e) => {
  const value = Number(e.target.value);
  storage.set({
    [BLUR_KEY]: value
  });
  preview.style.filter = `blur(${value}px)`;
});












// ===== RANDOM BACKGROUND (CHROME STORAGE) =====
const RANDOM_KEY = "bgRandom";
bindToggle("toggleRandom", RANDOM_KEY);











// ===== REDIRECT TOGGLE =====
const redirectUrlInput = document.getElementById("redirectUrl");

bindToggle("redirectToggle", REDIRECT_ENABLED_KEY);
bindTextInput(redirectUrlInput, REDIRECT_URL_KEY);




















// // ---------- Integrations -------------

// const INTEGRATIONS_KEY = "integrations";
// const WIDGET_SETTINGS_URL = "widgetSettings.json";
// const widgetSettingsContainer = document.getElementById("widgetSettingsContainer");

// function getIntegrations(cb) {
//   storage.get(INTEGRATIONS_KEY, (data) => {
//     cb(data[INTEGRATIONS_KEY] || {});
//   });
// }

// function setIntegrations(update) {
//   storage.get(INTEGRATIONS_KEY, (data) => {
//     const current = data[INTEGRATIONS_KEY] || {};
//     const next = { ...current, ...update };

//     storage.set({
//       [INTEGRATIONS_KEY]: next
//     });
//   });
// }

// function saveWidgetSetting(widgetKey, settingKey, value) {
//   getIntegrations((current) => {
//     const widgetState = { ...(current[widgetKey] || {}) };
//     widgetState[settingKey] = value;

//     setIntegrations({
//       [widgetKey]: widgetState
//     });
//   });
// }

// function loadWidgetSettingsConfig() {
//   return fetch(WIDGET_SETTINGS_URL).then(async (res) => {
//     const settings = await res.json();
//     return settings.widgets || [];
//   });
// }

// function createSettingInput(setting, widgetState) {
//   const wrapper = document.createElement("div");
//   wrapper.className = "row";

//   if (setting.type === "link") {
//     const link = document.createElement("a");

//     link.textContent = setting.label;
//     link.href = setting.value;
//     link.target = "_blank";
//     link.rel = "noopener noreferrer";

//     link.style.color = "var(--accent)";
//     link.style.textDecoration = "underline";
//     link.style.cursor = "pointer";

//     wrapper.appendChild(link);

//     return wrapper;
//   }

//   if (setting.type === "h4") {
//     const text = document.createElement("h4");

//     text.textContent = setting.label;

//     text.style.margin = "8px 0";
//     text.style.fontSize = "13px";
//     text.style.fontWeight = "600";

//     wrapper.appendChild(text);

//     return wrapper;
//   }


//   const label = document.createElement("span");
//   label.textContent = setting.label;
//   wrapper.appendChild(label);

//   if (setting.type === "toggle") {
//     const control = document.createElement("label");
//     control.className = "switch";

//     const input = document.createElement("input");
//     input.type = "checkbox";
//     input.checked = !!(widgetState[setting.key] ?? setting.default);

//     input.addEventListener("change", () => {
//       saveWidgetSetting(setting.widgetKey, setting.key, input.checked);
//     });

//     const slider = document.createElement("span");
//     slider.className = "slider";

//     control.appendChild(input);
//     control.appendChild(slider);
//     wrapper.appendChild(control);
//   } else {
//     const isTextarea = setting.type === "textarea";
//     const input = isTextarea
//       ? document.createElement("textarea")
//       : document.createElement("input");

//     if (!isTextarea) {
//       input.type = "text";
//     }

//     input.placeholder = setting.placeholder || "";
//     input.value = widgetState[setting.key] ?? setting.default ?? "";
//     input.style.width = "100%";
//     input.style.padding = "10px";
//     input.style.borderRadius = "10px";
//     input.style.border = "none";
//     input.style.outline = "none";
//     input.style.background = "rgba(0,0,0,0.2)";
//     input.style.color = "var(--text)";
//     input.style.fontSize = "12px";
//     input.style.boxSizing = "border-box";
//     input.style.marginTop = "6px";

//     if (isTextarea) {
//       input.style.minHeight = "90px";
//       input.style.resize = "vertical";
//       input.style.overflow = "auto";
//       input.style.scrollbarGutter = "stable";
//     }

//     input.addEventListener("input", () => {
//       saveWidgetSetting(setting.widgetKey, setting.key, input.value);
//     });

//     wrapper.appendChild(input);
//   }

//   return wrapper;
// }

// function renderWidgetSettings(searchTerm = "") {
//   loadWidgetSettingsConfig().then((widgets) => {
//     getIntegrations((integrations) => {
//       widgetSettingsContainer.innerHTML = "";

//       widgets.forEach((widget) => {
//         // widgetSettingsContainer.appendChild(document.createElement("br"));





//         const search = searchTerm.trim().toLowerCase();

//         const widgetMatches =
//           widget.title.toLowerCase().includes(search) ||
//           widget.key.toLowerCase().includes(search);

//         const settingMatches = widget.settings.some(setting =>
//           Object.values(setting).some(value =>
//             String(value).toLowerCase().includes(search)
//           )
//         );

//         if (search && !widgetMatches && !settingMatches) {
//           return;
//         }






//         const section = document.createElement("div");
//         section.style.marginTop = "12px";

//         const title = document.createElement("div");
//         title.className = "title";
//         title.textContent = widget.title;
//         section.appendChild(title);

//         const widgetState = integrations[widget.key] || {};

//         widget.settings.forEach((setting) => {
//           const row = createSettingInput({ ...setting, widgetKey: widget.key }, widgetState);
//           section.appendChild(row);
//         });


//         widgetSettingsContainer.appendChild(section);
//         // widgetSettingsContainer.appendChild(document.createElement("br"));
//         widgetSettingsContainer.appendChild(document.createElement("hr"));

//       });
//     });
//   });
// }

// renderWidgetSettings();





// // ==========================================
// // WIDGET SEARCH
// // ==========================================

// const widgetSearch = document.getElementById("widgetSearch");

// if (widgetSearch) {
//   widgetSearch.addEventListener("input", () => {
//     renderWidgetSettings(widgetSearch.value);
//   });
// }


// const widgetGridSnapToggle = document.getElementById("widgetGridSnapToggle");

// if (widgetGridSnapToggle) {
//   storage.get(GRID_SNAP_KEY, (data) => {
//     const saved = data[GRID_SNAP_KEY] ?? localStorage.getItem(GRID_SNAP_KEY) === "true";
//     widgetGridSnapToggle.checked = saved === true;
//     localStorage.setItem(GRID_SNAP_KEY, String(saved));
//   });

//   widgetGridSnapToggle.addEventListener("change", (e) => {
//     const enabled = e.target.checked;
//     localStorage.setItem(GRID_SNAP_KEY, String(enabled));
//     storage.set({ [GRID_SNAP_KEY]: enabled });
//   });
// }



















// Opened as a full browser tab?
if (isTab) {
  document.getElementById("openInTab")?.remove();
  document.getElementById("popupBanner")?.remove();

  // Apply styles for tab mode
  document.body.style.width = "min(100%, 550px)";
  document.body.style.padding = "32px";
  document.body.style.margin = "0 auto";

  document.body.style.zoom = "1.1";


} else {
  document.getElementById("openInTab")?.addEventListener("click", () => {
    const url = runtimeGetURL("popup.html?tab=1");

    if (hasChromeTabs) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, "_blank");
    }

    window.close();
  });
}






// Make button to open addons page actually work

document.getElementById("openAddonsPageButton")?.addEventListener("click", () => {
  const url = runtimeGetURL(isPreview ? "addons.html?tab=1&preview=1" : "addons.html?tab=1");

  if (hasChromeTabs) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, "_blank");
  }

  if (!isPreview) window.close();
});









if (isPreview) {
  document.getElementById("previewBanner").hidden = false;
  document.getElementById("previewIcons").media = "all";
}




































// ===== IMPORT / EXPORT SETTINGS =====

const exportButton = document.getElementById("exportData");
const importButton = document.getElementById("importData");
const exportAddonPlacement = document.getElementById("exportAddonPlacement");

observeLocalPreference(exportAddonPlacement, "exportAddonPlacement");


// Export
if (exportButton) {
  exportButton.addEventListener("click", () => {
    storage.exportData(undefined, { includeAddonPlacement: exportAddonPlacement.checked });
  });
}


// Import
if (importButton) {
  importButton.addEventListener("click", () => {
    const input = document.createElement("input");

    input.type = "file";
    input.accept = ".json,application/json";

    input.onchange = () => {
      const file = input.files[0];

      if (!file) return;

      storage.importData(file, (success) => {
        if (success) {
          alert("Folio settings imported successfully!");
        } else {
          alert("Failed to import Folio settings.");
        }
      });
    };

    input.click();
  });
}










