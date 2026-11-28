import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type AppThemeId = 'signal' | 'cyber' | 'emerald' | 'violet' | 'crimson' | 'amber';
export type PcWallpaperId = 'solid' | 'grid' | 'aurora' | 'stars' | 'hex' | 'circuit' | 'custom';

export interface AppThemePreset {
  id: AppThemeId;
  name: string;
  accent: string;
  accentHover: string;
  bg: string;
  surface: string;
  border: string;
  glow: string;
}

export const APP_THEMES: AppThemePreset[] = [
  {
    id: 'signal',
    name: 'Obsidian Signal',
    accent: '#FF4D00',
    accentHover: '#FF621F',
    bg: '#09090B',
    surface: '#18181B',
    border: '#27272A',
    glow: 'rgba(255, 77, 0, 0.16)',
  },
  {
    id: 'cyber',
    name: 'Cyber Terminal',
    accent: '#06B6D4',
    accentHover: '#22D3EE',
    bg: '#050A0F',
    surface: '#0F1822',
    border: '#1E2D3D',
    glow: 'rgba(6, 182, 212, 0.16)',
  },
  {
    id: 'emerald',
    name: 'Emerald Matrix',
    accent: '#10B981',
    accentHover: '#34D399',
    bg: '#060C09',
    surface: '#101B15',
    border: '#1D3226',
    glow: 'rgba(16, 185, 129, 0.16)',
  },
  {
    id: 'violet',
    name: 'Midnight Violet',
    accent: '#8B5CF6',
    accentHover: '#A78BFA',
    bg: '#090710',
    surface: '#151221',
    border: '#27223B',
    glow: 'rgba(139, 92, 246, 0.18)',
  },
  {
    id: 'crimson',
    name: 'Crimson Forge',
    accent: '#F43F5E',
    accentHover: '#FB7185',
    bg: '#0E070A',
    surface: '#1C1116',
    border: '#331E27',
    glow: 'rgba(244, 63, 94, 0.16)',
  },
  {
    id: 'amber',
    name: 'Solar Amber',
    accent: '#F59E0B',
    accentHover: '#FBBF24',
    bg: '#0C0905',
    surface: '#1B160E',
    border: '#32291A',
    glow: 'rgba(245, 158, 11, 0.16)',
  },
];

export const PC_WALLPAPERS: { id: Exclude<PcWallpaperId, 'custom'>; name: string; desc: string }[] = [
  { id: 'solid', name: 'Mat Obsidian', desc: 'Sade ve yüksek kontrastlı' },
  { id: 'grid', name: 'Cyber Blueprint', desc: 'PC geliştirici ızgarası' },
  { id: 'aurora', name: 'Aurora Night', desc: 'Yumuşak kuzey ışıkları' },
  { id: 'stars', name: 'Deep Space', desc: 'Minimal yıldız alanı' },
  { id: 'hex', name: 'Hex Matrix', desc: 'Geometrik IT dokusu' },
  { id: 'circuit', name: 'Circuit Board', desc: 'Anakart devre hatları' },
];

export interface SteamBannerPreset {
  id: string;
  label: string;
  background: string;
  pattern?: string;
}

export const STEAM_BANNERS: SteamBannerPreset[] = [
  {
    id: 'banner:obsidian-ember',
    label: 'Obsidian Ember',
    background: 'radial-gradient(circle at 20% 20%, rgba(255,77,0,0.45), transparent 55%), linear-gradient(135deg, #1b0f0a 0%, #09090b 65%, #27130a 100%)',
  },
  {
    id: 'banner:cyber-grid',
    label: 'Cyber Grid',
    background: 'radial-gradient(circle at 80% 15%, rgba(6,182,212,0.4), transparent 50%), linear-gradient(135deg, #06141f 0%, #090d16 60%, #0a2536 100%)',
  },
  {
    id: 'banner:aurora-terminal',
    label: 'Aurora Terminal',
    background: 'radial-gradient(circle at 30% 80%, rgba(16,185,129,0.42), transparent 50%), radial-gradient(circle at 85% 20%, rgba(59,130,246,0.35), transparent 55%), linear-gradient(135deg, #071914 0%, #09090b 100%)',
  },
  {
    id: 'banner:tokyo-midnight',
    label: 'Tokyo Midnight',
    background: 'radial-gradient(circle at 75% 30%, rgba(236,72,153,0.42), transparent 55%), radial-gradient(circle at 20% 70%, rgba(139,92,246,0.4), transparent 55%), linear-gradient(135deg, #160921 0%, #09090b 100%)',
  },
  {
    id: 'banner:deep-space',
    label: 'Deep Space',
    background: 'radial-gradient(circle at 50% 0%, rgba(99,102,241,0.42), transparent 60%), linear-gradient(180deg, #0c1026 0%, #07070c 100%)',
  },
  {
    id: 'banner:crimson-forge',
    label: 'Crimson Forge',
    background: 'radial-gradient(circle at 15% 40%, rgba(244,63,94,0.45), transparent 55%), linear-gradient(135deg, #210910 0%, #09090b 70%, #2d0d17 100%)',
  },
  {
    id: 'banner:solar-apex',
    label: 'Solar Apex',
    background: 'radial-gradient(circle at 85% 25%, rgba(245,158,11,0.45), transparent 52%), linear-gradient(135deg, #1f1606 0%, #09090b 65%, #2b1d07 100%)',
  },
  {
    id: 'banner:monolith-steel',
    label: 'Monolith Steel',
    background: 'radial-gradient(circle at 50% 20%, rgba(228,228,231,0.22), transparent 60%), linear-gradient(135deg, #18181b 0%, #09090b 60%, #27272a 100%)',
  },
];

export interface SteamFramePreset {
  id: string;
  label: string;
  ringClass: string;
  previewColor: string;
}

export const STEAM_AVATAR_FRAMES: SteamFramePreset[] = [
  { id: 'frame:none', label: 'Yok', ringClass: '', previewColor: '#3f3f46' },
  { id: 'frame:signal', label: 'Signal Flame', ringClass: 'steam-frame-signal', previewColor: '#FF4D00' },
  { id: 'frame:cyan', label: 'Cyber Neon', ringClass: 'steam-frame-cyan', previewColor: '#06B6D4' },
  { id: 'frame:gold', label: 'Royal Gold', ringClass: 'steam-frame-gold', previewColor: '#F59E0B' },
  { id: 'frame:violet', label: 'Ultraviolet', ringClass: 'steam-frame-violet', previewColor: '#8B5CF6' },
  { id: 'frame:emerald', label: 'Matrix Pulse', ringClass: 'steam-frame-emerald', previewColor: '#10B981' },
  { id: 'frame:crimson', label: 'Crimson Edge', ringClass: 'steam-frame-crimson', previewColor: '#F43F5E' },
  { id: 'frame:holo', label: 'Prism Holo', ringClass: 'steam-frame-holo', previewColor: '#EC4899' },
];

export const STEAM_PROFILE_THEMES: { id: string; label: string; accent: string; soft: string }[] = [
  { id: 'orange', label: 'Signal', accent: '#FF4D00', soft: 'rgba(255,77,0,0.14)' },
  { id: 'cyan', label: 'Cyber', accent: '#06B6D4', soft: 'rgba(6,182,212,0.14)' },
  { id: 'emerald', label: 'Matrix', accent: '#10B981', soft: 'rgba(16,185,129,0.14)' },
  { id: 'violet', label: 'Violet', accent: '#8B5CF6', soft: 'rgba(139,92,246,0.16)' },
  { id: 'rose', label: 'Crimson', accent: '#F43F5E', soft: 'rgba(244,63,94,0.14)' },
  { id: 'amber', label: 'Gold', accent: '#F59E0B', soft: 'rgba(245,158,11,0.14)' },
];

export function getSteamFrameClass(frameId?: string): string {
  return STEAM_AVATAR_FRAMES.find((f) => f.id === frameId)?.ringClass || '';
}

export function getSteamBannerStyle(bannerValue?: string): React.CSSProperties {
  if (bannerValue && /^data:image\/(jpeg|jpg|png|webp);base64,/.test(bannerValue)) {
    return {
      backgroundImage: `linear-gradient(180deg, rgba(9,9,11,0.18) 0%, rgba(9,9,11,0.88) 100%), url("${bannerValue}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  const preset = STEAM_BANNERS.find((b) => b.id === bannerValue) ?? STEAM_BANNERS[0];
  return { background: preset.background };
}

export function getSteamProfileTheme(themeId?: string) {
  return STEAM_PROFILE_THEMES.find((t) => t.id === themeId) ?? STEAM_PROFILE_THEMES[0];
}

interface StoredThemePrefs {
  themeId: AppThemeId;
  wallpaperId: PcWallpaperId;
  customWallpaper: string;
  wallpaperDim: number; // 55 - 92
}

const THEME_STORAGE_KEY = 'lexicore_pc_theme_v1';

const DEFAULT_PREFS: StoredThemePrefs = {
  themeId: 'signal',
  wallpaperId: 'grid',
  customWallpaper: '',
  wallpaperDim: 80,
};

function loadThemePrefs(): StoredThemePrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<StoredThemePrefs>;
    return {
      themeId: APP_THEMES.some((t) => t.id === parsed.themeId)
        ? (parsed.themeId as AppThemeId)
        : DEFAULT_PREFS.themeId,
      wallpaperId: parsed.wallpaperId || DEFAULT_PREFS.wallpaperId,
      customWallpaper: typeof parsed.customWallpaper === 'string' ? parsed.customWallpaper : '',
      wallpaperDim:
        typeof parsed.wallpaperDim === 'number'
          ? Math.max(50, Math.min(94, parsed.wallpaperDim))
          : DEFAULT_PREFS.wallpaperDim,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

interface ThemeContextValue {
  prefs: StoredThemePrefs;
  activeTheme: AppThemePreset;
  setThemeId: (id: AppThemeId) => void;
  setWallpaperId: (id: PcWallpaperId) => void;
  setCustomWallpaper: (dataUrl: string) => void;
  setWallpaperDim: (dim: number) => void;
  resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  prefs: DEFAULT_PREFS,
  activeTheme: APP_THEMES[0],
  setThemeId: () => {},
  setWallpaperId: () => {},
  setCustomWallpaper: () => {},
  setWallpaperDim: () => {},
  resetTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<StoredThemePrefs>(loadThemePrefs);

  const activeTheme = useMemo(
    () => APP_THEMES.find((t) => t.id === prefs.themeId) ?? APP_THEMES[0],
    [prefs.themeId]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore quota error
    }
  }, [prefs]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.style.setProperty('--lc-accent', activeTheme.accent);
    root.style.setProperty('--lc-accent-hover', activeTheme.accentHover);
    root.style.setProperty('--lc-bg', activeTheme.bg);
    root.style.setProperty('--lc-surface', activeTheme.surface);
    root.style.setProperty('--lc-border', activeTheme.border);
    root.style.setProperty('--lc-glow', activeTheme.glow);
    root.setAttribute('data-lc-theme', activeTheme.id);
    root.setAttribute('data-lc-wallpaper', prefs.wallpaperId);
  }, [activeTheme, prefs.wallpaperId]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      prefs,
      activeTheme,
      setThemeId: (themeId) => setPrefs((p) => ({ ...p, themeId })),
      setWallpaperId: (wallpaperId) => setPrefs((p) => ({ ...p, wallpaperId })),
      setCustomWallpaper: (customWallpaper) =>
        setPrefs((p) => ({ ...p, customWallpaper, wallpaperId: customWallpaper ? 'custom' : 'grid' })),
      setWallpaperDim: (wallpaperDim) =>
        setPrefs((p) => ({ ...p, wallpaperDim: Math.max(50, Math.min(94, wallpaperDim)) })),
      resetTheme: () => setPrefs(DEFAULT_PREFS),
    }),
    [prefs, activeTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
