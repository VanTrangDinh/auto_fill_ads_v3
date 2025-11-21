/**
 * Background Service Worker
 * Xử lý messages và events
 */

chrome.runtime.onInstalled.addListener(() => {
  console.log('[Background] Google Ads Auto Fill Extension installed');
});

// Handle messages
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'progress') {
    // Forward progress updates (if needed)
    chrome.runtime.sendMessage(message).catch(() => {
      // Popup might be closed, ignore error
    });
  }

  // Inject content script if needed
  if (message.action === 'injectContentScript') {
    const tabId = message.tabId;
    if (tabId) {
      // Check if already injected by checking if content script responds to ping
      chrome.tabs.sendMessage(tabId, { action: 'ping' }, (response) => {
        if (chrome.runtime.lastError || !response || !response.ready) {
          // Not injected yet, inject now
          chrome.scripting.executeScript({
            target: { tabId: tabId },
            files: [
              'libs/xlsx.full.min.js',
              'utils/sheetLoader.js',
              'utils/matcher.js',
              'utils/domWatcher.js',
              'utils/autofill.js',
              'content_script.js'
            ]
          }).then(() => {
            console.log('[Background] Content script injected successfully');
            sendResponse({ success: true });
          }).catch((error) => {
            console.error('[Background] Error injecting content script:', error);
            sendResponse({ success: false, error: error.message });
          });
        } else {
          // Already injected
          console.log('[Background] Content script already injected');
          sendResponse({ success: true, alreadyInjected: true });
        }
      });
      return true; // Will respond asynchronously
    }
  }
  
  return true;
});

// Handle tab updates (optional - để detect khi user navigate)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && 
      (tab.url?.includes('ads.google.com') || tab.url?.includes('google.com/ads'))) {
    console.log('[Background] Google Ads page loaded:', tab.url);
  }
});
