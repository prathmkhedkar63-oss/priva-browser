import type { PerformanceMetrics } from '../shared/types';

interface JsHeapInfo {
  usedJSHeapSize: number;
  totalJSHeapSize?: number;
}

export function getMobilePerformanceMetrics(
  activeTabs: number,
  memory?: JsHeapInfo,
  timestamp = Date.now()
): PerformanceMetrics {
  const usedHeapBytes = memory?.usedJSHeapSize;
  const totalHeapBytes = memory?.totalJSHeapSize;
  const memoryAvailable =
    typeof usedHeapBytes === 'number' && Number.isFinite(usedHeapBytes);
  const memoryMB = memoryAvailable
    ? Math.round((usedHeapBytes / (1024 * 1024)) * 10) / 10
    : 0;
  const totalPrivateMemoryMB =
    memoryAvailable && typeof totalHeapBytes === 'number' && Number.isFinite(totalHeapBytes)
      ? Math.round((totalHeapBytes / (1024 * 1024)) * 10) / 10
      : memoryMB;

  return {
    cpuPercent: 0,
    memoryMB,
    totalPrivateMemoryMB,
    activeTabs,
    processCount: 1,
    timestamp,
    cpuAvailable: false,
    memoryAvailable,
    memorySource: memoryAvailable ? 'js-heap' : undefined,
  };
}
