/** Wallpaper keys: preset id | solid:#hex | grad:id | photo:id | custom */
export interface WallpaperDef {
  id: string;
  label: string;
}
export interface SolidDef extends WallpaperDef {
  color: string;
}
export interface GradientDef extends WallpaperDef {
  css: string;
}
export interface PhotoDef extends WallpaperDef {
  file: string; // Wikimedia Commons file name
  credit: string;
}

export const SOLIDS: SolidDef[] = [
  { id: 'ink', label: 'Ink', color: '#0b0b10' },
  { id: 'graphite', label: 'Graphite', color: '#26262b' },
  { id: 'snow', label: 'Snow', color: '#f5f5f7' },
  { id: 'sand', label: 'Sand', color: '#e8dcc8' },
  { id: 'violet', label: 'Violet', color: '#4c1d95' },
  { id: 'indigo', label: 'Indigo', color: '#1e3a8a' },
  { id: 'ocean', label: 'Ocean', color: '#0e7490' },
  { id: 'forest', label: 'Forest', color: '#14532d' },
  { id: 'sage', label: 'Sage', color: '#8a9a7b' },
  { id: 'rose', label: 'Rose', color: '#9f1239' },
  { id: 'sunset', label: 'Sunset', color: '#c2410c' },
  { id: 'gold', label: 'Gold', color: '#a16207' },
];

export const GRADIENTS: GradientDef[] = [
  { id: 'aurora', label: 'Aurora', css: 'linear-gradient(160deg,#0f172a 0%,#4c1d95 55%,#0e7490 100%)' },
  { id: 'sunrise', label: 'Sunrise', css: 'linear-gradient(180deg,#1e1b4b 0%,#be185d 55%,#fb923c 100%)' },
  { id: 'ocean', label: 'Deep Ocean', css: 'linear-gradient(170deg,#020617 0%,#0c4a6e 60%,#06b6d4 100%)' },
  { id: 'meadow', label: 'Meadow', css: 'linear-gradient(170deg,#052e16 0%,#15803d 60%,#bef264 100%)' },
  { id: 'peach', label: 'Peach', css: 'linear-gradient(160deg,#fecaca 0%,#fdba74 55%,#fde68a 100%)' },
  { id: 'lavender', label: 'Lavender', css: 'linear-gradient(160deg,#ede9fe 0%,#c4b5fd 55%,#a5b4fc 100%)' },
  { id: 'mist', label: 'Mist', css: 'linear-gradient(180deg,#f8fafc 0%,#cbd5e1 100%)' },
  { id: 'ember', label: 'Ember', css: 'linear-gradient(160deg,#18181b 0%,#7f1d1d 60%,#f97316 100%)' },
  { id: 'galaxy', label: 'Galaxy', css: 'radial-gradient(ellipse at 20% 10%,#6d28d9 0%,transparent 50%),radial-gradient(ellipse at 80% 90%,#0ea5e9 0%,transparent 50%),#050510' },
  { id: 'mint', label: 'Mint', css: 'linear-gradient(160deg,#ecfdf5 0%,#6ee7b7 60%,#22d3ee 100%)' },
];

/** All photos are free-licence images hosted on Wikimedia Commons (credits on each file page). */
export const PHOTOS: PhotoDef[] = [
  { id: 'machapuchare', label: 'Machapuchare (Fishtail)', file: 'Machapuchre-wow.jpg', credit: 'Nancy Collins, CC BY-SA 3.0' },
  { id: 'machapuchare-abc', label: 'Machapuchare Base Camp', file: 'Annapurna Base Camp (3).JPG', credit: 'Bijaya2043, Wikimedia Commons' },
  { id: 'aoraki', label: 'Aoraki Mount Cook', file: 'Aoraki Mount Cook.JPG', credit: 'Wikimedia Commons' },
  { id: 'mirror-lake', label: 'Mirror Lake, Mt Hood', file: 'Mount Hood reflected in Mirror Lake, Oregon.jpg', credit: 'Wikimedia Commons (Featured)' },
  { id: 'silver-lake', label: 'Silver Lake', file: 'Silver Lake Mammoth September 2016 001.jpg', credit: 'Wikimedia Commons (Featured)' },
  { id: 'russian-gulch', label: 'Forest Waterfall', file: 'Waterfall in Russian Gulch State Park.jpg', credit: 'Frank Schulenburg, CC BY-SA' },
  { id: 'lady-barron', label: 'Lady Barron Falls', file: 'Lady Barron Falls Mt Field National Park.jpg', credit: 'Noodle snacks, Wikimedia Commons' },
  { id: 'aspen', label: 'Aspen Peaks', file: 'Natural Beauty (Unsplash).jpg', credit: 'Nathan Anderson, CC0' },
  { id: 'bierstadt', label: 'Bierstadt Lake', file: 'Bierstadt Lake, Rocky Mountain National Park, USA.jpg', credit: 'Wikimedia Commons' },
  { id: 'hunza', label: 'Hunza Autumn', file: 'Autumn color in Hunza Valley.jpg', credit: 'Ghazi Ghulamraza, Wikimedia Commons' },
];

export function photoUrl(p: PhotoDef, width: number): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p.file.replace(/ /g, '_'))}?width=${width}`;
}

export const CUSTOM_WALLPAPER_STORAGE = 'priva.customWallpaper';

export interface WallpaperStyle {
  backgroundColor?: string;
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
  backgroundAttachment?: string;
  isPhoto?: boolean;
}

/** Returns an inline style for solid/gradient/photo/custom keys, or null for built-in preset keys. */
export function resolveWallpaperStyle(key: string, width = 1280): WallpaperStyle | null {
  if (key.startsWith('solid:')) {
    const c = key.slice(6);
    return /^#[0-9a-fA-F]{3,8}$/.test(c) ? { backgroundColor: c } : null;
  }
  if (key.startsWith('grad:')) {
    const g = GRADIENTS.find((x) => x.id === key.slice(5));
    return g ? { backgroundImage: g.css, backgroundAttachment: 'local' } : null;
  }
  const veil = 'linear-gradient(rgba(0,0,0,0.30),rgba(0,0,0,0.42))';
  const photoStyle = (url: string): WallpaperStyle => ({
    backgroundImage: `${veil},url("${url}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    isPhoto: true,
  });
  if (key.startsWith('photo:')) {
    const p = PHOTOS.find((x) => x.id === key.slice(6));
    return p ? photoStyle(photoUrl(p, width)) : null;
  }
  if (key === 'custom') {
    try {
      const data = localStorage.getItem(CUSTOM_WALLPAPER_STORAGE);
      return data ? photoStyle(data) : null;
    } catch {
      return null;
    }
  }
  return null;
}

/** Downscale a user photo to a compact JPEG data URL (max 1280px) so storage and paint stay light. */
export async function fileToWallpaperDataUrl(file: File, maxDim = 1280): Promise<string> {
  const bmp = await createImageBitmap(file);
  try {
    const s = Math.min(1, maxDim / Math.max(bmp.width, bmp.height, 1));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * s));
    c.height = Math.max(1, Math.round(bmp.height * s));
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.82);
    c.width = 0;
    c.height = 0;
    return url;
  } finally {
    bmp.close();
  }
}

/** Applies glass, corner style and wallpaper variables to <html>. Safe to call on every settings change. */
export function applyLookToRoot(
  root: HTMLElement,
  a: {
    glass?: 'off' | 'light' | 'strong';
    glassBlur?: number;
    glassTint?: number;
    corners?: 'round' | 'square';
    wallpaper: string;
  }
): void {
  let glass = a.glass ?? 'off';
  // Heavy blur janks weak phones: fall back from Strong to Light there.
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  if (glass === 'strong' && cores <= 4) glass = 'light';
  root.classList.toggle('glass', glass !== 'off');
  root.classList.toggle('glass-strong', glass === 'strong');
  root.classList.toggle('corners-square', a.corners === 'square');
  const blur = Math.min(40, Math.max(4, a.glassBlur ?? 20)) * (glass === 'light' ? 0.6 : 1);
  const tint = Math.min(95, Math.max(15, a.glassTint ?? 60));
  root.style.setProperty('--priva-glass-blur', `${Math.round(blur)}px`);
  root.style.setProperty('--priva-glass-tint', `${tint}%`);
  if (glass !== 'off') {
    const w = resolveWallpaperStyle(a.wallpaper) ?? { backgroundImage: GRADIENTS[0].css };
    root.style.setProperty('--priva-wall-color', w.backgroundColor ?? 'transparent');
    root.style.setProperty('--priva-wall-image', w.backgroundImage ?? 'none');
  }
}
