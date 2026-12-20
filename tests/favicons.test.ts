import { describe, expect, it } from 'vitest';
import {
  getEngineColor,
  getEngineShortLabel,
  getFaviconUrl,
  getSiteInitial,
} from '../src/shared/favicons';

describe('favicons helpers', () => {
  it('uses only same-origin or local favicons and avoids external lookup requests', () => {
    expect(getFaviconUrl('https://github.com/prathmkhedkar63-oss/priva-browser')).toBe(
      ''
    );
    expect(getFaviconUrl('https://example.com', 'https://example.com/icon.png')).toBe(
      'https://example.com/icon.png'
    );
    expect(getFaviconUrl('https://example.com', 'https://cdn.example.com/icon.png')).toBe('');
    expect(getFaviconUrl('https://example.com', 'data:image/png;base64,abc')).toBe(
      'data:image/png;base64,abc'
    );
  });

  it('returns empty string for internal and localhost URLs', () => {
    expect(getFaviconUrl('priva://newtab')).toBe('');
    expect(getFaviconUrl('http://localhost:5173')).toBe('');
    expect(getFaviconUrl('http://127.0.0.1:8080')).toBe('');
    expect(getFaviconUrl('file:///C:/test.html')).toBe('');
  });

  it('extracts clean initials and engine badges', () => {
    expect(getSiteInitial('https://www.youtube.com/watch?v=1')).toBe('Y');
    expect(getSiteInitial('GitHub')).toBe('G');
    expect(getEngineShortLabel('google')).toBe('G');
    expect(getEngineShortLabel('duckduckgo')).toBe('D');
    expect(getEngineColor('google')).toBe('#4285F4');
  });
});
