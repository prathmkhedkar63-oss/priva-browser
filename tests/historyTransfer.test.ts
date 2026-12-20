import { describe, expect, it } from 'vitest';
import { exportHistoryJson, parseHistoryImport } from '../src/shared/historyTransfer';
import type { HistoryEntry } from '../src/shared/types';

describe('history backup transfer', () => {
  it('exports readable JSON and imports only safe unique web URLs', () => {
    const history: HistoryEntry[] = [
      {
        id: 'existing',
        url: 'https://example.com/',
        title: 'Example',
        visitedAt: 100,
        visitCount: 3,
      },
    ];
    const json = exportHistoryJson(history);
    expect(JSON.parse(json)).toEqual(history);
    expect(
      parseHistoryImport(
        JSON.stringify([
          history[0],
          { url: 'javascript:alert(1)', title: 'unsafe' },
          { url: 'priva://settings', title: 'internal' },
          { url: 'https://example.com/', title: 'duplicate' },
        ]),
        200
      )
    ).toEqual([
      {
        url: 'https://example.com/',
        title: 'Example',
        visitedAt: 100,
        visitCount: 3,
        favicon: undefined,
      },
    ]);
  });

  it('rejects invalid roots and oversized backups', () => {
    expect(() => parseHistoryImport('{"entries":[]}')).toThrow('JSON array');
    expect(() => parseHistoryImport(JSON.stringify(new Array(10_001).fill({})), 100)).toThrow(
      'entry limit'
    );
  });

  it('bounds imported metadata and replaces future timestamps', () => {
    const [entry] = parseHistoryImport(
      JSON.stringify([
        {
          url: 'https://example.com/path',
          title: 'x'.repeat(600),
          visitedAt: 101,
          visitCount: Number.MAX_SAFE_INTEGER,
        },
      ]),
      100
    );
    expect(entry.title).toHaveLength(512);
    expect(entry.visitedAt).toBe(100);
    expect(entry.visitCount).toBe(1_000_000);
  });
});
