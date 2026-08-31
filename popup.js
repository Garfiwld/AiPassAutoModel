const $ = (id) => document.getElementById(id);
const status = (t) => ($("status").textContent = t);
const isAipass = (url) => /:\/\/([^/]*\.)?aipass\./.test(url || "");
let busy = false;

async function activeTab() {
  // Prefer the focused normal window's active tab; fall back to any aipass tab
  // (this page may itself be running as a detached popup window).
  let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && isAipass(tab.url)) return tab;
  [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab && isAipass(tab.url)) return tab;
  const tabs = await chrome.tabs.query({ url: ["*://*.aipass.net/*", "*://*.aipass.go.th/*"] });
  return tabs.find((t) => t.active) || tabs[0] || tab;
}

// Manual wrap (not the MV3 promise form) so a missing content script surfaces as
// { ok:false } via lastError instead of a thrown rejection.
function send(tabId, msg) {
  return new Promise((resolve) =>
    chrome.tabs.sendMessage(tabId, msg, (res) =>
      resolve(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : res)
    )
  );
}

function renderList(models, sel = "") {
  const box = $("list");
  box.innerHTML = "";
  for (const m of models) {
    const row = document.createElement("div");
    row.className = "row" + (m.name === sel ? " sel" : "");
    if (m.icon) {
      const img = document.createElement("img");
      img.src = m.icon;
      img.onerror = () => img.remove();
      row.appendChild(img);
    }
    const span = document.createElement("span");
    span.textContent = m.name;
    row.appendChild(span);
    row.addEventListener("click", () => {
      if (busy) return status("Working…");
      [...box.children].forEach((c) => c.classList.toggle("sel", c === row));
      applySelected(m.name);
    });
    box.appendChild(row);
  }
}

chrome.storage.sync.get(["model", "cachedModels"], (s) => {
  if (s.cachedModels && s.cachedModels.length) renderList(s.cachedModels, s.model);
});

$("scan").addEventListener("click", async () => {
  if (busy) return status("Working…");
  busy = true;
  try {
    status("Scanning…");
    const tab = await activeTab();
    if (!tab) return status("Open an aipass tab first");
    const res = await send(tab.id, { type: "LIST_MODELS" });
    if (!res || !res.ok) return status("Error: " + (res && res.error));
    const { model } = await chrome.storage.sync.get("model");
    renderList(res.models, model);
    chrome.storage.sync.set({ cachedModels: res.models });
    status(res.models.length + " models found");
  } finally {
    busy = false;
  }
});

async function applySelected(name) {
  if (!name || busy) return;
  busy = true;
  try {
    const tab = await activeTab();
    if (!tab) return status("Open an aipass tab first");
    const res = await send(tab.id, { type: "SELECT_MODEL", name });
    if (res && res.ok) {
      chrome.storage.sync.set({ model: name }); // persist only what actually applied
      status("Selected: " + res.selected);
    } else {
      status("Error: " + (res && res.error));
    }
  } finally {
    busy = false;
  }
}
