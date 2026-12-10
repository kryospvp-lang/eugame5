import React, { useEffect, useRef, useState } from 'react';
import { getAnimationPreset } from '../config/animationConfig.ts';

interface AnimatedCounterProps {
  value: number;
  formatter?: (val: number) => string;
  className?: string;
  showDelta?: boolean;
  deltaMinThreshold?: number;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  formatter = (v) => String(Math.round(v)),
  className = '',
  showDelta = true,
  deltaMinThreshold = 1,
}) => {
  const [displayValue, setDisplayValue] = useState(value);
  const [deltaFlash, setDeltaFlash] = useState<{ delta: number; key: number } | null>(null);
  const prevValueRef = useRef(value);
  const animDisplayRef = useRef(value);
  const rafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const prev = prevValueRef.current;
    const diff = value - prev;
    if (Math.abs(diff) < 0.01) {
      prevValueRef.current = value;
      setDisplayValue(value);
      return;
    }

    prevValueRef.current = value;
    const preset = getAnimationPreset();
    const duration = preset.ui.counterRollMs;

    if (showDelta && Math.abs(diff) >= deltaMinThreshold && preset.mode !== 'off') {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      setDeltaFlash({ delta: diff, key: Date.now() + Math.random() });
      flashTimerRef.current = window.setTimeout(() => {
        setDeltaFlash(null);
      }, 950);
    }

    if (duration <= 0) {
      animDisplayRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startVal = animDisplayRef.current;
    const startTs = performance.now();
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const step = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / duration);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + (value - startVal) * eased;
      animDisplayRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        animDisplayRef.current = value;
        setDisplayValue(value);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [value, showDelta, deltaMinThreshold]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const flashColor =
    deltaFlash && deltaFlash.delta > 0
      ? 'text-[var(--ok)] drop-shadow-[0_0_6px_rgba(79,203,138,0.45)]'
      : deltaFlash && deltaFlash.delta < 0
      ? 'text-[var(--bad)] drop-shadow-[0_0_6px_rgba(229,100,91,0.45)]'
      : '';

  return (
    <span className="relative inline-flex items-center">
      <span className={`${className} transition-all duration-200 ${flashColor}`}>
        {formatter(displayValue)}
      </span>
      {deltaFlash && (
        <span
          key={deltaFlash.key}
          className={`pointer-events-none absolute -bottom-4 left-1/2 -translate-x-1/2 font-mono-num text-xs font-bold whitespace-nowrap animate-delta-pop ${
            deltaFlash.delta >= 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
          }`}
        >
          {deltaFlash.delta >= 0 ? '+' : ''}
          {formatter(deltaFlash.delta)}
        </span>
      )}
    </span>
  );
};
