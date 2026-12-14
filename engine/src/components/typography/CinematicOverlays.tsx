import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';

interface CinematicOverlaysProps {
  grainOpacity?: number;
  vignetteStrength?: number;
  showLightLeak?: boolean;
  accentColor?: string;
}

export const CinematicOverlays: React.FC<CinematicOverlaysProps> = ({
  grainOpacity = 0.055,
  vignetteStrength = 0.65,
  showLightLeak = false,
  accentColor = '#e2a03f',
}) => {
  const frame = useCurrentFrame();
  // Deterministic film grain jitter every 2 frames (15fps film texture feel)
  const step = Math.floor(frame / 2);
  const offsetX = ((step * 37) % 120) - 60;
  const offsetY = ((step * 53) % 120) - 60;

  const leakOpacity = showLightLeak
    ? interpolate(Math.sin(frame * 0.035), [-1, 1], [0.06, 0.2])
    : 0;
  const leakShift = interpolate(Math.cos(frame * 0.02), [-1, 1], [-80, 80]);

  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {showLightLeak && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(ellipse 55% 65% at ${18 + leakShift * 0.1}% 24%, ${accentColor}55 0%, transparent 72%), radial-gradient(ellipse 45% 55% at ${85 - leakShift * 0.08}% 78%, #d9534f33 0%, transparent 70%)`,
            opacity: leakOpacity,
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Procedural SVG Film Grain */}
      <svg
        width="2040"
        height="1200"
        style={{
          position: 'absolute',
          left: offsetX,
          top: offsetY,
          opacity: grainOpacity,
          mixBlendMode: 'overlay',
        }}
      >
        <filter id="doc-film-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.75"
            numOctaves={2}
            seed={(step % 20) + 1}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#doc-film-grain)" />
      </svg>

      {/* Broadcast 16:9 Vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(ellipse 78% 76% at 50% 50%, rgba(0,0,0,0) 48%, rgba(4,6,11,${vignetteStrength}) 100%)`,
        }}
      />
    </AbsoluteFill>
  );
};
