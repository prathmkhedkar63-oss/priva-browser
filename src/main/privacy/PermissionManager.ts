import crypto from 'node:crypto';
import type { WebContents } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  PermissionDecision,
  PermissionRequestPayload,
  PermissionType,
  SitePermissionRecord,
} from '../../shared/types';
import { getOriginSafe, isInternalUrl } from '../../shared/url';

export interface PermissionStorageAdapter {
  listPermissions(): SitePermissionRecord[];
  upsertPermission(
    origin: string,
    permission: PermissionType,
    decision: 'allow' | 'deny'
  ): SitePermissionRecord[];
  deletePermission(id: string): SitePermissionRecord[];
}

class InMemoryPermissionStorage implements PermissionStorageAdapter {
  private records = new Map<string, SitePermissionRecord>();

  listPermissions(): SitePermissionRecord[] {
    return Array.from(this.records.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  upsertPermission(
    origin: string,
    permission: PermissionType,
    decision: 'allow' | 'deny'
  ): SitePermissionRecord[] {
    const key = `${origin}::${permission}`;
    const existing = this.records.get(key);
    const record: SitePermissionRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      origin,
      permission,
      decision,
      updatedAt: Date.now(),
    };
    this.records.set(key, record);
    return this.listPermissions();
  }

  deletePermission(id: string): SitePermissionRecord[] {
    for (const [key, rec] of this.records.entries()) {
      if (rec.id === id) {
        this.records.delete(key);
        break;
      }
    }
    return this.listPermissions();
  }
}

export interface PermissionManagerOptions {
  storage?: PermissionStorageAdapter;
  sendToRenderer?: (channel: string, payload: unknown) => void;
  getTabIdForWebContents?: (wc: WebContents) => string;
  isPrivateWebContents?: (wc: WebContents) => boolean;
  promptTimeoutMs?: number;
}

interface PendingPrompt {
  id: string;
  origin: string;
  permission: PermissionType;
  isPrivate: boolean;
  timer: ReturnType<typeof setTimeout>;
  resolvers: Array<(decision: PermissionDecision) => void>;
}

const DEFAULT_PROMPT_TIMEOUT_MS = 30_000;

export function mapElectronPermission(
  electronPermission: string,
  details?: { mediaTypes?: string[]; mediaType?: string }
): PermissionType | null {
  switch (electronPermission) {
    case 'media': {
      const types = details?.mediaTypes ?? (details?.mediaType ? [details.mediaType] : []);
      const hasVideo = types.includes('video');
      const hasAudio = types.includes('audio');
      if (hasVideo && !hasAudio) return 'camera';
      if (hasAudio && !hasVideo) return 'microphone';
      return 'media';
    }
    case 'camera':
      return 'camera';
    case 'microphone':
      return 'microphone';
    case 'geolocation':
      return 'geolocation';
    case 'notifications':
      return 'notifications';
    case 'clipboard-read':
    case 'clipboard-sanitized-write':
    case 'clipboard':
      return 'clipboard';
    case 'openExternal':
    case 'window-open':
    case 'popups':
      return 'popups';
    case 'download':
    case 'downloads':
      return 'downloads';
    default:
      return null;
  }
}

export class PermissionManager {
  private storage: PermissionStorageAdapter;
  private sendToRenderer?: (channel: string, payload: unknown) => void;
  private getTabIdForWebContents?: (wc: WebContents) => string;
  private isPrivateWebContents?: (wc: WebContents) => boolean;
  private promptTimeoutMs: number;

  /** In-memory allow-once grants keyed by `${origin}::${permission}` */
  private allowOnceGrants = new Set<string>();
  /** Pending interactive prompts keyed by prompt ID */
  private pendingById = new Map<string, PendingPrompt>();
  /** Deduplication map keyed by `${origin}::${permission}` -> prompt ID */
  private pendingByKey = new Map<string, string>();

  constructor(options: PermissionManagerOptions = {}) {
    this.storage = options.storage ?? new InMemoryPermissionStorage();
    this.sendToRenderer = options.sendToRenderer;
    this.getTabIdForWebContents = options.getTabIdForWebContents;
    this.isPrivateWebContents = options.isPrivateWebContents;
    this.promptTimeoutMs = options.promptTimeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
  }

  setStorageAdapter(storage: PermissionStorageAdapter): void {
    this.storage = storage;
  }

  setRendererEmitter(fn: (channel: string, payload: unknown) => void): void {
    this.sendToRenderer = fn;
  }

  listPermissions(): SitePermissionRecord[] {
    return this.storage.listPermissions();
  }

  setPermission(
    origin: string,
    permission: PermissionType,
    decision: 'allow' | 'deny'
  ): SitePermissionRecord[] {
    const normalized = this.normalizeOrigin(origin);
    if (!normalized) return this.storage.listPermissions();
    if (decision === 'deny') {
      this.allowOnceGrants.delete(this.makeKey(normalized, permission));
    }
    return this.storage.upsertPermission(normalized, permission, decision);
  }

  deletePermission(id: string): SitePermissionRecord[] {
    return this.storage.deletePermission(id);
  }

  clearAllowOnceGrants(): void {
    this.allowOnceGrants.clear();
  }

  private normalizeOrigin(originOrUrl: string): string {
    if (!originOrUrl) return '';
    if (isInternalUrl(originOrUrl)) return 'priva://internal';
    const extracted = getOriginSafe(originOrUrl);
    return extracted || originOrUrl;
  }

  private makeKey(origin: string, permission: PermissionType): string {
    return `${origin}::${permission}`;
  }

  private static readonly SENSITIVE_EXPIRY_MS = 24 * 60 * 60 * 1000;
  private static readonly EXPIRING_PERMISSIONS = new Set<PermissionType>([
    'camera',
    'microphone',
    'media',
    'geolocation',
  ]);

  private getSavedDecision(origin: string, permission: PermissionType): 'allow' | 'deny' | null {
    const records = this.storage.listPermissions();
    const now = Date.now();
    for (const rec of records) {
      const isMatch =
        rec.origin === origin &&
        (rec.permission === permission ||
          (rec.permission === 'media' &&
            (permission === 'camera' || permission === 'microphone') &&
            rec.decision === 'allow'));
      if (!isMatch) continue;
      if (
        rec.decision === 'allow' &&
        PermissionManager.EXPIRING_PERMISSIONS.has(rec.permission) &&
        now - rec.updatedAt > PermissionManager.SENSITIVE_EXPIRY_MS
      ) {
        this.storage.deletePermission(rec.id);
        return null;
      }
      return rec.decision;
    }
    return null;
  }

  checkPermission(
    wc: WebContents | null,
    electronPermission: string,
    requestingOrigin: string,
    details?: { mediaTypes?: string[]; mediaType?: string }
  ): boolean {
    if (electronPermission === 'fullscreen') {
      return true;
    }

    const origin = this.normalizeOrigin(requestingOrigin || (wc ? wc.getURL() : ''));
    if (origin === 'priva://internal') {
      return true;
    }

    const mapped = mapElectronPermission(electronPermission, details);
    if (!mapped) {
      return false;
    }

    const key = this.makeKey(origin, mapped);
    if (this.allowOnceGrants.has(key)) {
      return true;
    }
    if (
      (mapped === 'camera' || mapped === 'microphone') &&
      this.allowOnceGrants.has(this.makeKey(origin, 'media'))
    ) {
      return true;
    }

    return this.getSavedDecision(origin, mapped) === 'allow';
  }

  async requestPermission(
    wc: WebContents | null,
    electronPermission: string,
    requestingOrigin: string,
    details?: { mediaTypes?: string[]; mediaType?: string }
  ): Promise<boolean> {
    if (electronPermission === 'fullscreen') {
      return true;
    }

    const origin = this.normalizeOrigin(requestingOrigin || (wc ? wc.getURL() : ''));
    if (!origin) {
      return false;
    }
    if (origin === 'priva://internal') {
      return true;
    }

    const mapped = mapElectronPermission(electronPermission, details);
    if (!mapped) {
      return false;
    }

    const key = this.makeKey(origin, mapped);
    if (this.allowOnceGrants.has(key)) {
      return true;
    }

    const saved = this.getSavedDecision(origin, mapped);
    if (saved === 'allow') return true;
    if (saved === 'deny') return false;

    // No emitter available -> deny by default
    if (!this.sendToRenderer) {
      return false;
    }

    const isPrivate = wc && this.isPrivateWebContents ? this.isPrivateWebContents(wc) : false;

    // Deduplicate concurrent prompts for the same origin + permission
    const existingPromptId = this.pendingByKey.get(key);
    if (existingPromptId) {
      const existing = this.pendingById.get(existingPromptId);
      if (existing) {
        return new Promise<boolean>((resolve) => {
          existing.resolvers.push((decision) => resolve(decision !== 'deny'));
        });
      }
    }

    const id = crypto.randomUUID();
    const tabId = wc && this.getTabIdForWebContents ? this.getTabIdForWebContents(wc) : '';

    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.resolvePrompt(id, 'deny');
      }, this.promptTimeoutMs);

      const pending: PendingPrompt = {
        id,
        origin,
        permission: mapped,
        isPrivate,
        timer,
        resolvers: [(decision) => resolve(decision !== 'deny')],
      };

      this.pendingById.set(id, pending);
      this.pendingByKey.set(key, id);

      const payload: PermissionRequestPayload = {
        id,
        origin,
        permission: mapped,
        tabId,
      };
      this.sendToRenderer!(IPC_CHANNELS.PERMISSION_PROMPT, payload);
    });
  }

  handlePromptResponse(id: string, decision: PermissionDecision): void {
    const normalized: PermissionDecision =
      decision === 'allow' || decision === 'allow-once' || decision === 'deny' ? decision : 'deny';
    this.resolvePrompt(id, normalized);
  }

  private resolvePrompt(id: string, decision: PermissionDecision): void {
    const pending = this.pendingById.get(id);
    if (!pending) return;

    clearTimeout(pending.timer);
    this.pendingById.delete(id);
    const key = this.makeKey(pending.origin, pending.permission);
    if (this.pendingByKey.get(key) === id) {
      this.pendingByKey.delete(key);
    }

    if (decision === 'allow-once' || (decision === 'allow' && pending.isPrivate)) {
      this.allowOnceGrants.add(key);
    } else if (decision === 'allow' && !pending.isPrivate) {
      this.storage.upsertPermission(pending.origin, pending.permission, 'allow');
    } else if (decision === 'deny' && !pending.isPrivate) {
      this.storage.upsertPermission(pending.origin, pending.permission, 'deny');
    }

    for (const resolver of pending.resolvers) {
      resolver(decision);
    }
  }
}
