/** Все иконки — inline SVG (внешние ассеты не используются). */
export interface IconProps {
  size?: number;
  className?: string;
}

function svgProps(size: number) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
  };
}

/** Серия Cosmo-Toon Studio 22×22: currentColor, мягкая заливка, геометрическая точность. */
function cosmoProps(size: number, className?: string) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 22 22',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    className,
    'aria-hidden': true,
    focusable: false,
    style: { overflow: 'visible' as const, shapeRendering: 'geometricPrecision' as const },
  };
}

export function IconSend({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <rect x="3" y="3" width="16" height="16" rx="6" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.2 7.5C6.8 6.4 7.8 5.7 9.1 5.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.55" />
      <path d="M11 14.5V7.5M8 10.2L11 7.2L14 10.2" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPhone({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
    </svg>
  );
}

export function IconPhoneOff({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M3.1 12.9C2.5 12.1 2.6 10.9 3.4 10.2C5.6 8.3 8.2 7.4 11 7.4C13.8 7.4 16.4 8.3 18.6 10.2C19.4 10.9 19.5 12.1 18.9 12.9L17.6 14.5C17 15.2 15.9 15.3 15.2 14.7L13.7 13.5C13.3 13.2 13.1 12.7 13.2 12.2L13.4 11.1C11.8 10.6 10.2 10.6 8.6 11.1L8.8 12.2C8.9 12.7 8.7 13.2 8.3 13.5L6.8 14.7C6.1 15.3 5 15.2 4.4 14.5L3.1 12.9Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.6 9.1C10.2 8.7 11.8 8.7 13.4 9.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

export function IconVideo({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M2.8 8.4C2.8 6.5 4.3 5 6.2 5H11.6C13.5 5 15 6.5 15 8.4V13.6C15 15.5 13.5 17 11.6 17H6.2C4.3 17 2.8 15.5 2.8 13.6V8.4Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.65" />
      <path d="M15 9.3L18.1 7.4C18.8 7 19.6 7.5 19.6 8.3V13.7C19.6 14.5 18.8 15 18.1 14.6L15 12.7" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="8.8" cy="11" r="2.4" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="9.6" cy="10.2" r="0.85" fill="currentColor" />
    </svg>
  );
}

export function IconVideoOff({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M9.2 5H11.6C13.5 5 15 6.5 15 8.4V10.8M14.3 15.7C13.6 16.5 12.7 17 11.6 17H6.2C4.3 17 2.8 15.5 2.8 13.6V8.4C2.8 7.3 3.3 6.3 4.1 5.7" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" opacity="0.65" />
      <path d="M15 9.3L18.1 7.4C18.8 7 19.6 7.5 19.6 8.3V13.7C19.6 14.5 18.8 15 18.1 14.6L16.5 13.6" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" opacity="0.65" />
      <path d="M3.5 3.5L18.5 18.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function IconMic({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <rect x="7.6" y="2.8" width="6.8" height="10.2" rx="3.4" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.65" />
      <path d="M9.8 5.8V8.4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" opacity="0.65" />
      <path d="M4.8 10.4C4.8 13.8 7.6 16.6 11 16.6C14.4 16.6 17.2 13.8 17.2 10.4" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <path d="M11 16.6V19.4M8.2 19.4H13.8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

export function IconMicOff({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M7.6 7.4V6.2C7.6 4.3 9.1 2.8 11 2.8C12.9 2.8 14.4 4.3 14.4 6.2V9.6C14.4 10.3 14.2 11 13.8 11.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" opacity="0.65" />
      <path d="M4.8 10.4C4.8 13.8 7.6 16.6 11 16.6C12.5 16.6 13.9 16.1 15 15.2" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" opacity="0.65" />
      <path d="M11 16.6V19.4M8.2 19.4H13.8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" opacity="0.65" />
      <path d="M3.5 3.5L18.5 18.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function IconVolume2({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M3.4 9.2C3.4 8.3 4.1 7.6 5 7.6H7.3L11.1 4.5C11.8 3.9 12.8 4.4 12.8 5.3V16.7C12.8 17.6 11.8 18.1 11.1 17.5L7.3 14.4H5C4.1 14.4 3.4 13.7 3.4 12.8V9.2Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
      <path d="M15.6 8.4C16.7 9.8 16.7 12.2 15.6 13.6" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <path d="M18.1 6C19.9 8.7 19.9 13.3 18.1 16" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

export function IconVolumeX({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M3.4 9.2C3.4 8.3 4.1 7.6 5 7.6H7.3L11.1 4.5C11.8 3.9 12.8 4.4 12.8 5.3V16.7C12.8 17.6 11.8 18.1 11.1 17.5L7.3 14.4H5C4.1 14.4 3.4 13.7 3.4 12.8V9.2Z" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" opacity="0.7" />
      <path d="M15.4 9L19.4 13M19.4 9L15.4 13" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export function IconMessage({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M11 3.2C6.1 3.2 2.6 6.4 2.6 10.5C2.6 12.6 3.5 14.4 5.1 15.7C5.4 16 5.5 16.4 5.3 16.8L4.4 18.7C4.2 19.2 4.7 19.7 5.2 19.5L7.9 18.4C8.3 18.2 8.7 18.2 9.1 18.3C9.7 18.4 10.3 18.5 11 18.5C15.9 18.5 19.4 15.1 19.4 10.8C19.4 6.5 15.9 3.2 11 3.2Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.2 7.2C7.1 6.1 8.5 5.5 10.2 5.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.55" />
      <circle cx="8" cy="11" r="1.15" fill="currentColor" />
      <circle cx="11" cy="11" r="1.15" fill="currentColor" />
      <circle cx="14" cy="11" r="1.15" fill="currentColor" />
    </svg>
  );
}

export function IconMonitor({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <rect x="2.8" y="3.8" width="16.4" height="11.4" rx="3" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.4 6.2H7.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.55" />
      <path d="M11 12.4V7.2M11 7.2L8.8 9.4M11 7.2L13.2 9.4" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 15.2V18.2M7.6 18.2H14.4" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconSwitchCamera({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M4.6 9.2C5.4 6.1 8.2 3.8 11.5 3.8C14.3 3.8 16.8 5.4 17.9 7.8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <path d="M15.4 8.2H18.3V5.3" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.4 12.8C16.6 15.9 13.8 18.2 10.5 18.2C7.7 18.2 5.2 16.6 4.1 14.2" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <path d="M6.6 13.8H3.7V16.7" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="11" cy="11" r="2.6" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.55" />
    </svg>
  );
}

export function IconSearch({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export function IconPlus({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconArrowLeft({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );
}

export function IconArrowDown({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M12 5v14" />
      <path d="m5 12 7 7 7-7" />
    </svg>
  );
}

export function IconChevronUp({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m6 14 6-6 6 6" />
    </svg>
  );
}

export function IconChevronDown({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m6 10 6 6 6-6" />
    </svg>
  );
}

export function IconCheck({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function IconCheckDouble({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="m1 13 4.5 4.5L14 9" />
      <path d="m8.5 15.5 1.5 1.5L23 4.5" />
    </svg>
  );
}

export function IconClock({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.2 1.9" />
    </svg>
  );
}

export function IconAlert({ size = 16, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5" />
      <path d="M12 16.5h.01" />
    </svg>
  );
}

export function IconUsers({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function IconHistory({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 8v4l3 2" />
    </svg>
  );
}

export function IconPaperclip({ size = 22, className }: IconProps) {
  return (
    <svg {...cosmoProps(size, className)}>
      <path d="M14.8 7.6L8.9 13.5C8.1 14.3 8.1 15.6 8.9 16.4C9.7 17.2 11 17.2 11.8 16.4L17.9 10.3C19.5 8.7 19.5 6.1 17.9 4.5C16.3 2.9 13.7 2.9 12.1 4.5L5.8 10.8C3.4 13.2 3.4 17 5.8 19.4C8.2 21.8 12 21.8 14.4 19.4L18.6 15.2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.5 5.6L15.1 4.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.6" />
    </svg>
  );
}

export function IconTrash({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M4 7h16" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      <path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" />
    </svg>
  );
}

export function IconPencil({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

export function IconMore({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconClose({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export function IconSettings({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function IconLogout({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

export function IconWifiOff({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M2 2l20 20" />
      <path d="M8.5 16.4a6 6 0 0 1 6.9.1" />
      <path d="M5 12.5a11 11 0 0 1 3.2-1.7" />
      <path d="M1.4 9a16 16 0 0 1 6.2-3.6" />
      <path d="M14.5 5.6a16 16 0 0 1 8.1 3.4" />
      <path d="M12 20h.01" />
    </svg>
  );
}

export function IconDownload({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M12 4v11" />
      <path d="m7 11 5 5 5-5" />
      <path d="M5 19h14" />
    </svg>
  );
}

export function IconSpinner({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className ? `spinner ${className}` : 'spinner'}>
      <path d="M21 12a9 9 0 1 1-6.2-8.6" />
    </svg>
  );
}

export function IconPhoneIncoming({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M16 2v6h6" />
      <path d="m22 2-6 6" />
      <path d="M21 16.9v2.7a2 2 0 0 1-2.2 2 19.5 19.5 0 0 1-8.4-3 19.2 19.2 0 0 1-5.9-5.9 19.5 19.5 0 0 1-3-8.5A2 2 0 0 1 3.5 2h2.7a2 2 0 0 1 2 1.7c.1 1 .3 1.9.6 2.8a2 2 0 0 1-.5 2.1L7.2 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.5 2.8.6a2 2 0 0 1 1.7 2.2Z" />
    </svg>
  );
}

export function IconPhoneOutgoing({ size = 20, className }: IconProps) {
  return (
    <svg {...svgProps(size)} className={className}>
      <path d="M22 8V2h-6" />
      <path d="m16 8 6-6" />
      <path d="M21 16.9v2.7a2 2 0 0 1-2.2 2 19.5 19.5 0 0 1-8.4-3 19.2 19.2 0 0 1-5.9-5.9 19.5 19.5 0 0 1-3-8.5A2 2 0 0 1 3.5 2h2.7a2 2 0 0 1 2 1.7c.1 1 .3 1.9.6 2.8a2 2 0 0 1-.5 2.1L7.2 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.5 2.8.6a2 2 0 0 1 1.7 2.2Z" />
    </svg>
  );
}
