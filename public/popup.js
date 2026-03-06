const elements = {
  startPick: document.getElementById('start-pick'),
  stopPick: document.getElementById('stop-pick'),
  endpoint: document.getElementById('endpoint'),
  saveEndpoint: document.getElementById('save-endpoint'),
  clearHistory: document.getElementById('clear-history'),
  status: document.getElementById('status'),
  lastHandoff: document.getElementById('last-handoff')
};

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();
  await hydrate();
});

function bindEvents() {
  elements.startPick.addEventListener('click', startPicker);
  elements.stopPick.addEventListener('click', stopPicker);
  elements.saveEndpoint.addEventListener('click', saveEndpoint);
  elements.clearHistory.addEventListener('click', clearHistory);
}

async function hydrate() {
  const result = await chrome.storage.local.get(['vc_agent_config', 'vc_last_handoff']);

  const endpoint = result.vc_agent_config?.endpoint || '';
  elements.endpoint.value = endpoint;

  if (result.vc_last_handoff) {
    elements.lastHandoff.textContent = JSON.stringify(result.vc_last_handoff, null, 2);
  }
}

async function startPicker() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    setStatus('활성 탭을 찾지 못했습니다.', true);
    return;
  }

  try {
    const response = await chrome.runtime.sendMessage({ type: 'VC_START_PICKER', tabId: tab.id });
    if (!response?.success) {
      setStatus(`요소 선택 시작 실패: ${response?.error || 'UNKNOWN_ERROR'}`, true);
      return;
    }

    setStatus('요소 선택 모드를 시작했습니다.');
    window.close();
  } catch (error) {
    setStatus('요소 선택 시작 중 오류가 발생했습니다.', true);
  }
}

async function stopPicker() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    setStatus('활성 탭을 찾지 못했습니다.', true);
    return;
  }

  try {
    const response = await chrome.runtime.sendMessage({ type: 'VC_STOP_PICKER', tabId: tab.id });
    if (!response?.success) {
      setStatus(`요소 선택 중지 실패: ${response?.error || 'UNKNOWN_ERROR'}`, true);
      return;
    }

    setStatus('요소 선택 모드를 중지했습니다.');
  } catch (error) {
    setStatus('요소 선택 중지 중 오류가 발생했습니다.', true);
  }
}

async function saveEndpoint() {
  const endpoint = elements.endpoint.value.trim();

  await chrome.storage.local.set({
    vc_agent_config: {
      endpoint,
      updatedAt: new Date().toISOString()
    }
  });

  setStatus(endpoint ? '엔드포인트를 저장했습니다.' : '엔드포인트를 비웠습니다.');
}

async function clearHistory() {
  await chrome.storage.local.remove(['vc_handoffs', 'vc_last_handoff']);
  elements.lastHandoff.textContent = '없음';
  setStatus('전달 이력을 초기화했습니다.');
}

function setStatus(message, isError = false) {
  elements.status.style.color = isError ? '#fca5a5' : '#86efac';
  elements.status.textContent = message;
}
