import { describe, it, expect, vi } from 'vitest';
import { openInRemoteTab } from './openInRemoteTab.js';

// Chrome reports a failed call through runtime.lastError, set only while that
// call's callback runs.
function stubChrome({ tabError, windowError } = {}) {
  const runtime = {};
  const call = (error, result, cb) => {
    runtime.lastError = error;
    cb(result);
    runtime.lastError = undefined;
  };
  return {
    runtime,
    tabs: { update: vi.fn((_id, _props, cb) => call(tabError, tabError ? undefined : { windowId: 7 }, cb)) },
    windows: { update: vi.fn((_id, _props, cb) => call(windowError, undefined, cb)) },
  };
}

describe('openInRemoteTab', () => {
  it('loads the url, switches to the tab and focuses its window', () => {
    const chromeApi = stubChrome();
    const sendResponse = vi.fn();
    openInRemoteTab(chromeApi, 3, 'https://beacon.test/Jobs/1', sendResponse);
    expect(chromeApi.tabs.update).toHaveBeenCalledWith(3, { url: 'https://beacon.test/Jobs/1', active: true }, expect.any(Function));
    expect(chromeApi.windows.update).toHaveBeenCalledWith(7, { focused: true }, expect.any(Function));
    expect(sendResponse).toHaveBeenCalledWith({ success: true });
  });

  it('reports a closed tab and leaves window focus alone', () => {
    const chromeApi = stubChrome({ tabError: { message: 'No tab with id: 3.' } });
    const sendResponse = vi.fn();
    openInRemoteTab(chromeApi, 3, 'https://beacon.test/Jobs/1', sendResponse);
    expect(chromeApi.windows.update).not.toHaveBeenCalled();
    expect(sendResponse).toHaveBeenCalledWith({ error: 'Failed to send tasking remote command', message: 'No tab with id: 3.' });
  });

  it('still succeeds when the window cannot be focused', () => {
    const chromeApi = stubChrome({ windowError: { message: 'nope' } });
    const sendResponse = vi.fn();
    openInRemoteTab(chromeApi, 3, 'https://beacon.test/Jobs/1', sendResponse);
    expect(sendResponse).toHaveBeenCalledWith({ success: true });
  });
});
