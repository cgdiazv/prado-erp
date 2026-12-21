'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { Layers } from 'lucide-react';
import { ChristmasMusicBox } from '@/lib/christmasMusic';

interface HolidayCardExperienceProps {
  recipientName?: string;
  lng?: string;
  scriptFontClass: string;
  serifFontClass: string;
}

type CardStage = 'envelope' | 'opening' | 'playing';

const SLIDE_DURATIONS_MS = [4400, 5400, 5000, 5000]; // Slides 0..3; Slide 4 stays on Finale

// Deterministic sparkle positions (safe for SSR hydration)
const SPARKLES = [
  { x: 14, y: 18, size: 16, delay: 0.2, dur: 2.8 },
  { x: 26, y: 12, size: 10, delay: 1.1, dur: 3.4 },
  { x: 37, y: 24, size: 18, delay: 0.6, dur: 2.6 },
  { x: 52, y: 14, size: 12, delay: 1.8, dur: 3.2 },
  { x: 64, y: 21, size: 16, delay: 0.4, dur: 2.9 },
  { x: 76, y: 13, size: 14, delay: 1.5, dur: 3.1 },
  { x: 85, y: 26, size: 11, delay: 0.9, dur: 2.7 },
  { x: 19, y: 46, size: 14, delay: 1.4, dur: 3.0 },
  { x: 82, y: 48, size: 18, delay: 0.3, dur: 2.5 },
  { x: 24, y: 74, size: 15, delay: 0.8, dur: 3.3 },
  { x: 38, y: 83, size: 10, delay: 1.9, dur: 2.8 },
  { x: 51, y: 86, size: 16, delay: 0.5, dur: 3.0 },
  { x: 67, y: 78, size: 13, delay: 1.3, dur: 2.9 },
  { x: 79, y: 70, size: 11, delay: 0.1, dur: 3.5 },
  { x: 31, y: 36, size: 9, delay: 2.1, dur: 3.2 },
  { x: 69, y: 38, size: 9, delay: 1.6, dur: 2.6 },
  { x: 44, y: 66, size: 8, delay: 0.7, dur: 3.4 },
  { x: 58, y: 64, size: 10, delay: 2.0, dur: 2.7 },
];

const SNOWFLAKES = [
  { x: 6, size: 5, delay: 0, dur: 9 },
  { x: 14, size: 7, delay: 2.2, dur: 11 },
  { x: 22, size: 4, delay: 4.1, dur: 8.5 },
  { x: 31, size: 6, delay: 1.4, dur: 10.5 },
  { x: 40, size: 4, delay: 3.6, dur: 9.2 },
  { x: 49, size: 7, delay: 0.8, dur: 12 },
  { x: 58, size: 5, delay: 5.0, dur: 9.5 },
  { x: 67, size: 6, delay: 2.8, dur: 10.8 },
  { x: 76, size: 4, delay: 1.1, dur: 8.8 },
  { x: 84, size: 7, delay: 3.9, dur: 11.4 },
  { x: 92, size: 5, delay: 0.4, dur: 9.6 },
  { x: 18, size: 3, delay: 6.2, dur: 10 },
  { x: 62, size: 4, delay: 4.7, dur: 11.2 },
  { x: 88, size: 4, delay: 2.1, dur: 9.1 },
];

function FourPointStar({ size, className = '' }: { size: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 0C12.8 7.5 16.5 11.2 24 12C16.5 12.8 12.8 16.5 12 24C11.2 16.5 7.5 12.8 0 12C7.5 11.2 11.2 7.5 12 0Z" />
    </svg>
  );
}

function BotanicalCorners() {
  return (
    <>
      {/* Top-Left Botanical Cluster */}
      <svg
        viewBox="0 0 280 280"
        className="pointer-events-none select-none absolute top-0 left-0 w-40 sm:w-56 md:w-64 opacity-90"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M15 -10 C40 45, 70 95, 118 152"
          stroke="#d4af37"
          strokeWidth="1.2"
          strokeOpacity="0.65"
        />
        <path
          d="M42 38 C22 44, 14 60, 26 70 C40 72, 50 56, 42 38Z"
          fill="#6b7f3e"
          fillOpacity="0.72"
          stroke="#c8d68f"
          strokeWidth="0.8"
        />
        <path
          d="M66 74 C88 64, 102 74, 96 90 C82 96, 68 88, 66 74Z"
          fill="#556b2f"
          fillOpacity="0.78"
          stroke="#d4af37"
          strokeWidth="0.8"
        />
        <path
          d="M78 96 C54 102, 46 118, 58 128 C74 130, 84 114, 78 96Z"
          stroke="#d4af37"
          strokeWidth="1"
          strokeOpacity="0.65"
        />
        <path
          d="M98 124 C120 116, 134 128, 126 142 C112 146, 100 138, 98 124Z"
          fill="#7c8f47"
          fillOpacity="0.68"
          stroke="#e5d08f"
          strokeWidth="0.8"
        />
        <path
          d="M90 -8 C110 34, 142 68, 194 92"
          stroke="#d4af37"
          strokeWidth="1"
          strokeOpacity="0.5"
        />
        <path
          d="M126 38 C142 22, 162 24, 160 40 C148 50, 132 48, 126 38Z"
          stroke="#e2c878"
          strokeWidth="0.9"
          strokeOpacity="0.55"
        />
        <path
          d="M154 64 C144 82, 152 96, 166 90 C174 78, 166 66, 154 64Z"
          fill="#4a5d29"
          fillOpacity="0.65"
        />
        <circle cx="52" cy="112" r="4.5" fill="#dc2626" />
        <circle cx="63" cy="105" r="3.5" fill="#ef4444" />
        <circle cx="142" cy="54" r="3.5" fill="#dc2626" />
        <circle cx="34" cy="152" r="3.8" fill="#ef4444" />
      </svg>

      {/* Top-Right Botanical Cluster */}
      <svg
        viewBox="0 0 280 280"
        className="pointer-events-none select-none absolute top-0 right-0 w-40 sm:w-56 md:w-64 opacity-90"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M265 -10 C235 45, 205 95, 164 148"
          stroke="#d4af37"
          strokeWidth="1.2"
          strokeOpacity="0.65"
        />
        <path
          d="M236 38 C258 44, 266 62, 252 72 C238 74, 228 56, 236 38Z"
          fill="#6b7f3e"
          fillOpacity="0.72"
          stroke="#c8d68f"
          strokeWidth="0.8"
        />
        <path
          d="M214 76 C190 66, 176 76, 184 92 C198 98, 212 90, 214 76Z"
          fill="#556b2f"
          fillOpacity="0.78"
          stroke="#d4af37"
          strokeWidth="0.8"
        />
        <path
          d="M202 102 C226 108, 234 124, 220 134 C206 134, 196 118, 202 102Z"
          stroke="#d4af37"
          strokeWidth="1"
          strokeOpacity="0.65"
        />
        <path
          d="M174 -8 C154 34, 128 64, 86 84"
          stroke="#d4af37"
          strokeWidth="1"
          strokeOpacity="0.48"
        />
        <path
          d="M142 36 C126 22, 108 26, 112 42 C124 52, 138 48, 142 36Z"
          stroke="#e2c878"
          strokeWidth="0.9"
          strokeOpacity="0.55"
        />
        <circle cx="222" cy="48" r="10" fill="#dc2626" fillOpacity="0.85" />
        <circle cx="222" cy="48" r="3.5" fill="#fde047" />
        <circle cx="240" cy="116" r="4" fill="#ef4444" />
        <circle cx="192" cy="54" r="3.5" fill="#dc2626" />
      </svg>

      {/* Bottom-Left Crimson Winter Poppy & Leaves */}
      <svg
        viewBox="0 0 280 240"
        className="pointer-events-none select-none absolute bottom-0 left-0 w-40 sm:w-56 md:w-64 opacity-95"
        fill="none"
        aria-hidden="true"
      >
        <path d="M52 245 C54 205, 58 175, 62 152" stroke="#556b2f" strokeWidth="2.5" />
        <path
          d="M108 245 C110 210, 116 188, 128 168"
          stroke="#d4af37"
          strokeWidth="1.1"
          strokeOpacity="0.55"
        />
        <path
          d="M128 168 C108 148, 112 126, 134 132 C142 118, 164 128, 156 148 C170 158, 156 178, 138 170 Z"
          stroke="#e2c878"
          strokeWidth="1"
          strokeOpacity="0.55"
        />
        <ellipse cx="44" cy="144" rx="22" ry="18" fill="#dc2626" transform="rotate(-18 44 144)" />
        <ellipse cx="76" cy="142" rx="24" ry="18" fill="#ef4444" transform="rotate(15 76 142)" />
        <ellipse cx="62" cy="162" rx="24" ry="17" fill="#b91c1c" />
        <circle cx="62" cy="148" r="7" fill="#1c1917" />
        <circle cx="60" cy="146" r="2" fill="#facc15" />
        <circle cx="65" cy="149" r="1.8" fill="#facc15" />
        <path
          d="M54 196 C26 184, 12 194, 18 212 C34 218, 50 210, 54 196Z"
          fill="#6b7f3e"
          fillOpacity="0.78"
        />
        <path
          d="M66 206 C92 198, 106 210, 96 226 C80 228, 68 220, 66 206Z"
          fill="#556b2f"
          fillOpacity="0.78"
        />
      </svg>

      {/* Bottom-Right Botanical Foliage */}
      <svg
        viewBox="0 0 280 240"
        className="pointer-events-none select-none absolute bottom-0 right-0 w-40 sm:w-56 md:w-64 opacity-95"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M222 248 C216 196, 224 144, 244 82"
          stroke="#8ea356"
          strokeWidth="2"
        />
        <path
          d="M174 248 C178 202, 186 168, 204 128"
          stroke="#d4af37"
          strokeWidth="1.2"
          strokeOpacity="0.6"
        />
        <path
          d="M222 184 C194 176, 184 156, 200 144 C218 146, 228 166, 222 184Z"
          fill="#7c8f47"
          fillOpacity="0.82"
          stroke="#d4e29e"
          strokeWidth="0.8"
        />
        <path
          d="M230 142 C254 134, 266 116, 250 104 C232 108, 224 126, 230 142Z"
          fill="#556b2f"
          fillOpacity="0.82"
          stroke="#d4af37"
          strokeWidth="0.8"
        />
        <path
          d="M236 104 C216 90, 214 70, 232 62 C246 70, 248 90, 236 104Z"
          fill="#8ea356"
          fillOpacity="0.78"
        />
        <path
          d="M192 174 C166 170, 154 184, 166 198 C182 200, 194 188, 192 174Z"
          fill="#6b7f3e"
          fillOpacity="0.75"
        />
        <circle cx="196" cy="118" r="4.2" fill="#ef4444" />
        <circle cx="207" cy="110" r="3.5" fill="#dc2626" />
        <circle cx="256" cy="168" r="4" fill="#ef4444" />
      </svg>
    </>
  );
}

function CrimsonPineFrame() {
  return (
    <>
      {/* Top-Right Pine & Ornaments */}
      <svg
        viewBox="0 0 360 280"
        className="pointer-events-none select-none absolute top-0 right-0 w-52 sm:w-72 md:w-96"
        fill="none"
        aria-hidden="true"
      >
        <line x1="115" y1="0" x2="115" y2="92" stroke="#fcd34d" strokeWidth="1.2" strokeOpacity="0.8" />
        <line x1="185" y1="0" x2="185" y2="128" stroke="#fcd34d" strokeWidth="1.2" strokeOpacity="0.8" />
        <line x1="295" y1="0" x2="295" y2="148" stroke="#fcd34d" strokeWidth="1.2" strokeOpacity="0.8" />
        <g transform="translate(95 74)">
          <polygon
            points="20,0 25,13 39,13 28,21 32,35 20,26 8,35 12,21 1,13 15,13"
            fill="#facc15"
            stroke="#fef08a"
            strokeWidth="1"
          />
        </g>
        <g transform="translate(164 118)">
          <rect x="17" y="0" width="8" height="7" rx="1.5" fill="#fde68a" />
          <ellipse cx="21" cy="34" rx="19" ry="26" fill="url(#goldOrbPrado)" />
          <path d="M12 14 C16 26, 16 44, 12 56" stroke="#fef9c3" strokeWidth="1.5" strokeOpacity="0.5" />
        </g>
        <g transform="translate(274 142)">
          <rect x="17" y="0" width="8" height="7" rx="1.5" fill="#fde68a" />
          <circle cx="21" cy="27" r="21" fill="url(#redOrbPrado)" />
          <path d="M6 21 C16 15, 26 15, 36 21" stroke="#fef08a" strokeWidth="2" strokeOpacity="0.7" />
          <path d="M4 31 C16 25, 26 25, 38 31" stroke="#fef08a" strokeWidth="2" strokeOpacity="0.7" />
        </g>
        <g opacity="0.96">
          <path d="M365 -5 C295 25, 240 50, 170 42" stroke="#14532d" strokeWidth="7" strokeLinecap="round" />
          <path d="M365 20 C310 55, 275 95, 235 130" stroke="#166534" strokeWidth="6" strokeLinecap="round" />
          <path d="M365 55 C320 95, 305 140, 290 190" stroke="#14532d" strokeWidth="6" strokeLinecap="round" />
          {[
            [210, 44, -22], [235, 42, -18], [260, 38, -28], [285, 32, -20], [312, 22, -25],
            [250, 96, 25], [272, 78, 20], [295, 62, 18], [320, 44, 24],
            [302, 148, 42], [316, 122, 36], [332, 95, 32], [346, 68, 28],
          ].map(([cx, cy, rot], idx) => (
            <g key={idx} transform={`translate(${cx} ${cy}) rotate(${rot})`}>
              <line x1="-26" y1="0" x2="26" y2="0" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="-20" y1="-10" x2="20" y2="10" stroke="#166534" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="-20" y1="10" x2="20" y2="-10" stroke="#22c55e" strokeWidth="1.4" strokeOpacity="0.55" strokeLinecap="round" />
            </g>
          ))}
        </g>
        <defs>
          <radialGradient id="goldOrbPrado" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#854d0e" />
          </radialGradient>
          <radialGradient id="redOrbPrado" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fca5a5" />
            <stop offset="45%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </radialGradient>
        </defs>
      </svg>

      {/* Top-Left Ornaments */}
      <svg
        viewBox="0 0 220 220"
        className="pointer-events-none select-none absolute top-0 left-0 w-36 sm:w-52 md:w-64"
        fill="none"
        aria-hidden="true"
      >
        <line x1="56" y1="0" x2="56" y2="96" stroke="#fcd34d" strokeWidth="1.2" strokeOpacity="0.8" />
        <line x1="126" y1="0" x2="126" y2="62" stroke="#fcd34d" strokeWidth="1.2" strokeOpacity="0.8" />
        <g transform="translate(36 82)">
          <polygon
            points="20,0 25,13 39,13 28,21 32,35 20,26 8,35 12,21 1,13 15,13"
            fill="#facc15"
            stroke="#fef08a"
            strokeWidth="1"
          />
        </g>
        <g transform="translate(105 56)">
          <rect x="17" y="0" width="8" height="7" rx="1.5" fill="#fde68a" />
          <ellipse cx="21" cy="34" rx="19" ry="26" fill="url(#goldOrbLeftPrado)" />
        </g>
        <defs>
          <radialGradient id="goldOrbLeftPrado" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#854d0e" />
          </radialGradient>
        </defs>
      </svg>

      {/* Bottom-Left Pine Bough & Crimson Bauble */}
      <svg
        viewBox="0 0 320 260"
        className="pointer-events-none select-none absolute bottom-0 left-0 w-44 sm:w-64 md:w-80"
        fill="none"
        aria-hidden="true"
      >
        <path d="M-10 265 C55 215, 115 170, 175 115" stroke="#14532d" strokeWidth="7" strokeLinecap="round" />
        <path d="M-10 230 C45 190, 82 140, 96 76" stroke="#166534" strokeWidth="6" strokeLinecap="round" />
        <path d="M25 265 C95 235, 165 218, 225 215" stroke="#14532d" strokeWidth="6" strokeLinecap="round" />
        {[
          [54, 212, -32], [86, 186, -34], [118, 160, -35], [148, 134, -36],
          [56, 152, -72], [72, 122, -76], [86, 94, -78],
          [98, 236, -10], [136, 226, -8], [176, 220, -6],
        ].map(([cx, cy, rot], idx) => (
          <g key={idx} transform={`translate(${cx} ${cy}) rotate(${rot})`}>
            <line x1="-26" y1="0" x2="26" y2="0" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="-20" y1="-10" x2="20" y2="10" stroke="#166534" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="-20" y1="10" x2="20" y2="-10" stroke="#22c55e" strokeWidth="1.4" strokeOpacity="0.55" strokeLinecap="round" />
          </g>
        ))}
        <circle cx="136" cy="212" r="22" fill="url(#redOrbBottomPrado)" />
        <path d="M120 206 C130 200, 142 200, 152 206" stroke="#fef08a" strokeWidth="2" strokeOpacity="0.7" />
        <path d="M118 217 C130 211, 142 211, 154 217" stroke="#fef08a" strokeWidth="2" strokeOpacity="0.7" />
        <defs>
          <radialGradient id="redOrbBottomPrado" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fca5a5" />
            <stop offset="45%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </radialGradient>
        </defs>
      </svg>
    </>
  );
}

export default function HolidayCardExperience({
  recipientName,
  lng = 'en',
  scriptFontClass,
  serifFontClass,
}: HolidayCardExperienceProps) {
  const [stage, setStage] = useState<CardStage>('envelope');
  const [slideIndex, setSlideIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const musicRef = useRef<ChristmasMusicBox | null>(null);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const clearAllTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  const scheduleSlidesFrom = useCallback(
    (startSlide: number) => {
      clearAllTimers();
      setSlideIndex(startSlide);

      let elapsed = 0;
      for (let i = startSlide; i < SLIDE_DURATIONS_MS.length; i++) {
        elapsed += SLIDE_DURATIONS_MS[i];
        const nextSlide = i + 1;
        const timer = setTimeout(() => {
          setSlideIndex(nextSlide);
        }, elapsed);
        timersRef.current.push(timer);
      }
    },
    [clearAllTimers]
  );

  const handleOpenEnvelope = useCallback(() => {
    if (stage !== 'envelope') return;

    if (!musicRef.current) {
      musicRef.current = new ChristmasMusicBox();
    }
    musicRef.current.setMuted(isMuted);
    void musicRef.current.start();

    setStage('opening');
    clearAllTimers();

    const expandTimer = setTimeout(() => {
      setStage('playing');
      scheduleSlidesFrom(0);
    }, 2400);
    timersRef.current.push(expandTimer);
  }, [stage, isMuted, clearAllTimers, scheduleSlidesFrom]);

  const handleReplay = useCallback(() => {
    clearAllTimers();
    if (!musicRef.current) {
      musicRef.current = new ChristmasMusicBox();
    }
    musicRef.current.setMuted(isMuted);
    musicRef.current.restart();

    setStage('opening');
    setSlideIndex(0);

    const expandTimer = setTimeout(() => {
      setStage('playing');
      scheduleSlidesFrom(0);
    }, 2400);
    timersRef.current.push(expandTimer);
  }, [clearAllTimers, isMuted, scheduleSlidesFrom]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      musicRef.current?.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
      musicRef.current?.stop();
    };
  }, [clearAllTimers]);

  const firstName = recipientName?.trim().split(/\s+/)[0] || '';
  const safeLng = lng === 'es' ? 'es' : 'en';

  return (
    <div className="relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-center bg-[#06090f] text-white selection:bg-[#B80F1E] selection:text-white">
      <style>{`
        @keyframes snowFall {
          0% { transform: translateY(-10vh) translateX(0px); opacity: 0; }
          12% { opacity: 0.85; }
          88% { opacity: 0.8; }
          100% { transform: translateY(110vh) translateX(28px); opacity: 0; }
        }
        @keyframes twinkleStar {
          0%, 100% { opacity: 0.25; transform: scale(0.72) rotate(0deg); }
          50% { opacity: 1; transform: scale(1.15) rotate(12deg); }
        }
        @keyframes cardRevealIn {
          0% { opacity: 0; transform: translateY(16px) scale(0.96); filter: blur(4px); }
          100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
        }
        @keyframes glowPulseChristmasGreen {
          0%, 100% { text-shadow: 0 0 18px rgba(22, 163, 74, 0.72), 0 0 42px rgba(21, 128, 61, 0.48); }
          50% { text-shadow: 0 0 30px rgba(34, 197, 94, 0.92), 0 0 64px rgba(22, 163, 74, 0.62); }
        }
        @keyframes glowPulseMint {
          0%, 100% { text-shadow: 0 0 18px rgba(74, 222, 128, 0.55), 0 0 42px rgba(52, 211, 153, 0.35); }
          50% { text-shadow: 0 0 28px rgba(110, 231, 183, 0.85), 0 0 64px rgba(52, 211, 153, 0.5); }
        }
        @keyframes glowPulseGold {
          0%, 100% { text-shadow: 0 0 18px rgba(251, 191, 36, 0.6), 0 0 44px rgba(245, 158, 11, 0.38); }
          50% { text-shadow: 0 0 30px rgba(253, 224, 71, 0.9), 0 0 64px rgba(245, 158, 11, 0.55); }
        }
        @keyframes glowPulseRed {
          0%, 100% { text-shadow: 0 0 20px rgba(244, 63, 94, 0.68), 0 0 48px rgba(225, 29, 72, 0.42); }
          50% { text-shadow: 0 0 32px rgba(251, 113, 133, 0.95), 0 0 70px rgba(225, 29, 72, 0.6); }
        }
        @keyframes floatGentle {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
      `}</style>

      {/* Top Controls (visible once card opens) */}
      {stage !== 'envelope' && (
        <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-black/50 hover:bg-black/75 text-white border border-white/20 backdrop-blur-md transition-colors cursor-pointer"
          >
            <span>{isMuted ? 'Sound Off' : 'Music On'}</span>
          </button>
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-black/50 hover:bg-black/75 text-white border border-white/20 backdrop-blur-md transition-colors cursor-pointer"
          >
            <span>&#8635; Replay</span>
          </button>
        </div>
      )}

      {/* STAGE 1 & OPENING: CRIMSON CHRISTMAS BACKDROP + INTERACTIVE ENVELOPE */}
      {stage !== 'playing' && (
        <div
          className="relative w-full min-h-screen flex flex-col items-center justify-center px-4 py-12 overflow-hidden transition-opacity duration-700"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, #d61c2c 0%, #9b0c1b 52%, #55050d 100%)',
          }}
        >
          {/* Drifting Snowflakes */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {SNOWFLAKES.map((flake, i) => (
              <span
                key={i}
                style={{
                  left: `${flake.x}%`,
                  width: `${flake.size}px`,
                  height: `${flake.size}px`,
                  animation: `snowFall ${flake.dur}s linear ${flake.delay}s infinite`,
                }}
                className="absolute -top-4 rounded-full bg-white/80 blur-[0.5px]"
              />
            ))}
          </div>

          <CrimsonPineFrame />

          {/* Personalized Eyebrow */}
          <div className="relative z-20 text-center mb-7 sm:mb-9">
            <p className="text-xs font-mono uppercase tracking-[0.26em] text-amber-200/90">
              {firstName
                ? `A Special Holiday Card for ${firstName}`
                : 'A Special Holiday Greeting From Prado'}
            </p>
          </div>

          {/* 3D Interactive White Envelope */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Open your Prado Holiday Card"
            onClick={handleOpenEnvelope}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleOpenEnvelope();
              }
            }}
            style={{
              animation: stage === 'envelope' ? 'floatGentle 3.8s ease-in-out infinite' : undefined,
              perspective: '1200px',
            }}
            className="relative z-20 w-full max-w-[460px] aspect-[16/10] cursor-pointer group focus:outline-none"
          >
            {/* Envelope Back */}
            <div className="absolute inset-0 rounded-md bg-[#dfe4ec] shadow-[0_28px_60px_rgba(0,0,0,0.48)]" />

            {/* Rising Starry Holiday Card Inside Envelope */}
            <div
              className="absolute left-[5%] right-[5%] top-[6%] bottom-[6%] rounded-sm overflow-hidden border border-amber-200/30 bg-[#070a10] flex flex-col items-center justify-center text-center px-4 transition-all duration-[1300ms] ease-out"
              style={{
                transform:
                  stage === 'opening'
                    ? 'translateY(-46%) scale(1.06)'
                    : 'translateY(4%) scale(0.96)',
                zIndex: stage === 'opening' ? 25 : 10,
                boxShadow:
                  stage === 'opening' ? '0 20px 50px rgba(0,0,0,0.6)' : '0 4px 12px rgba(0,0,0,0.2)',
              }}
            >
              <span className={`${scriptFontClass} text-2xl sm:text-3xl text-white leading-none`}>
                Happy
              </span>
              <span
                className={`${serifFontClass} text-2xl sm:text-4xl tracking-[0.14em] text-[#22c55e] mt-1`}
                style={{ textShadow: '0 0 22px rgba(22, 163, 74, 0.85)' }}
              >
                HOLIDAYS
              </span>
            </div>

            {/* Envelope Front Left/Right/Bottom Folds */}
            <div
              className="absolute inset-0 z-30 rounded-md overflow-hidden pointer-events-none"
              style={{
                background:
                  'linear-gradient(155deg, rgba(255,255,255,0.96) 0%, #f1f5f9 62%, #e2e8f0 100%)',
                clipPath: 'polygon(0 0, 50% 56%, 100% 0, 100% 100%, 0 100%)',
              }}
            />
            <div
              className="absolute inset-0 z-30 rounded-md overflow-hidden pointer-events-none"
              style={{
                background: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)',
                clipPath: 'polygon(0 100%, 50% 48%, 100% 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9)',
              }}
            />

            {/* Prado Logo Stamped on Front Lower Envelope */}
            <div className="absolute bottom-5 sm:bottom-7 inset-x-0 z-30 flex items-center justify-center gap-2.5 pointer-events-none">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0a9d73] shadow-sm flex items-center justify-center flex-shrink-0">
                <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <div className="text-left leading-none">
                <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                  Prado
                </span>
                <span className="block text-[9px] font-mono uppercase tracking-[0.18em] text-slate-500 mt-0.5">
                  Field Service Management
                </span>
              </div>
            </div>

            {/* Envelope Top Flap (rotates open in 3D!) */}
            <div
              className="absolute inset-x-0 top-0 h-[58%] origin-top transition-transform duration-[850ms] ease-in-out pointer-events-none"
              style={{
                transform: stage === 'opening' ? 'rotateX(-180deg)' : 'rotateX(0deg)',
                zIndex: stage === 'opening' ? 5 : 40,
                backfaceVisibility: 'hidden',
              }}
            >
              <div
                className="w-full h-full rounded-t-md"
                style={{
                  background: 'linear-gradient(180deg, #ffffff 0%, #eef2f6 100%)',
                  clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                  filter: 'drop-shadow(0 6px 10px rgba(15,23,42,0.16))',
                }}
              />
            </div>

            {/* Crimson Wax Seal Prompt on Closed Flap */}
            {stage === 'envelope' && (
              <div className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 z-50 w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-red-500 via-[#B80F1E] to-red-950 border-2 border-amber-200/80 shadow-[0_8px_24px_rgba(0,0,0,0.38)] flex items-center justify-center group-hover:scale-110 transition-transform">
                <span className="text-white text-xl sm:text-2xl pl-0.5">&#9654;</span>
              </div>
            )}
          </div>

          {/* Click Prompt Below Envelope */}
          <div className="relative z-20 mt-8 text-center space-y-2">
            <button
              type="button"
              onClick={handleOpenEnvelope}
              disabled={stage !== 'envelope'}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm font-bold text-slate-950 bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-200 hover:from-amber-100 hover:to-yellow-100 shadow-[0_12px_30px_rgba(0,0,0,0.35)] transition-all cursor-pointer disabled:opacity-0"
            >
              <span>Open Your Holiday Card</span>
            </button>
            <p className="text-xs text-red-100/80">
              Click to open your card &middot; Haz clic para abrir tu tarjeta
            </p>
          </div>
        </div>
      )}

      {/* STAGE 2: FULL-SCREEN STARRY MIDNIGHT VELVET BOTANICAL HOLIDAY CARD */}
      {stage === 'playing' && (
        <div
          className="relative w-full min-h-screen flex flex-col items-center justify-center px-6 py-16 overflow-hidden"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, #101724 0%, #070a10 55%, #030407 100%)',
          }}
        >
          {/* Twinkling 4-Point Stars */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {SPARKLES.map((s, idx) => (
              <span
                key={idx}
                style={{
                  left: `${s.x}%`,
                  top: `${s.y}%`,
                  animation: `twinkleStar ${s.dur}s ease-in-out ${s.delay}s infinite`,
                }}
                className="absolute text-white/90"
              >
                <FourPointStar size={s.size} />
              </span>
            ))}
          </div>

          {/* Gentle Drifting Snow */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {SNOWFLAKES.slice(0, 10).map((flake, i) => (
              <span
                key={i}
                style={{
                  left: `${flake.x}%`,
                  width: `${Math.max(2, flake.size - 2)}px`,
                  height: `${Math.max(2, flake.size - 2)}px`,
                  animation: `snowFall ${flake.dur + 3}s linear ${flake.delay}s infinite`,
                }}
                className="absolute -top-4 rounded-full bg-amber-100/50"
              />
            ))}
          </div>

          {/* Botanical Corner Frame */}
          <BotanicalCorners />

          {/* Choreographed Message Stage */}
          <div className="relative z-20 w-full max-w-3xl mx-auto text-center px-2 sm:px-6 min-h-[260px] flex flex-col items-center justify-center">
            {slideIndex === 0 && (
              <div
                key="slide-0"
                style={{ animation: 'cardRevealIn 0.9s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                className="space-y-2"
              >
                <p className={`${scriptFontClass} text-5xl sm:text-7xl text-white/95 leading-tight`}>
                  Happy
                </p>
                <h1
                  className={`${serifFontClass} text-4xl sm:text-6xl md:text-7xl font-semibold tracking-[0.14em] text-[#22c55e]`}
                  style={{ animation: 'glowPulseChristmasGreen 3s ease-in-out infinite' }}
                >
                  HOLIDAYS
                </h1>
              </div>
            )}

            {slideIndex === 1 && (
              <div
                key="slide-1"
                style={{ animation: 'cardRevealIn 0.9s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                className="space-y-3"
              >
                <p className={`${scriptFontClass} text-4xl sm:text-6xl text-white/95 leading-tight`}>
                  Thank you for your
                </p>
                <h1
                  className={`${serifFontClass} text-3xl sm:text-5xl md:text-6xl font-semibold tracking-[0.12em] text-[#d8fff1] leading-snug`}
                  style={{ animation: 'glowPulseMint 3s ease-in-out infinite' }}
                >
                  TRUST{' '}
                  <span className={`${scriptFontClass} text-4xl sm:text-5xl font-normal tracking-normal`}>
                    &amp;
                  </span>
                  <br />
                  CONFIDENCE
                </h1>
                <p className={`${scriptFontClass} text-4xl sm:text-5xl text-white/90 pt-1`}>
                  all year long
                </p>
              </div>
            )}

            {slideIndex === 2 && (
              <div
                key="slide-2"
                style={{ animation: 'cardRevealIn 0.9s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                className="space-y-3"
              >
                <p className={`${scriptFontClass} text-4xl sm:text-6xl text-white/95 leading-tight`}>
                  May your days be
                </p>
                <h1
                  className={`${serifFontClass} text-4xl sm:text-6xl md:text-7xl font-semibold tracking-[0.13em] text-[#fef3c7] leading-snug`}
                  style={{ animation: 'glowPulseGold 3s ease-in-out infinite' }}
                >
                  MERRY{' '}
                  <span className={`${scriptFontClass} text-4xl sm:text-5xl font-normal tracking-normal`}>
                    &amp;
                  </span>
                  <br />
                  BRIGHT
                </h1>
              </div>
            )}

            {slideIndex === 3 && (
              <div
                key="slide-3"
                style={{ animation: 'cardRevealIn 0.9s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                className="space-y-3"
              >
                <p className={`${scriptFontClass} text-4xl sm:text-6xl text-white/95 leading-tight`}>
                  From all of us,
                </p>
                <h1
                  className={`${serifFontClass} text-4xl sm:text-6xl md:text-7xl font-semibold tracking-[0.14em] text-[#ffe4e6]`}
                  style={{ animation: 'glowPulseRed 3s ease-in-out infinite' }}
                >
                  THANK YOU!
                </h1>
              </div>
            )}

            {slideIndex === 4 && (
              <div
                key="slide-4"
                style={{ animation: 'cardRevealIn 1s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                className="space-y-6 flex flex-col items-center"
              >
                <p className={`${scriptFontClass} text-4xl sm:text-6xl text-white/95 leading-snug max-w-xl`}>
                  With gratitude for your continued partnership,
                </p>

                {/* Glowing Prado Brand Signature */}
                <div className="inline-flex items-center gap-3.5 px-7 py-4 rounded-2xl bg-white/[0.06] border border-white/15 backdrop-blur-sm shadow-[0_0_50px_rgba(10,157,115,0.32)]">
                  <div className="w-12 h-12 rounded-xl bg-[#0a9d73] flex items-center justify-center flex-shrink-0 shadow-md">
                    <Layers className="w-6 h-6 text-white" />
                  </div>
                  <div className="text-left leading-none">
                    <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                      Prado
                    </div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-amber-200/80 mt-1">
                      Field Service Management
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-300/90 max-w-md leading-relaxed">
                  {firstName ? `Warmest wishes to you, ${firstName}! ` : ''}
                  Wishing you a Merry Christmas and a prosperous 2027.
                  <br />
                  <span className="text-amber-200/85">
                    ¡Feliz Navidad y un próspero Año Nuevo 2027!
                  </span>
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 transition-colors cursor-pointer"
                  >
                    &#8635; Replay Holiday Card
                  </button>
                  <Link
                    href={`/${safeLng}/dashboard`}
                    className="px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-[#0a9d73] hover:bg-[#088662] shadow-md transition-colors"
                  >
                    Open Prado Dashboard &rarr;
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Slide Progress Dots */}
          <div className="fixed bottom-6 inset-x-0 z-30 flex items-center justify-center gap-2.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Jump to greeting slide ${idx + 1}`}
                onClick={() => scheduleSlidesFrom(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  slideIndex === idx
                    ? 'w-7 bg-[#dc2626]'
                    : 'w-2 bg-white/30 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
