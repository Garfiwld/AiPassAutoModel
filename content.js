// content.js — automates the model selector on de.aipass.net/chat

const TRIGGER_SEL = '[data-testid="model-selector-trigger"]';
const CARD_SEL = '[data-testid="model-card"]';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s).toLowerCase();

function waitFor(selector, { timeout = 5000, multiple = false } = {}) {
  const find = () => {
    const f = multiple
      ? document.querySelectorAll(selector)
      : document.querySelector(selector);
    return (multiple ? f.length : f) ? f : null;
  };
  return new Promise((resolve, reject) => {
    const hit = find();
    if (hit) return resolve(hit);
    const start = Date.now();
    const iv = setInterval(() => {
      const f = find();
      if (f) {
        clearInterval(iv);
        resolve(f);
      } else if (Date.now() - start > timeout) {
        clearInterval(iv);
        reject(new Error("timeout waiting for " + selector));
      }
    }, 120);
  });
}

function cardName(card) {
  const span = card.querySelector("span.truncate, span[class*='text-body-l']");
  return (span ? span.textContent : card.textContent).trim();
}

function cardIcon(card) {
  const img = card.querySelector("img");
  return img ? img.src : ""; // img.src is already absolute
}

function currentModel() {
  const trigger = document.querySelector(TRIGGER_SEL);
  if (!trigger) return "";
  const img = trigger.querySelector("img[alt]");
  if (img && img.alt.trim()) return img.alt.trim();
  const span = trigger.querySelector("span");
  return span ? span.textContent.trim() : "";
}

async function openDropdown() {
  const cards = document.querySelectorAll(CARD_SEL);
  if (cards.length) return cards; // the menu unmounts its cards on close
  const trigger = document.querySelector(TRIGGER_SEL);
  if (!trigger) throw new Error("model-selector-trigger not found");
  trigger.click();
  return waitFor(CARD_SEL, { multiple: true, timeout: 5000 });
}

// One dropdown interaction at a time: boot()'s auto-apply and popup messages
// both drive the same UI, so serialise every open/click/close sequence.
let opLock = Promise.resolve();
function serialize(fn) {
  const result = opLock.then(fn);
  opLock = result.then(
    () => {},
    () => {}
  );
  return result;
}

function closeDropdown() {
  document.body.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
  );
  document.activeElement && document.activeElement.blur();
}

function listModels() {
  return serialize(async () => {
    const cards = await openDropdown();
    const models = [...cards]
      .map((c) => ({ name: cardName(c), icon: cardIcon(c) }))
      .filter((m) => m.name);
    closeDropdown();
    return models;
  });
}

function selectModel(name) {
  return serialize(async () => {
    if (norm(currentModel()) === norm(name)) {
      return currentModel(); // already selected — nothing to do
    }
    const cards = await openDropdown();
    const target = [...cards].find((c) => norm(cardName(c)) === norm(name));
    if (!target) {
      closeDropdown();
      throw new Error('model "' + name + '" not found');
    }
    const buttons = target.querySelectorAll("button");
    const selectBtn = buttons[buttons.length - 1]; // "เลือก"
    (selectBtn || target).click();
    await sleep(150);
    closeDropdown();
    return cardName(target);
  });
}

const BTN_ID = "aipass-auto-model-settings-btn";
const ICON_URL = chrome.runtime.getURL("icons/icon.svg");

// Anchor: the "+" (Add attachment) button in the composer toolbar.
const ATTACH_SEL = 'button[data-slot="dropdown-menu-trigger"]';

function findAttachButton() {
  return [...document.querySelectorAll(ATTACH_SEL)].find((b) =>
    b.querySelector("svg.lucide-plus")
  );
}

function injectSettingsButton() {
  const anchor = findAttachButton();
  if (!anchor || document.getElementById(BTN_ID)) return;
  const btn = document.createElement("button");
  btn.id = BTN_ID;
  btn.type = "button";
  btn.className = anchor.className; // match the site's round icon-button style
  btn.title = "AiPass Auto Model — settings";
  const img = document.createElement("img");
  img.src = ICON_URL;
  img.alt = "";
  Object.assign(img.style, {
    width: "20px", height: "20px", objectFit: "contain", pointerEvents: "none",
  });
  const sr = document.createElement("span");
  sr.className = "sr-only";
  sr.textContent = "AiPass Auto Model settings";
  btn.append(img, sr);
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    chrome.runtime.sendMessage({ type: "OPEN_SETTINGS" });
  });
  anchor.insertAdjacentElement("afterend", btn);
}

let booting = false;
let bootAgain = false;

// Wait for the model selector to load, then inject the button and auto-apply.
// Safe to call repeatedly (e.g. after a client-side route change).
async function boot() {
  if (booting) {
    bootAgain = true; // don't drop this request — re-run once the current pass ends
    return;
  }
  booting = true;
  try {
    await waitFor(TRIGGER_SEL, { timeout: 60000 });
    injectSettingsButton();
    const { model } = await chrome.storage.sync.get("model");
    if (model) {
      const done = await selectModel(model); // no-ops if already selected
      console.log("[AiPass Auto Model] selected", done || model);
    }
  } catch (e) {
    console.warn("[AiPass Auto Model]", e.message);
  } finally {
    booting = false;
    if (bootAgain) {
      bootAgain = false;
      boot();
    }
  }
}

// SPA handling: on every navigation the app refetches /chat.data?_routes=...
// Re-run boot() (idempotent) after it lands, debounced.
boot();
let bootTimer;
new PerformanceObserver((list) => {
  if (!list.getEntries().some((e) => e.name.includes("/chat.data?_routes="))) return;
  clearTimeout(bootTimer);
  bootTimer = setTimeout(boot, 400);
}).observe({ type: "resource", buffered: false });

// The composer toolbar can re-render without a navigation; keep the settings
// button present. injectSettingsButton() no-ops when it's already there.
new MutationObserver(() => injectSettingsButton()).observe(document.body, {
  childList: true,
  subtree: true,
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === "LIST_MODELS") {
        sendResponse({ ok: true, models: await listModels() });
      } else if (msg.type === "SELECT_MODEL") {
        sendResponse({ ok: true, selected: await selectModel(msg.name) });
      }
    } catch (e) {
      sendResponse({ ok: false, error: e.message });
    }
  })();
  return true; // async
});
