import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/defaults';
import { buildPageScript } from '../src/shared/pageScripts';

function runAdScript() {
  const logs: string[] = [];
  let mutationCallback: ((records: Array<{ type: string; addedNodes: MockNode[]; target?: MockNode }>) => void) | null =
    null;
  let loadCallback: (() => void) | null = null;
  const body: MockNode = {
    nodeType: 1,
    tagName: 'BODY',
    id: '',
    classList: [],
    children: [],
    isConnected: true,
    matches: () => false,
    querySelectorAll: () => [],
    remove: () => undefined,
  };
  const makeAdNode = (): MockNode => {
    const node: MockNode = {
      nodeType: 1,
      tagName: 'DIV',
      id: 'ad-slot',
      classList: ['ad-container'],
      children: [],
      parentElement: body,
      isConnected: true,
      matches: (selector) => selector === '.ad-container',
      querySelectorAll: () => [],
      remove: () => {
        node.isConnected = false;
        const index = body.children.indexOf(node);
        if (index >= 0) body.children.splice(index, 1);
      },
    };
    return node;
  };
  const initialAd = makeAdNode();
  body.children.push(initialAd);
  const head = {
    appendChild: (node: unknown) => node,
  };
  const documentElement: MockNode = {
    nodeType: 1,
    tagName: 'HTML',
    id: '',
    classList: [],
    children: [head as unknown as MockNode, body],
    isConnected: true,
    matches: () => false,
    querySelectorAll: () => [],
    remove: () => undefined,
  };
  const document = {
    body,
    head,
    documentElement,
    currentScript: null,
    readyState: 'complete',
    getElementById: () => null,
    createElement: () => ({
      id: '',
      textContent: '',
      remove: () => undefined,
    }),
    addEventListener: () => undefined,
    querySelectorAll: (selector: string) =>
      body.children.filter((node) => node.isConnected && node.matches(selector)),
  };
  const window = {
    open: (..._args: string[]) => 'opened',
    addEventListener: (event: string, callback: () => void) => {
      if (event === 'load') loadCallback = callback;
    },
  };
  class MockMutationObserver {
    constructor(callback: typeof mutationCallback) {
      mutationCallback = callback;
    }

    observe() {}
  }

  const code = buildPageScript({
    ...DEFAULT_SETTINGS.privacy,
    forceDarkSites: false,
    skipOrigins: [],
  });
  runInNewContext(code, {
    window,
    document,
    location: { origin: 'https://example.com', hostname: 'example.com' },
    MutationObserver: MockMutationObserver,
    console: { info: (message: string) => logs.push(message) },
    setInterval: () => 0,
    clearInterval: () => undefined,
  });

  return {
    logs,
    window,
    makeAdNode,
    body,
    mutationCallback: () => mutationCallback,
    loadCallback: () => loadCallback,
  };
}

interface MockNode {
  nodeType: number;
  tagName: string;
  id: string;
  classList: string[];
  children: MockNode[];
  parentElement?: MockNode;
  isConnected: boolean;
  matches: (selector: string) => boolean;
  querySelectorAll: (selector: string) => MockNode[];
  remove: () => void;
}

function readFilterLog(message: string): Record<string, unknown> {
  return JSON.parse(message.slice('__priva:filter:'.length)) as Record<string, unknown>;
}

describe('injected ad cleanup and diagnostics', () => {
  it('removes matching elements on load and after mutations, reporting selector recurrence', () => {
    const { logs, body, makeAdNode, mutationCallback } = runAdScript();
    expect(body.children).toHaveLength(0);
    const initialRemoval = logs
      .map(readFilterLog)
      .find((record) => record.action === 'remove-ad-element');
    const initialScan = logs
      .map(readFilterLog)
      .find((record) => record.action === 'ad-scan-complete');
    expect(initialRemoval).toMatchObject({
      action: 'remove-ad-element',
      selector: '.ad-container',
      path: 'body > div#ad-slot',
      trigger: 'initial',
      selectorReappearedWithin5Seconds: false,
      sourceAttribution: 'unavailable',
    });
    expect(initialScan).toMatchObject({
      action: 'ad-scan-complete',
      trigger: 'initial',
      survivors: [],
    });

    const respawnedAd = makeAdNode();
    body.children.push(respawnedAd);
    mutationCallback()?.([{ type: 'childList', addedNodes: [respawnedAd] }]);

    expect(respawnedAd.isConnected).toBe(false);
    const mutationRemoval = logs
      .map(readFilterLog)
      .find((record) => record.action === 'remove-ad-element' && record.trigger === 'mutation');
    expect(mutationRemoval).toMatchObject({
      action: 'remove-ad-element',
      selector: '.ad-container',
      trigger: 'mutation',
      selectorReappearedWithin5Seconds: true,
    });
  });

  it('runs a full second scan when the page load event completes', () => {
    const { logs, body, makeAdNode, loadCallback } = runAdScript();
    const lateAd = makeAdNode();
    body.children.push(lateAd);
    loadCallback()?.();

    expect(lateAd.isConnected).toBe(false);
    const loadRemoval = logs
      .map(readFilterLog)
      .find((record) => record.action === 'remove-ad-element' && record.trigger === 'load');
    expect(loadRemoval).toMatchObject({
      action: 'remove-ad-element',
      selector: '.ad-container',
      trigger: 'load',
    });
  });

  it('blocks known ad popunder windows but leaves unrelated windows unchanged', () => {
    const { window, logs } = runAdScript();

    expect(window.open('https://popads.example/')).toBeNull();
    const popupLog = logs.find((message) => readFilterLog(message).action === 'block-window-open');
    expect(popupLog).toBeDefined();
    expect(readFilterLog(popupLog!)).toMatchObject({
      action: 'block-window-open',
      url: 'https://popads.example/',
      rule: 'known-popunder-provider',
    });
    expect(window.open('https://example.com/help')).toBe('opened');
  });
});
