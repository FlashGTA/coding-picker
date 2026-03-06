(() => {
  if (window.__vibeCodingPickerInjected) {
    return;
  }
  window.__vibeCodingPickerInjected = true;

  const state = {
    active: false,
    highlighted: null,
    panel: null
  };

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'VC_START_PICKER') {
      activatePicker();
    } else if (message.type === 'VC_STOP_PICKER') {
      deactivatePicker();
    }
  });

  function activatePicker() {
    if (state.active) return;

    state.active = true;
    injectStyles();
    mountPanel();

    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeydown, true);
  }

  function deactivatePicker() {
    state.active = false;
    document.removeEventListener('mousemove', onMouseMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKeydown, true);

    setHighlight(null);
    if (state.panel) {
      state.panel.remove();
      state.panel = null;
    }
  }

  function onMouseMove(event) {
    if (!state.active) return;
    if (state.panel && state.panel.contains(event.target)) return;
    setHighlight(event.target);
  }

  function onClick(event) {
    if (!state.active) return;
    if (state.panel && state.panel.contains(event.target)) return;

    event.preventDefault();
    event.stopPropagation();

    const target = event.target;
    const selectorStack = generateSelectorStack(target);
    const selector = selectorStack.id || selectorStack.attr || selectorStack.css || selectorStack.structural;
    const payload = {
      handoffId: `vc_${Date.now()}`,
      sentAt: new Date().toISOString(),
      page: {
        url: location.href,
        title: document.title,
        hostname: location.hostname
      },
      element: {
        selector,
        selectorStack,
        text: selectorStack.text || '',
        tagName: target.tagName?.toLowerCase() || null,
        attributes: collectAttributes(target),
        rect: collectRect(target),
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight
        },
        htmlSnippet: (target.outerHTML || '').slice(0, 300)
      }
    };

    postToPageAgent(payload);

    chrome.runtime.sendMessage({ type: 'VC_ELEMENT_PICKED', payload })
      .then((response) => {
        showPanelMessage(`전달 완료: ${response.handoffId}`);
      })
      .catch(() => {
        showPanelMessage('확장 전송 실패, 페이지 브릿지 전송은 완료됨');
      });
  }

  function onKeydown(event) {
    if (!state.active) return;
    if (event.key === 'Escape') {
      deactivatePicker();
    }
  }

  function setHighlight(element) {
    if (state.highlighted) {
      state.highlighted.classList.remove('vc-highlight-target');
    }

    if (element) {
      element.classList.add('vc-highlight-target');
      state.highlighted = element;
    } else {
      state.highlighted = null;
    }
  }

  function collectAttributes(element) {
    const safeAttrs = new Set(['id', 'class', 'name', 'type', 'role', 'title', 'placeholder', 'href']);
    const attrs = {};

    Array.from(element.attributes || []).forEach((attr) => {
      const include = safeAttrs.has(attr.name) || attr.name.startsWith('data-') || attr.name.startsWith('aria-');
      if (include) {
        attrs[attr.name] = (attr.value || '').trim().slice(0, 160);
      }
    });

    return attrs;
  }

  function collectRect(element) {
    const rect = element.getBoundingClientRect();
    return {
      top: Math.round(rect.top),
      left: Math.round(rect.left),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    };
  }

  function generateSelectorStack(element) {
    const stack = {
      id: element.id ? `#${element.id}` : null,
      attr: null,
      css: null,
      structural: null,
      text: element.innerText?.trim()?.slice(0, 60) || null
    };

    for (const attr of Array.from(element.attributes || [])) {
      if (attr.name.startsWith('data-') && attr.value) {
        stack.attr = `[${attr.name}="${cssEscapeValue(attr.value)}"]`;
        break;
      }
    }

    if (element.className && typeof element.className === 'string') {
      const classes = element.className
        .trim()
        .split(/\s+/)
        .filter((name) => name && !name.includes('vc-highlight-target'))
        .slice(0, 3)
        .map(cssEscapeClassName);

      if (classes.length) {
        stack.css = `.${classes.join('.')}`;
      }
    }

    stack.structural = getStructuralSelector(element);
    return stack;
  }

  function cssEscapeValue(value) {
    return String(value).replace(/"/g, '\\"');
  }

  function cssEscapeClassName(name) {
    if (window.CSS && typeof window.CSS.escape === 'function') {
      return window.CSS.escape(name);
    }
    return String(name).replace(/[^a-zA-Z0-9_-]/g, '_');
  }

  function getStructuralSelector(element) {
    if (!element || element === document.body) {
      return 'body';
    }
    if (element.id) {
      return `#${element.id}`;
    }

    const parent = element.parentElement;
    if (!parent) {
      return element.tagName.toLowerCase();
    }

    const index = Array.from(parent.children).indexOf(element) + 1;
    return `${getStructuralSelector(parent)} > ${element.tagName.toLowerCase()}:nth-child(${index})`;
  }

  function postToPageAgent(payload) {
    window.postMessage({
      source: 'VIBE_CODING_PICKER',
      type: 'VIBE_CODING_ELEMENT_SELECTED',
      payload
    }, '*');
  }

  function mountPanel() {
    if (state.panel) return;

    const panel = document.createElement('div');
    panel.id = 'vc-pick-panel';
    panel.innerHTML = `
      <div class="vc-title">VibeCoding Assist</div>
      <div class="vc-desc">수정할 요소를 클릭하세요. ESC로 종료.</div>
      <div id="vc-panel-msg" class="vc-msg"></div>
      <button id="vc-stop-btn" type="button">종료</button>
    `;

    document.body.appendChild(panel);
    panel.querySelector('#vc-stop-btn').addEventListener('click', deactivatePicker);
    state.panel = panel;
  }

  function showPanelMessage(message) {
    const msgNode = document.getElementById('vc-panel-msg');
    if (!msgNode) return;

    msgNode.textContent = message;
  }

  function injectStyles() {
    if (document.getElementById('vc-pick-styles')) return;

    const style = document.createElement('style');
    style.id = 'vc-pick-styles';
    style.textContent = `
      .vc-highlight-target {
        outline: 3px solid #22c55e !important;
        outline-offset: 2px !important;
        background: rgba(34, 197, 94, 0.12) !important;
      }
      #vc-pick-panel {
        position: fixed;
        right: 16px;
        bottom: 16px;
        width: 280px;
        z-index: 2147483647;
        background: #111827;
        color: #e5e7eb;
        border: 1px solid #1f2937;
        border-radius: 12px;
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
        padding: 12px;
        font-family: "Noto Sans KR", "Apple SD Gothic Neo", sans-serif;
      }
      #vc-pick-panel .vc-title {
        font-size: 13px;
        font-weight: 800;
        margin-bottom: 5px;
      }
      #vc-pick-panel .vc-desc {
        font-size: 11px;
        color: #9ca3af;
        line-height: 1.35;
      }
      #vc-pick-panel .vc-msg {
        min-height: 16px;
        margin-top: 8px;
        font-size: 11px;
        color: #86efac;
      }
      #vc-stop-btn {
        margin-top: 8px;
        width: 100%;
        border: none;
        border-radius: 8px;
        padding: 8px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        background: #374151;
        color: #fff;
      }
    `;
    document.head.appendChild(style);
  }
})();
