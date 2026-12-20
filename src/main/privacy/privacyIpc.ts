import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  PermissionDecision,
  PermissionType,
  SitePrivacySettings,
} from '../../shared/types';
import type { PermissionManager } from './PermissionManager';
import type { PrivacyManager } from './PrivacyManager';

const VALID_PERMISSIONS = new Set<PermissionType>([
  'camera',
  'microphone',
  'geolocation',
  'notifications',
  'clipboard',
  'popups',
  'downloads',
  'media',
]);

const VALID_DECISIONS = new Set<PermissionDecision>(['allow', 'allow-once', 'deny']);

export function registerPrivacyIpc(
  privacyManager: PrivacyManager,
  permissionManager: PermissionManager
): void {
  ipcMain.handle(IPC_CHANNELS.PRIVACY_GET_STATS, () => {
    return privacyManager.getStats();
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_GET_SITE_SETTINGS, (_event, origin: unknown) => {
    if (typeof origin !== 'string') {
      throw new Error('Invalid origin');
    }
    return privacyManager.getSiteSettings(origin);
  });

  ipcMain.handle(
    IPC_CHANNELS.PRIVACY_SET_SITE_SETTINGS,
    (_event, settings: unknown) => {
      if (!settings || typeof settings !== 'object') {
        throw new Error('Invalid site settings payload');
      }
      const s = settings as SitePrivacySettings;
      if (typeof s.origin !== 'string' || !s.origin.trim()) {
        throw new Error('Invalid site origin');
      }
      return privacyManager.setSiteSettings(s);
    }
  );

  ipcMain.handle(IPC_CHANNELS.PRIVACY_GET_FILTER_LISTS, () => {
    return privacyManager.getFilterLists();
  });

  ipcMain.handle(
    IPC_CHANNELS.PRIVACY_TOGGLE_FILTER_LIST,
    (_event, id: unknown, enabled: unknown) => {
      if (typeof id !== 'string' || typeof enabled !== 'boolean') {
        throw new Error('Invalid filter list toggle arguments');
      }
      return privacyManager.toggleFilterList(id, enabled);
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PRIVACY_ADD_CUSTOM_FILTER,
    (_event, name: unknown, url: unknown) => {
      if (typeof name !== 'string' || typeof url !== 'string') {
        throw new Error('Invalid custom filter arguments');
      }
      return privacyManager.addCustomFilter(name, url);
    }
  );

  ipcMain.handle(IPC_CHANNELS.PRIVACY_UPDATE_FILTER_LISTS, () => {
    return privacyManager.updateFilterLists();
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_GET_ALLOWLIST, () => {
    return privacyManager.getAllowlist();
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_TOGGLE_ALLOWLIST, (_event, origin: unknown) => {
    if (typeof origin !== 'string') {
      throw new Error('Invalid allowlist origin');
    }
    return privacyManager.toggleAllowlist(origin);
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_CLEAR_BROWSING_DATA, (_event, opts: unknown) => {
    const raw = (opts && typeof opts === 'object' ? opts : {}) as Record<string, unknown>;
    return privacyManager.clearBrowsingData({
      history: Boolean(raw.history),
      cookies: Boolean(raw.cookies),
      cache: Boolean(raw.cache),
      downloads: Boolean(raw.downloads),
    });
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_LIST_COOKIES, (_event, filterDomain?: unknown) => {
    return privacyManager.listCookies(typeof filterDomain === 'string' ? filterDomain : undefined);
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_REMOVE_COOKIE, (_event, url: unknown, name: unknown) => {
    if (typeof url !== 'string' || !url || typeof name !== 'string' || !name) {
      throw new Error('Invalid cookie removal arguments');
    }
    return privacyManager.removeCookie(url, name);
  });

  ipcMain.handle(IPC_CHANNELS.PRIVACY_CLEAR_SITE_COOKIES, (_event, domain: unknown) => {
    if (typeof domain !== 'string' || !domain.trim()) {
      throw new Error('Invalid domain for clearing cookies');
    }
    return privacyManager.clearSiteCookies(domain);
  });

  ipcMain.handle(IPC_CHANNELS.PERMISSION_LIST, () => {
    return permissionManager.listPermissions();
  });

  ipcMain.handle(
    IPC_CHANNELS.PERMISSION_SET,
    (_event, origin: unknown, permission: unknown, decision: unknown) => {
      if (
        typeof origin !== 'string' ||
        typeof permission !== 'string' ||
        !VALID_PERMISSIONS.has(permission as PermissionType) ||
        (decision !== 'allow' && decision !== 'deny')
      ) {
        throw new Error('Invalid permission set arguments');
      }
      return permissionManager.setPermission(origin, permission as PermissionType, decision);
    }
  );

  ipcMain.handle(IPC_CHANNELS.PERMISSION_DELETE, (_event, id: unknown) => {
    if (typeof id !== 'string') {
      throw new Error('Invalid permission id');
    }
    return permissionManager.deletePermission(id);
  });

  ipcMain.handle(
    IPC_CHANNELS.PERMISSION_RESPONSE,
    (_event, id: unknown, decision: unknown) => {
      if (
        typeof id !== 'string' ||
        typeof decision !== 'string' ||
        !VALID_DECISIONS.has(decision as PermissionDecision)
      ) {
        throw new Error('Invalid permission response arguments');
      }
      permissionManager.handlePromptResponse(id, decision as PermissionDecision);
    }
  );
}
