import { describe, expect, it, vi } from 'vitest';
import type { PermissionRequestPayload } from '../src/shared/types';
import { PermissionManager } from '../src/main/privacy/PermissionManager';

describe('PermissionManager', () => {
  it('denies by default when no prompt emitter is configured or permission is unknown', async () => {
    const pm = new PermissionManager();

    expect(pm.checkPermission(null, 'camera', 'https://example.com')).toBe(false);
    expect(await pm.requestPermission(null, 'camera', 'https://example.com')).toBe(false);
    expect(await pm.requestPermission(null, 'unknown-perm', 'https://example.com')).toBe(false);
    expect(await pm.requestPermission(null, 'camera', '')).toBe(false);
  });

  it('persists allow decisions for a site and skips future prompts', async () => {
    const prompts: PermissionRequestPayload[] = [];
    const pm = new PermissionManager({
      sendToRenderer: (_channel, payload) => {
        prompts.push(payload as PermissionRequestPayload);
      },
    });

    const pending = pm.requestPermission(null, 'geolocation', 'https://maps.example.com/view');
    expect(prompts).toHaveLength(1);
    expect(prompts[0].origin).toBe('https://maps.example.com');
    expect(prompts[0].permission).toBe('geolocation');

    pm.handlePromptResponse(prompts[0].id, 'allow');
    expect(await pending).toBe(true);

    // Persisted in storage
    const saved = pm.listPermissions();
    expect(saved).toHaveLength(1);
    expect(saved[0].decision).toBe('allow');

    // Subsequent check & request succeed without prompting again
    expect(pm.checkPermission(null, 'geolocation', 'https://maps.example.com')).toBe(true);
    expect(await pm.requestPermission(null, 'geolocation', 'https://maps.example.com')).toBe(true);
    expect(prompts).toHaveLength(1);
  });

  it('grants allow-once in memory only and clears on clearAllowOnceGrants()', async () => {
    const prompts: PermissionRequestPayload[] = [];
    const pm = new PermissionManager({
      sendToRenderer: (_channel, payload) => {
        prompts.push(payload as PermissionRequestPayload);
      },
    });

    const pending = pm.requestPermission(null, 'notifications', 'https://chat.example.com');
    expect(prompts).toHaveLength(1);
    pm.handlePromptResponse(prompts[0].id, 'allow-once');

    expect(await pending).toBe(true);
    expect(pm.listPermissions()).toHaveLength(0);
    expect(pm.checkPermission(null, 'notifications', 'https://chat.example.com')).toBe(true);

    pm.clearAllowOnceGrants();
    expect(pm.checkPermission(null, 'notifications', 'https://chat.example.com')).toBe(false);
  });

  it('persists deny decisions and supports deleting rules', async () => {
    const sendToRenderer = vi.fn();
    const pm = new PermissionManager({ sendToRenderer });

    const pending = pm.requestPermission(null, 'microphone', 'https://untrusted.example.com');
    const req = sendToRenderer.mock.calls[0][1] as PermissionRequestPayload;
    pm.handlePromptResponse(req.id, 'deny');

    expect(await pending).toBe(false);
    const rules = pm.listPermissions();
    expect(rules).toHaveLength(1);
    expect(rules[0].decision).toBe('deny');

    // Subsequent request is immediately denied without prompting
    expect(await pm.requestPermission(null, 'microphone', 'https://untrusted.example.com')).toBe(
      false
    );
    expect(sendToRenderer).toHaveBeenCalledTimes(1);

    // Deleting the rule removes it
    const remaining = pm.deletePermission(rules[0].id);
    expect(remaining).toHaveLength(0);
    expect(pm.checkPermission(null, 'microphone', 'https://untrusted.example.com')).toBe(false);
  });

  it('auto-expires sensitive allow permissions older than 24 hours', () => {
    const expiredAt = Date.now() - 25 * 60 * 60 * 1000;
    const records = [
      {
        id: 'p-1',
        origin: 'https://meet.example.com',
        permission: 'camera' as const,
        decision: 'allow' as const,
        updatedAt: expiredAt,
      },
    ];
    const pm = new PermissionManager({
      storage: {
        listPermissions: () => [...records],
        upsertPermission: () => [...records],
        deletePermission: (id) => {
          const idx = records.findIndex((r) => r.id === id);
          if (idx >= 0) records.splice(idx, 1);
          return [...records];
        },
      },
    });
    expect(pm.checkPermission(null, 'camera', 'https://meet.example.com')).toBe(false);
    expect(records).toHaveLength(0);
  });
});
