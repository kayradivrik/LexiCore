export interface PresetAvatar {
  id: string;
  label: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
  stroke: string;
}

export const PRESET_AVATARS: PresetAvatar[] = [
  { id: 'preset:fox', label: 'Signal', bgFrom: '#27120A', bgTo: '#09090B', accent: '#FF4D00', stroke: '#FF8547' },
  { id: 'preset:owl', label: 'Prism', bgFrom: '#17153B', bgTo: '#09090B', accent: '#6366F1', stroke: '#A5B4FC' },
  { id: 'preset:wolf', label: 'Cobalt', bgFrom: '#0F1F3D', bgTo: '#09090B', accent: '#3B82F6', stroke: '#93C5FD' },
  { id: 'preset:cat', label: 'Pulse', bgFrom: '#311026', bgTo: '#09090B', accent: '#EC4899', stroke: '#F9A8D4' },
  { id: 'preset:panda', label: 'Matrix', bgFrom: '#0A291E', bgTo: '#09090B', accent: '#10B981', stroke: '#6EE7B7' },
  { id: 'preset:robot', label: 'Cipher', bgFrom: '#082A33', bgTo: '#09090B', accent: '#06B6D4', stroke: '#67E8F9' },
  { id: 'preset:falcon', label: 'Apex', bgFrom: '#2E1F08', bgTo: '#09090B', accent: '#F59E0B', stroke: '#FCD34D' },
  { id: 'preset:lion', label: 'Ember', bgFrom: '#2D140A', bgTo: '#09090B', accent: '#F97316', stroke: '#FDBA74' },
  { id: 'preset:dragon', label: 'Vortex', bgFrom: '#21133A', bgTo: '#09090B', accent: '#8B5CF6', stroke: '#C4B5FD' },
  { id: 'preset:koala', label: 'Wave', bgFrom: '#0A2926', bgTo: '#09090B', accent: '#14B8A6', stroke: '#5EEAD4' },
  { id: 'preset:bear', label: 'Monolith', bgFrom: '#262629', bgTo: '#09090B', accent: '#E4E4E7', stroke: '#A1A1AA' },
  { id: 'preset:astro', label: 'Crimson', bgFrom: '#330B16', bgTo: '#09090B', accent: '#F43F5E', stroke: '#FDA4AF' },
];

export const ENGLISH_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

export function getPresetAvatar(avatar?: string): PresetAvatar {
  return PRESET_AVATARS.find((p) => p.id === avatar) ?? PRESET_AVATARS[0];
}

export function isCustomPhotoAvatar(avatar?: string): boolean {
  return Boolean(avatar && /^data:image\/(jpeg|jpg|png|webp);base64,/.test(avatar));
}

/**
 * Compresses an uploaded image File/Blob completely client-side via Canvas.
 * Supports square center-crop for profile avatars and aspect-preserving resize for lesson note images.
 */
export async function compressImageFile(
  file: Blob,
  options: { maxDim: number; quality?: number; squareCrop?: boolean }
): Promise<string> {
  const { maxDim, quality = 0.8, squareCrop = false } = options;

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Görsel okunamadı.'));
      el.src = bitmapUrl;
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Tarayıcı görsel işlemeyi desteklemiyor.');

    if (squareCrop) {
      const side = Math.min(img.width, img.height);
      const sx = Math.floor((img.width - side) / 2);
      const sy = Math.floor((img.height - side) / 2);
      const target = Math.min(maxDim, side);
      canvas.width = target;
      canvas.height = target;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
    } else {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }

    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
