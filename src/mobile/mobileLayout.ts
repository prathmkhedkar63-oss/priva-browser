export type OmniboxPosition = 'auto' | 'top' | 'bottom';

export function resolveOmniboxPosition(
  preference: OmniboxPosition,
  viewportWidth: number
): Exclude<OmniboxPosition, 'auto'> {
  if (preference !== 'auto') return preference;
  return viewportWidth >= 768 ? 'top' : 'bottom';
}
