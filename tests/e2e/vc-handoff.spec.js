const { test, expect, chromium } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const extensionPath = path.resolve(__dirname, '../..');
const fixturePath = path.resolve(__dirname, '../fixtures/journey-sandbox.html');
const fixtureUrl = pathToFileURL(fixturePath).href;
const allowLaunchSkip = process.env.VC_ALLOW_LAUNCH_SKIP === '1';

test.describe('VibeCoding Assist - User Journey Automation', () => {
  let context;
  let launchError = null;

  async function getServiceWorker() {
    const workers = context.serviceWorkers();
    if (workers.length > 0) {
      return workers[0];
    }
    return await context.waitForEvent('serviceworker');
  }

  async function runtimeMessage(message) {
    const worker = await getServiceWorker();
    return await worker.evaluate(async (msg) => {
      return await chrome.runtime.sendMessage(msg);
    }, message);
  }

  async function storageGet(keys) {
    const worker = await getServiceWorker();
    return await worker.evaluate(async (targetKeys) => {
      return await new Promise((resolve) => {
        chrome.storage.local.get(targetKeys, resolve);
      });
    }, keys);
  }

  async function storageSet(data) {
    const worker = await getServiceWorker();
    return await worker.evaluate(async (payload) => {
      await chrome.storage.local.set(payload);
      return true;
    }, data);
  }

  async function storageClear() {
    const worker = await getServiceWorker();
    return await worker.evaluate(async () => {
      await chrome.storage.local.clear();
      return true;
    });
  }

  test.beforeAll(async () => {
    try {
      context = await chromium.launchPersistentContext('', {
        headless: false,
        args: [
          `--disable-extensions-except=${extensionPath}`,
          `--load-extension=${extensionPath}`
        ]
      });

      await getServiceWorker();
    } catch (error) {
      launchError = error;
    }
  });

  test.afterAll(async () => {
    if (context) {
      await context.close();
    }
  });

  test.beforeEach(async () => {
    if (launchError && allowLaunchSkip) {
      test.skip(true, `Chromium launch unavailable in this environment: ${launchError?.message || 'unknown error'}`);
    }

    if (launchError && !allowLaunchSkip) {
      throw launchError;
    }

    await storageClear();
  });

  test('J-01: 운영자가 요소를 선택하면 브릿지 이벤트와 로컬 저장이 모두 완료된다', async () => {
    const page = await context.newPage();
    await page.goto(fixtureUrl);

    await page.evaluate(() => {
      window.__vcBridgePayloadPromise = new Promise((resolve) => {
        window.addEventListener('message', function onBridgeMessage(event) {
          if (event.data?.source !== 'VIBE_CODING_PICKER') return;
          if (event.data?.type !== 'VIBE_CODING_ELEMENT_SELECTED') return;

          window.removeEventListener('message', onBridgeMessage);
          resolve(event.data.payload);
        });
      });
    });

    const startResult = await runtimeMessage({ type: 'VC_START_PICKER' });
    expect(startResult.success).toBe(true);
    expect(startResult.tabId).toBeDefined();

    await page.waitForSelector('#vc-pick-panel');
    await page.click('#primary-action');

    const bridgePayload = await page.evaluate(() => window.__vcBridgePayloadPromise);
    expect(bridgePayload).toBeTruthy();
    expect(bridgePayload.element.selector).toBe('#primary-action');
    expect(bridgePayload.element.selectorStack.id).toBe('#primary-action');

    const storage = await storageGet(['vc_last_handoff', 'vc_handoffs']);
    expect(storage.vc_last_handoff).toBeTruthy();
    expect(storage.vc_last_handoff.element.selector).toBe('#primary-action');
    expect(Array.isArray(storage.vc_handoffs)).toBeTruthy();
    expect(storage.vc_handoffs.length).toBe(1);

    const stopResult = await runtimeMessage({ type: 'VC_STOP_PICKER', tabId: startResult.tabId });
    expect(stopResult.success).toBe(true);
    await expect(page.locator('#vc-pick-panel')).toHaveCount(0);

    await page.close();
  });

  test('J-02: Webhook 전송 실패 시에도 로컬 저장은 유지된다', async () => {
    await storageSet({
      vc_agent_config: {
        endpoint: 'http://127.0.0.1:9/unreachable',
        updatedAt: new Date().toISOString()
      }
    });

    const response = await runtimeMessage({
      type: 'VC_ELEMENT_PICKED',
      payload: {
        handoffId: `vc_test_${Date.now()}`,
        sentAt: new Date().toISOString(),
        page: {
          url: 'https://example.test/journey',
          title: 'Journey Test',
          hostname: 'example.test'
        },
        element: {
          selector: '#manual-target',
          selectorStack: {
            id: '#manual-target',
            attr: '[data-testid="manual-target"]',
            css: '.manual-target',
            structural: 'body > main:nth-child(1)',
            text: '수동 대상'
          },
          text: '수동 대상',
          tagName: 'button',
          attributes: {
            id: 'manual-target',
            'data-testid': 'manual-target'
          },
          rect: { top: 120, left: 80, width: 140, height: 42 },
          viewport: { width: 1280, height: 720 },
          htmlSnippet: '<button id="manual-target">수동 대상</button>'
        }
      }
    });

    expect(response.success).toBe(true);
    expect(response.handoffId.startsWith('vc_test_')).toBe(true);
    expect(response.forwarded).toBe(false);
    expect(response.forwardError).toBeTruthy();

    const storage = await storageGet(['vc_last_handoff', 'vc_handoffs']);
    expect(storage.vc_last_handoff).toBeTruthy();
    expect(storage.vc_last_handoff.handoffId).toBe(response.handoffId);
    expect(Array.isArray(storage.vc_handoffs)).toBeTruthy();
    expect(storage.vc_handoffs.length).toBe(1);
  });
});
