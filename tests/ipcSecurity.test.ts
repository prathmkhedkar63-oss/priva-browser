import { describe, expect, it } from 'vitest';
import {
  ALLOWED_IPC_CHANNELS,
  IPC_CHANNELS,
  isValidHttpOrInternalUrl,
} from '../src/shared/ipc';

describe('IPC Security & URL Validation', () => {
  describe('ALLOWED_IPC_CHANNELS', () => {
    it('contains every defined IPC_CHANNELS value with no duplicates', () => {
      const values = Object.values(IPC_CHANNELS);
      expect(ALLOWED_IPC_CHANNELS.size).toBe(values.length);
      expect(IPC_CHANNELS.SETTINGS_UPDATED).toBe('priva:settings:updated');
      expect(ALLOWED_IPC_CHANNELS.has(IPC_CHANNELS.SETTINGS_UPDATED)).toBe(true);
      for (const channel of values) {
        expect(channel.startsWith('priva:')).toBe(true);
        expect(ALLOWED_IPC_CHANNELS.has(channel)).toBe(true);
      }
    });

    it('rejects arbitrary or unapproved channel names', () => {
      expect(ALLOWED_IPC_CHANNELS.has('electron:shell:exec')).toBe(false);
      expect(ALLOWED_IPC_CHANNELS.has('priva:admin:eval')).toBe(false);
      expect(ALLOWED_IPC_CHANNELS.has('')).toBe(false);
    });
  });

  describe('isValidHttpOrInternalUrl', () => {
    it('accepts https://, http://, priva://, and file:// URLs', () => {
      expect(isValidHttpOrInternalUrl('https://example.com')).toBe(true);
      expect(isValidHttpOrInternalUrl('http://localhost:3000')).toBe(true);
      expect(isValidHttpOrInternalUrl('priva://player')).toBe(true);
      expect(isValidHttpOrInternalUrl('file:///C:/videos/sample.mp4')).toBe(true);
    });

    it('rejects dangerous schemes like javascript:, data:, vbscript:', () => {
      expect(isValidHttpOrInternalUrl('javascript:alert(1)')).toBe(false);
      expect(isValidHttpOrInternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
      expect(isValidHttpOrInternalUrl('vbscript:msgbox(1)')).toBe(false);
      expect(isValidHttpOrInternalUrl('about:blank')).toBe(false);
    });

    it('rejects empty strings, oversized strings, and non-strings', () => {
      expect(isValidHttpOrInternalUrl('')).toBe(false);
      expect(isValidHttpOrInternalUrl('https://example.com/' + 'a'.repeat(4100))).toBe(false);
      expect(isValidHttpOrInternalUrl(null)).toBe(false);
      expect(isValidHttpOrInternalUrl(undefined)).toBe(false);
      expect(isValidHttpOrInternalUrl(12345)).toBe(false);
      expect(isValidHttpOrInternalUrl({ url: 'https://example.com' })).toBe(false);
    });
  });
});
