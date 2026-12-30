// Opens a page in the registered Beacon Remote tab and brings that tab to the
// front, so the user sees what they asked for (background.js).
export function openInRemoteTab(chromeApi, tabId, url, sendResponse) {
  chromeApi.tabs.update(tabId, { url, active: true }, (tab) => {
    const error = chromeApi.runtime.lastError;
    if (error) {
      console.error('Error sending tasking remote command:', error);
      sendResponse({ error: 'Failed to send tasking remote command', message: error.message });
      return;
    }
    // The tab may be in another window from LAD, so raise that too. The page
    // has opened either way, so a failure here isn't reported to the user.
    chromeApi.windows.update(tab.windowId, { focused: true }, () => {
      if (chromeApi.runtime.lastError) {
        console.warn('Could not focus the Beacon Remote window:', chromeApi.runtime.lastError);
      }
    });
    console.log('Tasking remote command sent');
    sendResponse({ success: true });
  });
}
