import React from 'react';

export const IconCoins: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <ellipse cx="12" cy="16.5" rx="7" ry="2.8" fill="#d4a843" fillOpacity="0.2" stroke="#d4a843" strokeWidth="1.4" />
    <path d="M5 12.5v4c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8v-4" stroke="#d4a843" strokeWidth="1.4" />
    <ellipse cx="12" cy="12.5" rx="7" ry="2.8" fill="#e8c468" fillOpacity="0.22" stroke="#e8c468" strokeWidth="1.4" />
    <path d="M5 8v4.5c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8V8" stroke="#e8c468" strokeWidth="1.4" />
    <ellipse cx="12" cy="8" rx="7" ry="2.8" fill="#f5dfa0" fillOpacity="0.28" stroke="#f5dfa0" strokeWidth="1.4" />
  </svg>
);

export const IconFactoryBadge: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M3 20V10.5l5.5 3.5V10.5L14 14V6h3.5v8l3.5-2v8H3z"
      fill="#e08b4f"
      fillOpacity="0.24"
      stroke="#e6a16c"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M15.7 3.5c.6-.8 1.8-.9 2.6-.3" stroke="#94a3b8" strokeWidth="1.3" strokeLinecap="round" />
    <rect x="6.5" y="16" width="2.2" height="1.8" fill="#e6a16c" />
    <rect x="11" y="16" width="2.2" height="1.8" fill="#e6a16c" />
  </svg>
);

export const IconManpowerBadge: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <circle cx="9.5" cy="7.5" r="3" fill="#7dd3fc" fillOpacity="0.2" stroke="#93c5fd" strokeWidth="1.4" />
    <path
      d="M4 19c0-2.9 2.4-5 5.5-5s5.5 2.1 5.5 5"
      fill="#7dd3fc"
      fillOpacity="0.18"
      stroke="#93c5fd"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <circle cx="16.2" cy="8.5" r="2.3" stroke="#cbd5e1" strokeWidth="1.3" />
    <path d="M16.5 14.3c2 .4 3.5 2 3.5 4.7" stroke="#cbd5e1" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

export const IconDiplomacyTemple: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <polygon
      points="12,3.5 3.5,8.5 20.5,8.5"
      fill="#cbd5e1"
      fillOpacity="0.2"
      stroke="#e2e8f0"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M6.5 8.5v9M10.2 8.5v9M13.8 8.5v9M17.5 8.5v9" stroke="#cbd5e1" strokeWidth="1.4" />
    <path d="M3.5 18.5h17M2.5 20.5h19" stroke="#94a3b8" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconUraniumAtom: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <ellipse cx="12" cy="12" rx="8.5" ry="3.4" transform="rotate(35 12 12)" stroke="#a3e635" strokeWidth="1.3" />
    <ellipse cx="12" cy="12" rx="8.5" ry="3.4" transform="rotate(-35 12 12)" stroke="#a3e635" strokeWidth="1.3" />
    <circle cx="12" cy="12" r="2.1" fill="#bef264" />
  </svg>
);

export const IconCrown: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M4 17L3 8l5 3.8L12 5l4 6.8L21 8l-1 9H4z"
      fill="#d4a843"
      fillOpacity="0.26"
      stroke="#e8c468"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M4.5 19.5h15" stroke="#d4a843" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const IconHandshake: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M3.5 12l4-4 4 2.8-3.2 4.4L3.5 12zM20.5 12l-4-4-4 2.8 3.2 4.4 4.8-3.2z"
      fill="#94a3b8"
      fillOpacity="0.18"
      stroke="#cbd5e1"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <path
      d="M7.5 13l3.6 3.5c1 .9 2.4.9 3.3-.1l2.6-2.8-3.6-2.7"
      stroke="#e8c468"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconResearchFlask: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M9.5 4h5v4.5l4.6 9.3c.5 1-.2 2.2-1.4 2.2H6.3c-1.2 0-1.9-1.2-1.4-2.2l4.6-9.3V4z"
      fill="#38bdf8"
      fillOpacity="0.16"
      stroke="#cbd5e1"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M7.2 14.5h9.6" stroke="#7dd3fc" strokeWidth="1.3" strokeLinecap="round" />
    <path d="M8.5 4h7" stroke="#e8c468" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const IconGear: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M10.4 3h3.2l.6 2.2c.6.2 1.2.4 1.7.8l2-1.1 2.2 2.2-1.1 2c.3.5.6 1.1.8 1.7l2.2.6v3.2l-2.2.6c-.2.6-.4 1.2-.8 1.7l1.1 2-2.2 2.2-2-1.1c-.5.3-1.1.6-1.7.8l-.6 2.2h-3.2l-.6-2.2c-.6-.2-1.2-.4-1.7-.8l-2 1.1-2.2-2.2 1.1-2c-.3-.5-.6-1.1-.8-1.7L2 13.6v-3.2l2.2-.6c.2-.6.4-1.2.8-1.7l-1.1-2L6.1 3.9l2 1.1c.5-.3 1.1-.6 1.7-.8L10.4 3z"
      fill="#d4a843"
      fillOpacity="0.2"
      stroke="#e8c468"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="3" stroke="#cbd5e1" strokeWidth="1.4" />
  </svg>
);

export const IconArmyHelmet: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M4.5 14.5c0-4.6 3.3-8 7.5-8s7.5 3.4 7.5 8l1.3 1.6H3.2l1.3-1.6z"
      fill="#7aa874"
      fillOpacity="0.24"
      stroke="#cbd5e1"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M8 16.1l2.4 3.4h3.2L16 16.1" stroke="#d4a843" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconNavyAnchor: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <circle cx="12" cy="5.5" r="2" stroke="#7dd3fc" strokeWidth="1.4" />
    <path d="M12 7.5v12.5M8.5 10.5h7M6 14.5c0 3.4 2.7 5.5 6 5.5s6-2.1 6-5.5" stroke="#7dd3fc" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const IconAirWing: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path
      d="M4 8.5c5.5 0 12 1.4 16 4-2.8 1-5.5 1.3-8.5 1.3 3.4 1 5.6 2 7 3-3.1.7-6 .7-8.7.6 2.4.9 4.2 1.8 5.2 2.7-4.2.2-7.8-.8-10.5-3.1C2.8 15.5 2.5 13 4 8.5z"
      fill="#cbd5e1"
      fillOpacity="0.2"
      stroke="#e2e8f0"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconBattlesTarget: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path d="M5.5 18.5L18.5 5.5M14.5 5.5h4v4" stroke="#fca5a5" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M18.5 18.5L5.5 5.5M9.5 5.5h-4v4" stroke="#e8c468" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconPoliticalPower: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none">
    <path d="M12 4v15M8 19h8" stroke="#e8c468" strokeWidth="1.45" strokeLinecap="round" />
    <path d="M5 8h14" stroke="#cbd5e1" strokeWidth="1.4" strokeLinecap="round" />
    <path
      d="M5 8l-2.2 5.2h4.4L5 8zM19 8l-2.2 5.2h4.4L19 8z"
      fill="#d4a843"
      fillOpacity="0.22"
      stroke="#e8c468"
      strokeWidth="1.25"
      strokeLinejoin="round"
    />
  </svg>
);
