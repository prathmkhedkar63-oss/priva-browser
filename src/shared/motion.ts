/** Soft accent pulse on every button press. No DOM changes, so layout is never affected. */
document.addEventListener('pointerdown', (event) => {
  const button = (event.target as Element).closest?.<HTMLButtonElement>('button:not(:disabled)');
  if (!button || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  button.animate(
    [{ boxShadow: '0 0 0 0 color-mix(in srgb, var(--priva-accent) 50%, transparent)' }, { boxShadow: '0 0 0 8px transparent' }],
    { duration: 450, easing: 'ease-out' }
  );
});
