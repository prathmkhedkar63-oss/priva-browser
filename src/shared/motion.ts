/** Soft accent pulse on every button press. No DOM changes, so layout is never affected. */
document.addEventListener('pointerdown', (event) => {
  const button = (event.target as Element).closest?.<HTMLButtonElement>('button:not(:disabled)');
  if (!button || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  button.animate(
    [{ boxShadow: '0 0 0 0 rgba(10,132,255,0.5)' }, { boxShadow: '0 0 0 8px rgba(10,132,255,0)' }],
    { duration: 450, easing: 'ease-out' }
  );
});
