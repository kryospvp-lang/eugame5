import React from 'react';
import type { AirUnitType, LandUnitType, NavalUnitType, ProductionItemType } from '../../shared/types.ts';

export const LandUnitSvg: React.FC<{ type: LandUnitType; className?: string }> = ({
  type,
  className = 'w-6 h-6',
}) => {
  switch (type) {
    case 'infantry':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M4.5 14C4.5 9.2 7.8 5.5 12 5.5C16.2 5.5 19.5 9.2 19.5 14H4.5Z" fill="#6b8048" fillOpacity="0.35" stroke="#cbd5e1" strokeWidth="1.35" />
          <path d="M3.5 14H20.5" stroke="#e2e8f0" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M8.5 14L9.5 18.5H14.5L15.5 14" stroke="#d4a843" strokeWidth="1.35" strokeLinejoin="round" />
        </svg>
      );
    case 'tank':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="3" y="13.5" width="18" height="4.5" rx="2.25" fill="#6b8048" fillOpacity="0.3" stroke="#cbd5e1" strokeWidth="1.3" />
          <path d="M7.5 13.5L9.2 8.5H14.8L16.5 13.5" fill="#6b8048" fillOpacity="0.45" stroke="#cbd5e1" strokeWidth="1.3" />
          <line x1="15" y1="10.5" x2="21.5" y2="10.5" stroke="#d4a843" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="7" cy="15.75" r="0.85" fill="#e2e8f0" />
          <circle cx="12" cy="15.75" r="0.85" fill="#e2e8f0" />
          <circle cx="17" cy="15.75" r="0.85" fill="#e2e8f0" />
        </svg>
      );
    case 'antitank':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="9" cy="16" r="2.8" fill="#475569" fillOpacity="0.4" stroke="#cbd5e1" strokeWidth="1.3" />
          <path d="M11.8 16L19 18" stroke="#cbd5e1" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M8 12.2L20.5 8.2" stroke="#d4a843" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M8.5 9.2V14.8" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'artillery':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="9" cy="16" r="3" fill="#64748b" fillOpacity="0.35" stroke="#cbd5e1" strokeWidth="1.3" />
          <path d="M11.5 16L18.5 19" stroke="#cbd5e1" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M8 13L20 5.5" stroke="#d4a843" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'motorized':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="3" y="8.5" width="12" height="7.5" rx="1" fill="#6b8048" fillOpacity="0.32" stroke="#cbd5e1" strokeWidth="1.3" />
          <path d="M15 10.5H19L21 13.2V16H15V10.5Z" fill="#6b8048" fillOpacity="0.45" stroke="#cbd5e1" strokeWidth="1.3" />
          <circle cx="7" cy="17.5" r="1.9" fill="#0f172a" stroke="#d4a843" strokeWidth="1.25" />
          <circle cx="18" cy="17.5" r="1.9" fill="#0f172a" stroke="#d4a843" strokeWidth="1.25" />
        </svg>
      );
    case 'antiair':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="6" y="15" width="12" height="4" rx="1" fill="#475569" fillOpacity="0.45" stroke="#cbd5e1" strokeWidth="1.3" />
          <path d="M10 15L15 5.5" stroke="#7dd3fc" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M13.5 15L19 7" stroke="#d4a843" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
  }
};

export const AirUnitSvg: React.FC<{ type: AirUnitType; className?: string }> = ({
  type,
  className = 'w-6 h-6',
}) => {
  const color =
    type === 'fighter' ? '#7dd3fc' : type === 'cas' ? '#6ee7b7' : type === 'bomber' ? '#d4a843' : '#c4b5fd';
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path
        d="M12 3.2L14.3 9.5L20.8 12L14.3 14L13.3 19.8L12 18.4L10.7 19.8L9.7 14L3.2 12L9.7 9.5L12 3.2Z"
        fill={color}
        fillOpacity="0.2"
        stroke={color}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const NavalUnitSvg: React.FC<{ type: NavalUnitType; className?: string }> = ({
  type,
  className = 'w-6 h-6',
}) => {
  if (type === 'submarine') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none">
        <rect x="3" y="13" width="18" height="4.8" rx="2.4" fill="#334155" fillOpacity="0.45" stroke="#7dd3fc" strokeWidth="1.3" />
        <path d="M10 13V9.2H14V13" stroke="#7dd3fc" strokeWidth="1.3" />
        <line x1="12" y1="9.2" x2="12" y2="6.2" stroke="#d4a843" strokeWidth="1.35" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M2.5 15H21.5L18.8 19H5.2L2.5 15Z" fill="#475569" fillOpacity="0.45" stroke="#cbd5e1" strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="7.5" y="10.2" width="8.5" height="4.8" fill="#64748b" fillOpacity="0.4" stroke="#cbd5e1" strokeWidth="1.2" />
      {type === 'battleship' || type === 'carrier' ? (
        <line x1="11.5" y1="6.2" x2="11.5" y2="10.2" stroke="#d4a843" strokeWidth="1.5" strokeLinecap="round" />
      ) : null}
    </svg>
  );
};

export const ProductionSvg: React.FC<{ item: ProductionItemType; className?: string }> = ({
  item,
  className = 'w-6 h-6',
}) => {
  switch (item) {
    case 'infantry_gear':
      return <LandUnitSvg type="infantry" className={className} />;
    case 'tank_parts':
      return <LandUnitSvg type="tank" className={className} />;
    case 'antitank_weapons':
      return <LandUnitSvg type="antitank" className={className} />;
    case 'artillery_guns':
      return <LandUnitSvg type="artillery" className={className} />;
    case 'consumer_goods':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="4" y="8" width="16" height="11" rx="1.5" fill="#7dd3fc" fillOpacity="0.18" stroke="#7dd3fc" strokeWidth="1.35" />
          <path d="M8 8V6C8 4.9 8.9 4 10 4H14C15.1 4 16 4.9 16 6V8" stroke="#cbd5e1" strokeWidth="1.35" />
          <line x1="9" y1="13" x2="15" y2="13" stroke="#d4a843" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'fighters':
      return <AirUnitSvg type="fighter" className={className} />;
    case 'bombers':
      return <AirUnitSvg type="bomber" className={className} />;
    case 'warships':
      return <NavalUnitSvg type="battleship" className={className} />;
    case 'submarines':
      return <NavalUnitSvg type="submarine" className={className} />;
  }
};
