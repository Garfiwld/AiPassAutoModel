chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.type !== "OPEN_SETTINGS") return;
  // Open the toolbar action popup, exactly like clicking the extension icon.
  if (chrome.action.openPopup) {
    chrome.action.openPopup().catch(openFallbackWindow);
  } else {
    openFallbackWindow();
  }
});

function openFallbackWindow() {
  chrome.windows.create({
    url: chrome.runtime.getURL("popup.html"),
    type: "popup",
    width: 300,
    height: 440,
  });
}
