'use client';

import { useId } from 'react';
import type { CSSProperties } from 'react';
import type { KanshanMood } from '@/engine/types';

export type KanshanActivity = 'idle' | 'walking' | 'thinking' | 'celebrating';

export interface KanshanFigureProps {
  mood?: KanshanMood;
  activity?: KanshanActivity;
  walkSpeed?: number;
  variant?: 'full' | 'bust';
  gaze?: { x: number; y: number };
  hopping?: boolean;
  className?: string;
  label?: string;
}

function getWalkDuration(speed: number): string {
  if (speed >= 4) return '0.46s';
  if (speed >= 2) return '0.68s';
  if (speed <= 0.5) return '1.35s';
  return '0.95s';
}

export function KanshanFigure({
  mood = 'calm',
  activity = 'idle',
  walkSpeed = 1,
  variant = 'full',
  gaze = { x: 0, y: 0 },
  hopping = false,
  className = '',
  label = '刘看山',
}: KanshanFigureProps) {
  const uid = useId().replace(/:/g, '');
  const isWalking = activity === 'walking' && !hopping;
  const isThinking = activity === 'thinking' || mood === 'thinking';
  const isWarm = mood === 'warm' || activity === 'celebrating' || hopping;
  const isWry = mood === 'wry' && !hopping;
  const isConcerned = mood === 'concerned' && !hopping;

  const walkDur = getWalkDuration(walkSpeed);
  const styleVars = { '--walk-dur': walkDur } as CSSProperties;

  // Clamp subtle cursor gaze tracking
  const gx = Math.max(-1, Math.min(1, gaze.x));
  const gy = Math.max(-1, Math.min(1, gaze.y));
  const eyeOffsetX = gx * 3.2 + (isThinking ? 1.8 : 0);
  const eyeOffsetY = gy * 2.4 + (isThinking ? -1.8 : 0);
  const headTiltDeg =
    gx * 2.6 + (isThinking ? -4.5 : isWry ? 5 : isConcerned ? 3.5 : 0);

  const bodyAnimClass = hopping
    ? 'kanshan-hop'
    : isWalking
      ? 'kanshan-walk-body'
      : 'kanshan-breathe';

  const leftArmAnimClass = hopping
    ? 'kanshan-arm-idle-l'
    : isWalking
      ? 'kanshan-arm-walk-l'
      : isThinking
        ? 'kanshan-arm-think-l'
        : 'kanshan-arm-idle-l';

  const rightArmAnimClass =
    hopping || isWarm
      ? 'kanshan-arm-wave-r'
      : isWalking
        ? 'kanshan-arm-walk-r'
        : 'kanshan-arm-idle-r';

  const tailAnimClass =
    hopping || isWarm ? 'kanshan-tail-happy' : 'kanshan-tail-calm';

  const viewBox = variant === 'bust' ? '42 10 136 116' : '18 6 176 208';

  const bodyGradId = `ks-body-${uid}`;
  const bellyShadeId = `ks-belly-${uid}`;
  const noseGradId = `ks-nose-${uid}`;
  const limbGradId = `ks-limb-${uid}`;
  const earShadeId = `ks-ear-${uid}`;
  const tailGradId = `ks-tail-${uid}`;
  const dropShadowId = `ks-drop-${uid}`;

  return (
    <svg
      viewBox={viewBox}
      className={`overflow-visible select-none ${className}`}
      style={styleVars}
      role="img"
      aria-label={label}
      fill="none"
    >
      <defs>
        {/* Soft 3D matte-vinyl white Arctic fox shading matching kanshan.png */}
        <radialGradient
          id={bodyGradId}
          cx="38%"
          cy="34%"
          r="70%"
          fx="32%"
          fy="28%"
        >
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="56%" stopColor="#f8fbff" />
          <stop offset="84%" stopColor="#e8eff8" />
          <stop offset="100%" stopColor="#d4e0ef" />
        </radialGradient>

        <linearGradient id={bellyShadeId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="65%" stopColor="#dce7f5" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#c0d2e8" stopOpacity="0.48" />
        </linearGradient>

        <linearGradient id={earShadeId} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor="#f5f9ff" />
          <stop offset="100%" stopColor="#d5e1f0" />
        </linearGradient>

        <radialGradient id={tailGradId} cx="35%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#eef4fb" />
          <stop offset="100%" stopColor="#cfddf0" />
        </radialGradient>

        {/* Matte charcoal-black nose with subtle soft specular */}
        <radialGradient id={noseGradId} cx="36%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#555b68" />
          <stop offset="32%" stopColor="#262a33" />
          <stop offset="78%" stopColor="#14171c" />
          <stop offset="100%" stopColor="#090a0d" />
        </radialGradient>

        {/* Soft glossy-matte limbs */}
        <linearGradient id={limbGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#434854" />
          <stop offset="45%" stopColor="#1f232b" />
          <stop offset="100%" stopColor="#111318" />
        </linearGradient>

        <filter id={dropShadowId} x="-20%" y="-15%" width="140%" height="140%">
          <feDropShadow
            dx="0"
            dy="2.5"
            stdDeviation="2.8"
            floodColor="#4d88d6"
            floodOpacity="0.18"
          />
        </filter>
      </defs>

      {/* Soft ground shadow (full body only) */}
      {variant === 'full' && (
        <ellipse
          cx="102"
          cy="205"
          rx="42"
          ry="7"
          fill="#6ba4e8"
          className={hopping ? 'kanshan-shadow-hop' : 'kanshan-shadow-breathe'}
          opacity="0.2"
        />
      )}

      {/* Articulated character root */}
      <g className={bodyAnimClass} filter={`url(#${dropShadowId})`}>
        {/* Back Tail (behind torso) */}
        {variant === 'full' && (
          <g className={tailAnimClass}>
            <ellipse
              cx="50"
              cy="145"
              rx="15.5"
              ry="14.5"
              fill={`url(#${tailGradId})`}
            />
          </g>
        )}

        {/* Legs (full body only) */}
        {variant === 'full' && (
          <g>
            {/* Far Right Leg */}
            <g className={isWalking ? 'kanshan-leg-walk-r' : undefined}>
              <path
                d="M110 163 L123 163 L123 190 C123 193 130 193.5 133.5 196.5 C136 198.8 134 202.5 129 202.5 L112 202.5 C109 202.5 108 200.5 108 197.5 Z"
                fill={`url(#${limbGradId})`}
              />
            </g>
            {/* Near Left Leg */}
            <g className={isWalking ? 'kanshan-leg-walk-l' : undefined}>
              <path
                d="M80 164 L93 164 L93 191 C93 194 99.5 194.5 103 197.5 C105.5 199.8 103.5 203.5 98.5 203.5 L82 203.5 C79 203.5 78 201.5 78 198.5 Z"
                fill={`url(#${limbGradId})`}
              />
            </g>
          </g>
        )}

        {/* Back Right Arm (behind torso, waves in warm/poke!) */}
        {variant === 'full' && (
          <g className={rightArmAnimClass}>
            <path
              d="M135 112 C142 114 146 128 147 142 C148 148 146 154 142 155 C139 156 136 152 135 147 C134 139 133 125 131 117 Z"
              fill={`url(#${limbGradId})`}
            />
            <circle cx="141.5" cy="153.5" r="4.8" fill={`url(#${limbGradId})`} />
          </g>
        )}

        {/* Upper Head/Torso tilt group for subtle cursor & mood expression */}
        <g
          style={{
            transform: `rotate(${headTiltDeg}deg)`,
            transformOrigin: '102px 132px',
            transition: 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Right Ear (farther back, independently animated) */}
          <g
            style={{
              transform: isConcerned
                ? 'rotate(11deg)'
                : isWarm
                  ? 'rotate(-4deg)'
                  : 'rotate(0deg)',
              transformOrigin: '118px 46px',
              transition: 'transform 350ms ease',
            }}
          >
            <g className="kanshan-ear-r">
              <path
                d="M104 49 C108 35 115 20 123 20 C129 20 134 35 135 51 Z"
                fill={`url(#${earShadeId})`}
              />
            </g>
          </g>

          {/* Left Ear (closer, independently animated) */}
          <g
            style={{
              transform: isConcerned
                ? 'rotate(-11deg)'
                : isWarm
                  ? 'rotate(4deg)'
                  : 'rotate(0deg)',
              transformOrigin: '76px 46px',
              transition: 'transform 350ms ease',
            }}
          >
            <g className="kanshan-ear-l">
              <path
                d="M62 56 C64 36 69 16 76 16 C83 16 91 32 98 48 Z"
                fill={`url(#${bodyGradId})`}
              />
            </g>
          </g>

          {/* Main Seamless Plush Arctic Fox Head + Snout + Belly */}
          <path
            d="M63 51
               C65 45 78 41 97 42
               C116 42 132 45 145 50
               C155 54 162 63 162 74
               C162 87 153 96 144 102
               C141 104 141 112 143 125
               C146 144 141 163 128 170
               C117 175 88 175 76 170
               C62 164 56 148 56 127
               C56 102 60 72 63 51 Z"
            fill={`url(#${bodyGradId})`}
          />

          {/* Subtle under-snout & belly ambient volume shading */}
          <path
            d="M63 51
               C65 45 78 41 97 42
               C116 42 132 45 145 50
               C155 54 162 63 162 74
               C162 87 153 96 144 102
               C141 104 141 112 143 125
               C146 144 141 163 128 170
               C117 175 88 175 76 170
               C62 164 56 148 56 127
               C56 102 60 72 63 51 Z"
            fill={`url(#${bellyShadeId})`}
          />

          {/* Soft chin dimple shadow */}
          <path
            d="M134 101 Q143 99 149 94"
            stroke="#cbd9ec"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.55"
          />

          {/* Iconic Large Matte-Black Snout Nose */}
          <g className="kanshan-nose-sniff">
            <ellipse
              cx="154"
              cy="73"
              rx="18.5"
              ry="21"
              transform="rotate(-9 154 73)"
              fill={`url(#${noseGradId})`}
            />
            {/* Soft matte specular highlight on nose */}
            <ellipse
              cx="148"
              cy="64"
              rx="5.5"
              ry="3.6"
              transform="rotate(-24 148 64)"
              fill="#ffffff"
              opacity="0.16"
            />
          </g>

          {/* Expressive Eye & Facial Details */}
          <g
            style={{
              transform: `translate(${eyeOffsetX}px, ${eyeOffsetY}px)`,
              transition: 'transform 160ms ease-out',
            }}
          >
            {isWarm ? (
              /* Happy smiling crescent eye + warm rosy cheek blush */
              <g>
                <ellipse
                  cx="108"
                  cy="86"
                  rx="7.5"
                  ry="4"
                  fill="#ff9ab3"
                  opacity="0.38"
                />
                <path
                  d="M96.5 76.5 Q103.5 67.5 110.5 76.5"
                  stroke="#1c2028"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            ) : (
              /* Open eye with natural periodic blink */
              <g className="kanshan-blink">
                <ellipse cx="103" cy="74" rx="5.2" ry="6.2" fill="#181b22" />
                <circle cx="101.2" cy="71.6" r="1.7" fill="#ffffff" opacity="0.9" />
                {isWry && (
                  /* Mischievous half-lidded upper lid */
                  <g>
                    <path
                      d="M96 67 L110 71 L110 64 L96 64 Z"
                      fill="#f5f9ff"
                    />
                    <path
                      d="M96.5 68.5 L110 71.5"
                      stroke="#1c2028"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>
            )}

            {/* Concerned empathetic brow */}
            {isConcerned && (
              <path
                d="M95.5 66 Q102 63.5 109.5 60.5"
                stroke="#3a4c66"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            )}

            {/* Subtle soft cheek blush in calm/concerned */}
            {!isWarm && !isWry && (
              <ellipse
                cx="108"
                cy="85"
                rx="6"
                ry="3"
                fill="#ffb3c6"
                opacity={isConcerned ? '0.2' : '0.16'}
              />
            )}
          </g>

          {/* Mood Floating Accents */}
          {isThinking && (
            <g aria-hidden="true">
              <circle
                cx="151"
                cy="40"
                r="2.6"
                fill="#5aa8ff"
                className="kanshan-think-dot"
              />
              <circle
                cx="160"
                cy="31"
                r="3.3"
                fill="#5aa8ff"
                className="kanshan-think-dot"
                style={{ animationDelay: '0.22s' }}
              />
              <circle
                cx="170"
                cy="22"
                r="4"
                fill="#80beff"
                className="kanshan-think-dot"
                style={{ animationDelay: '0.44s' }}
              />
            </g>
          )}

          {isWarm && (
            <g aria-hidden="true">
              <path
                d="M156 36 L158 31 L160 36 L165 38 L160 40 L158 45 L156 40 L151 38 Z"
                fill="#fbbf24"
                className="kanshan-particle"
              />
              <path
                d="M48 44 L49.5 40.5 L51 44 L54.5 45.5 L51 47 L49.5 50.5 L48 47 L44.5 45.5 Z"
                fill="#5aa8ff"
                className="kanshan-particle"
                style={{ animationDelay: '0.7s' }}
              />
            </g>
          )}

          {isWry && (
            <g aria-hidden="true">
              <path
                d="M52 54 C52 54 47 61 47 64 C47 67 49.2 69 52 69 C54.8 69 57 67 57 64 C57 61 52 54 52 54 Z"
                fill="#74b8ff"
                opacity="0.85"
                className="kanshan-particle"
              />
            </g>
          )}

          {isConcerned && (
            <g aria-hidden="true">
              <circle
                cx="50"
                cy="58"
                r="3.2"
                fill="#fda4af"
                opacity="0.75"
                className="kanshan-particle"
              />
            </g>
          )}
        </g>

        {/* Foreground Left Arm (in front of torso) */}
        {variant === 'full' && (
          <g className={leftArmAnimClass}>
            <path
              d="M68 107
                 C73 107 75 113 73 121
                 C71 130 69 141 72 150
                 C74 155 71 160 66 160
                 C61 160 58 155 58 148
                 C58 137 59 124 62 113
                 C63 109 65 107 68 107 Z"
              fill={`url(#${limbGradId})`}
            />
            {/* Cute subtle thumb & hand contour */}
            <ellipse
              cx="69.5"
              cy="154"
              rx="4.2"
              ry="5.2"
              transform="rotate(-18 69.5 154)"
              fill={`url(#${limbGradId})`}
            />
          </g>
        )}
      </g>
    </svg>
  );
}
