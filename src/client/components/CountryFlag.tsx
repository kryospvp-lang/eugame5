import React, { useEffect, useState } from 'react';
import { FlagOff } from 'lucide-react';
import type { CountryStatic, GameState, ScenarioId } from '../../shared/types.ts';
import { getCountryDisplay } from '../../shared/utils/gameHelpers.ts';
import {
  getAvailable1939FlagsSnapshot,
  initAvailable1939Flags,
  resolveFlagSource,
  subscribe1939FlagManifest,
} from '../utils/flagResolver.ts';

interface CountryFlagProps {
  countryId: string;
  state?: GameState | null;
  scenarioId?: ScenarioId;
  formableId?: string | null;
  overrideSpec?: {
    colors?: string[];
    layout?: CountryStatic['flagLayout'];
    symbol?: string;
    label?: string;
  };
  className?: string;
}

export const CountryFlag: React.FC<CountryFlagProps> = ({
  countryId,
  state,
  scenarioId,
  formableId,
  overrideSpec,
  className = 'w-8 h-5',
}) => {
  const [, setManifestVersion] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    void initAvailable1939Flags();
    return subscribe1939FlagManifest(() => setManifestVersion((v) => v + 1));
  }, []);

  const disp = getCountryDisplay(state, countryId, scenarioId);
  const resolved = resolveFlagSource({
    countryId,
    scenarioId,
    state,
    formableId,
    available1939: getAvailable1939FlagsSnapshot(),
  });

  useEffect(() => {
    setImgFailed(false);
  }, [resolved.url]);

  const label = overrideSpec?.label || resolved.label || disp.name;

  if (!resolved.url || imgFailed) {
    return (
      <div
        className={`${className} rounded-[3px] bg-[var(--bg-2)] border border-[var(--line-gold)]/70 shadow-[0_2px_6px_rgba(0,0,0,0.6)] shrink-0 flex items-center justify-center text-[var(--text-3)]`}
        title={`${label} (Bayrak yok)`}
        aria-label={`${label} (Bayrak yok)`}
      >
        <FlagOff className="w-3.5 h-3.5" />
      </div>
    );
  }

  return (
    <div
      className={`${className} rounded-[3px] overflow-hidden border border-[var(--line-gold)]/75 ring-1 ring-inset ring-white/10 shadow-[0_2px_6px_rgba(0,0,0,0.65)] bg-[var(--bg-0)] shrink-0 relative`}
      title={label}
    >
      <img
        src={resolved.url}
        alt={label}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover block select-none"
      />
    </div>
  );
};
