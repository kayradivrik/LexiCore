import React from 'react';
import { getPresetAvatar, isCustomPhotoAvatar, type PresetAvatar } from '../../utils/avatars';
import { getSteamFrameClass } from '../../utils/theme';

interface UserAvatarProps {
  avatar?: string;
  frame?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 rounded-lg',
  sm: 'h-8 w-8 rounded-xl',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-14 w-14 rounded-2xl',
  xl: 'h-20 w-20 rounded-3xl',
};

/**
 * Bespoke minimalist geometric SVG emblems — sharp, identical on every OS, zero OS-emoji inconsistency.
 */
export const PresetAvatarGlyph: React.FC<{ preset: PresetAvatar }> = ({ preset }) => {
  const { id, accent, stroke } = preset;

  switch (id) {
    case 'preset:fox': // Signal Orbit
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <circle cx="20" cy="20" r="13" stroke={stroke} strokeWidth="1.6" strokeOpacity="0.45" />
          <path d="M12 25L20 11L28 25H12Z" stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="20" cy="21" r="2.6" fill={accent} />
        </svg>
      );
    case 'preset:owl': // Prism Core
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <polygon points="20,7 32,20 20,33 8,20" stroke={accent} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="20,13 26,20 20,27 14,20" fill={accent} fillOpacity="0.35" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    case 'preset:wolf': // Cobalt Hex
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <polygon points="20,7 31,13.5 31,26.5 20,33 9,26.5 9,13.5" stroke={accent} strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M20 7V20M31 26.5L20 20M9 26.5L20 20" stroke={stroke} strokeWidth="1.6" strokeOpacity="0.7" />
        </svg>
      );
    case 'preset:cat': // Pulse Ring
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <circle cx="20" cy="20" r="12" stroke={stroke} strokeWidth="1.6" strokeDasharray="4 3" />
          <circle cx="20" cy="20" r="6.5" stroke={accent} strokeWidth="2.4" />
          <circle cx="20" cy="20" r="2.2" fill={accent} />
        </svg>
      );
    case 'preset:panda': // Matrix Grid
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <rect x="9" y="9" width="9" height="9" rx="2.5" fill={accent} />
          <rect x="22" y="9" width="9" height="9" rx="2.5" stroke={stroke} strokeWidth="1.8" />
          <rect x="9" y="22" width="9" height="9" rx="2.5" stroke={stroke} strokeWidth="1.8" />
          <rect x="22" y="22" width="9" height="9" rx="2.5" fill={accent} fillOpacity="0.45" />
        </svg>
      );
    case 'preset:robot': // Cipher Node
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <rect x="10" y="10" width="20" height="20" rx="5" stroke={accent} strokeWidth="2.1" />
          <path d="M15 20H25M20 15V25" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="20" cy="20" r="2" fill={accent} />
        </svg>
      );
    case 'preset:falcon': // Apex Wing
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <path d="M9 26L20 10L31 26" stroke={accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 29L20 20L26 29" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'preset:lion': // Ember Crest
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <circle cx="20" cy="20" r="7" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="2.2" />
          <path d="M20 7V10M20 30V33M7 20H10M30 20H33M11 11L13.5 13.5M26.5 26.5L29 29M29 11L26.5 13.5M13.5 26.5L11 29" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'preset:dragon': // Vortex Arc
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <path d="M28 13A11 11 0 1 0 29 26" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M24 17A6 6 0 1 0 24 23" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <circle cx="28" cy="13" r="2.2" fill={accent} />
        </svg>
      );
    case 'preset:koala': // Pulse Wave
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <path d="M7 21H12L15.5 12L20 28L24.5 16L28 21H33" stroke={accent} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'preset:bear': // Monolith
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <rect x="11" y="9" width="6" height="22" rx="2" fill={accent} />
          <rect x="21" y="15" width="8" height="16" rx="2" fill={stroke} fillOpacity="0.55" />
          <circle cx="25" cy="11" r="2.5" fill="#FF4D00" />
        </svg>
      );
    case 'preset:astro': // Crimson Eclipse
    default:
      return (
        <svg viewBox="0 0 40 40" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <circle cx="18" cy="20" r="10" stroke={accent} strokeWidth="2.2" />
          <circle cx="23" cy="20" r="7" fill={accent} fillOpacity="0.3" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
  }
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatar,
  frame,
  name = 'User',
  size = 'md',
  className = '',
}) => {
  const sizeCls = SIZE_CLASSES[size];
  const frameCls = getSteamFrameClass(frame);

  if (isCustomPhotoAvatar(avatar)) {
    return (
      <img
        src={avatar}
        alt={name}
        className={`shrink-0 object-cover ring-1 ring-[#27272A] ${sizeCls} ${frameCls} ${className}`}
      />
    );
  }

  const preset = getPresetAvatar(avatar);
  return (
    <div
      aria-label={name}
      style={{
        background: `linear-gradient(145deg, ${preset.bgFrom}, ${preset.bgTo})`,
        boxShadow: `inset 0 0 0 1px ${preset.accent}44`,
      }}
      className={`no-select flex shrink-0 items-center justify-center ${sizeCls} ${frameCls} ${className}`}
    >
      <PresetAvatarGlyph preset={preset} />
    </div>
  );
};
