// Opens RoleFuse AI Apply strictly in Chrome's native RIGHT Side Panel (never a dropdown popup).
function enableSidePanel() {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["rolefuse_api_base"], (res) => {
    if (!res.rolefuse_api_base) {
      chrome.storage.local.set({ rolefuse_api_base: "https://rolefuse.in" });
    }
  });
  enableSidePanel();
});

chrome.runtime.onStartup.addListener(enableSidePanel);
enableSidePanel();

// Explicit click handler guarantees opening in the right side panel on every Chrome version
chrome.action.onClicked.addListener(async (tab) => {
  if (chrome.sidePanel?.open && tab?.windowId) {
    try {
      await chrome.sidePanel.open({ windowId: tab.windowId });
    } catch {}
  }
});
