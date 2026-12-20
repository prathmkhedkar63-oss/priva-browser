import { describe, expect, it } from 'vitest';
import { getMobilePerformanceMetrics } from '../src/mobile/mobilePerformance';

describe('mobile performance metrics', () => {
  it('reports real JavaScript heap data when the browser exposes it', () => {
    const metrics = getMobilePerformanceMetrics(
      3,
      { usedJSHeapSize: 64 * 1024 * 1024, totalJSHeapSize: 96 * 1024 * 1024 },
      123
    );

    expect(metrics).toMatchObject({
      activeTabs: 3,
      cpuAvailable: false,
      memoryAvailable: true,
      memoryMB: 64,
      totalPrivateMemoryMB: 96,
      memorySource: 'js-heap',
      timestamp: 123,
    });
  });

  it('does not present a guessed tab-count estimate as measured memory', () => {
    const metrics = getMobilePerformanceMetrics(8, undefined, 456);

    expect(metrics).toMatchObject({
      activeTabs: 8,
      cpuAvailable: false,
      memoryAvailable: false,
      memoryMB: 0,
      timestamp: 456,
    });
  });
});
