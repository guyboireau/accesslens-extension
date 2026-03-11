/**
 * AccessLens Premium — Payment module
 *
 * Two modes:
 *   1. Standalone (default) — all premium features unlocked for testing.
 *   2. ExtensionPay — real payments via extensionpay.com.
 *
 * To enable ExtensionPay:
 *   1. Go to https://extensionpay.com and register your extension.
 *   2. Download ExtPay.js and place it in this folder.
 *   3. Set USE_EXTENSIONPAY = true below.
 *   4. Set your EXTENSION_PAY_ID.
 */

const USE_EXTENSIONPAY = true;
const EXTENSION_PAY_ID = "accesslens"; // Your ExtensionPay extension ID

const AccessLensPremium = (() => {
  let _premium = !USE_EXTENSIONPAY; // Free = unlocked for testing

  async function init() {
    if (!USE_EXTENSIONPAY) {
      _premium = true;
      return;
    }

    // ExtensionPay integration
    if (typeof ExtPay !== "undefined") {
      try {
        const extpay = ExtPay(EXTENSION_PAY_ID);
        await extpay.startBackground();
        const user = await extpay.getUser();
        _premium = user.paid;
      } catch {
        _premium = false;
      }
    }
  }

  function isActive() {
    return _premium;
  }

  function openPaymentPage() {
    if (USE_EXTENSIONPAY && typeof ExtPay !== "undefined") {
      const extpay = ExtPay(EXTENSION_PAY_ID);
      extpay.openPaymentPage();
    } else {
      chrome.tabs.create({ url: "https://extensionpay.com" });
    }
  }

  // Auto-init
  init();

  return { isActive, openPaymentPage, init };
})();
