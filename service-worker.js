// AccessLens — Background Service Worker

importScripts("ExtPay.js");

const extpay = ExtPay("accesslens");
extpay.startBackground();

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeBackgroundColor({ color: "#334155" });
  chrome.action.setBadgeText({ text: "" });
});

// Clear badge when navigating to a new page
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    chrome.action.setBadgeText({ text: "", tabId });
  }
});
