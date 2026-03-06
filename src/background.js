chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      await handleMessage(message, sender, sendResponse);
    } catch (error) {
      console.error('[VibeCoding Assist] Background message handling failed:', error);
      sendResponse({
        success: false,
        error: 'INTERNAL_ERROR',
        message: error?.message || 'Unknown background error'
      });
    }
  })();
  return true;
});

chrome.action.onClicked.addListener(async (tab) => {
  if (tab?.id) {
    await startPickerOnTab(tab.id);
  }
});

async function handleMessage(message, sender, sendResponse) {
  switch (message.type) {
    case 'VC_START_PICKER': {
      const targetTabId = await resolveTargetTabId(message.tabId, sender);
      if (!targetTabId) {
        sendResponse({ success: false, error: 'NO_TARGET_TAB' });
        break;
      }

      await startPickerOnTab(targetTabId);
      sendResponse({ success: true, tabId: targetTabId });
      break;
    }

    case 'VC_STOP_PICKER': {
      const targetTabId = await resolveTargetTabId(message.tabId, sender);
      if (!targetTabId) {
        sendResponse({ success: false, error: 'NO_TARGET_TAB' });
        break;
      }

      await sendToTab(targetTabId, { type: 'VC_STOP_PICKER' });
      sendResponse({ success: true, tabId: targetTabId });
      break;
    }

    case 'VC_ELEMENT_PICKED': {
      const result = await saveAndForwardHandoff(message.payload, sender.tab);
      sendResponse({ success: true, ...result });
      break;
    }

    default:
      sendResponse({ success: false, error: 'UNKNOWN_MESSAGE' });
      break;
  }
}

async function resolveTargetTabId(explicitTabId, sender) {
  if (Number.isInteger(explicitTabId)) {
    return explicitTabId;
  }

  if (sender?.tab?.id) {
    return sender.tab.id;
  }

  const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return activeTab?.id || null;
}

async function startPickerOnTab(tabId) {
  if (!tabId) return;

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['src/content.js']
  });

  await sendToTab(tabId, { type: 'VC_START_PICKER' });
}

async function saveAndForwardHandoff(payload, tab) {
  const handoff = {
    handoffId: payload?.handoffId || `vc_${Date.now()}`,
    sentAt: payload?.sentAt || new Date().toISOString(),
    receivedAt: new Date().toISOString(),
    page: payload?.page || {
      url: tab?.url || null,
      title: null,
      hostname: null
    },
    element: payload?.element || null,
    tabId: tab?.id || null,
    tabUrl: tab?.url || payload?.page?.url || null
  };

  const result = await chrome.storage.local.get(['vc_handoffs', 'vc_agent_config']);
  const current = Array.isArray(result.vc_handoffs) ? result.vc_handoffs : [];
  current.unshift(handoff);
  const trimmed = current.slice(0, 100);

  await chrome.storage.local.set({
    vc_handoffs: trimmed,
    vc_last_handoff: handoff
  });

  let forwarded = false;
  let forwardError = null;
  const endpoint = result.vc_agent_config?.endpoint;

  if (endpoint) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(handoff)
      });

      forwarded = response.ok;
      if (!response.ok) {
        forwardError = `HTTP_${response.status}`;
      }
    } catch (error) {
      forwardError = error?.message || 'NETWORK_ERROR';
    }
  }

  return {
    handoffId: handoff.handoffId,
    storedCount: trimmed.length,
    forwarded,
    forwardError
  };
}

async function sendToTab(tabId, message) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    console.warn('[VibeCoding Assist] Tab message failed:', error);
  }
}
