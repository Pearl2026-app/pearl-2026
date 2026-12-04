// Device checks for the cinematic sections. Kept free of three.js so the page's first load stays light.

export function supportsWebGL2() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

/** A modest device (phone, low core count, data saver) gets lighter settings. */
export function qualityTier(): 'high' | 'low' {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (nav.connection?.saveData) return 'low';
  if (coarse || (nav.deviceMemory && nav.deviceMemory <= 4) || (navigator.hardwareConcurrency ?? 8) <= 4)
    return 'low';
  return 'high';
}
