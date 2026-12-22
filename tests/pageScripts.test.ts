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
    const styles: Record<string, string> = {};
    const node: MockNode = {
      nodeType: 1,
      tagName: 'DIV',
      id: 'ad-slot',
      classList: ['ima-ad-container'],
      children: [],
      parentElement: body,
      isConnected: true,
      dataset: {},
      style: {
        setProperty: (k: string, v: string) => {
          styles[k] = v;
        },
        getPropertyValue: (k: string) => styles[k] ?? '',
      },
      setAttribute: () => undefined,
      matches: (selector) => selector.split(',').some((part) => part.trim() === '.ima-ad-container'),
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
    setTimeout: (fn: () => void) => {
      fn();
      return 0;
    },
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
  dataset?: Record<string, string>;
  style?: {
    setProperty: (k: string, v: string) => void;
    getPropertyValue: (k: string) => string;
  };
  setAttribute?: (k: string, v: string) => void;
  matches: (selector: string) => boolean;
  querySelectorAll: (selector: string) => MockNode[];
  remove: () => void;
}

function readFilterLog(message: string): Record<string, unknown> {
  if (message.startsWith('__priva:popup:')) {
    return JSON.parse(message.slice('__priva:popup:'.length)) as Record<string, unknown>;
  }
  return JSON.parse(message.slice('__priva:filter:'.length)) as Record<string, unknown>;
}

describe('injected ad cleanup and diagnostics', () => {
  it('collapses matching elements safely without removing DOM nodes', () => {
    const { logs, body, makeAdNode, mutationCallback } = runAdScript();
    expect(body.children).toHaveLength(1);
    expect(body.children[0].style?.getPropertyValue('display')).toBe('none');
    const initialCollapse = logs
      .map(readFilterLog)
      .find((record) => record.action === 'collapse-ad-element');
    expect(initialCollapse).toMatchObject({
      action: 'collapse-ad-element',
      selector: '.ima-ad-container',
    });

    const respawnedAd = makeAdNode();
    body.children.push(respawnedAd);
    mutationCallback()?.([{ type: 'childList', addedNodes: [respawnedAd] }]);

    expect(respawnedAd.style?.getPropertyValue('display')).toBe('none');
  });

  it('runs a second scan when the page load event completes', () => {
    const { body, makeAdNode, loadCallback } = runAdScript();
    const lateAd = makeAdNode();
    body.children.push(lateAd);
    loadCallback()?.();

    expect(lateAd.style?.getPropertyValue('display')).toBe('none');
  });

  it('blocks known ad popunder windows and emits popup analyzer events while leaving normal windows unchanged', () => {
    const { window, logs } = runAdScript();

    expect(window.open('https://popads.example/')).toBeNull();
    const popupLog = logs.find((message) => message.startsWith('__priva:popup:'));
    expect(popupLog).toBeDefined();
    expect(readFilterLog(popupLog!)).toMatchObject({
      reason: 'ad-network-popup',
      url: 'https://popads.example/',
    });
    expect(window.open('https://example.com/help')).toBe('opened');
  });
});
