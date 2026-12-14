import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {DocumentCutoutProps} from '../../types/storyboard';
import {CinematicOverlays} from '../typography/CinematicOverlays';

export const DocumentCutout: React.FC<DocumentCutoutProps> = ({
  publication,
  dateLabel,
  headline,
  subheadline,
  bodyLines = [],
  highlights = [],
  archivalImageSrc,
  stampText = 'ARCHIVAL RECORD',
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const sheetEnter = spring({
    frame,
    fps,
    config: {damping: 17, stiffness: 95, mass: 0.9},
  });

  const subtleCameraZoom = interpolate(frame, [0, durationInFrames], [0.98, 1.045], {
    extrapolateRight: 'clamp',
  });
  const subtleTilt = interpolate(frame, [0, durationInFrames], [-1.3, 0.7], {
    extrapolateRight: 'clamp',
  });

  const fadeOut = interpolate(
    frame,
    [Math.max(1, durationInFrames - 12), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  // Torn paper polygon clip-path along top and bottom edges
  const tornClipPath =
    'polygon(0% 1.4%, 4% 0.3%, 9% 1.5%, 15% 0.4%, 22% 1.3%, 29% 0.2%, 37% 1.4%, 45% 0.5%, 53% 1.3%, 61% 0.3%, 69% 1.5%, 77% 0.4%, 85% 1.2%, 93% 0.3%, 100% 1.1%, 100% 98.7%, 94% 99.7%, 87% 98.6%, 79% 99.6%, 71% 98.5%, 63% 99.7%, 55% 98.8%, 46% 99.6%, 38% 98.5%, 29% 99.8%, 21% 98.7%, 13% 99.6%, 6% 98.6%, 0% 99.5%)';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0b0e14',
        opacity: fadeOut,
        overflow: 'hidden',
      }}
    >
      {/* Dark Desk Surface Backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 45%, #1a2232 0%, #090c12 80%)',
        }}
      />

      <AbsoluteFill
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '64px 150px 112px 150px',
        }}
      >
        {/* Drop-shadow wrapper outside clipPath */}
        <div
          style={{
            filter: 'drop-shadow(0 30px 55px rgba(0,0,0,0.78))',
            transform: `translateY(${interpolate(sheetEnter, [0, 1], [55, 0])}px) scale(${subtleCameraZoom}) rotate(${subtleTilt}deg)`,
            opacity: sheetEnter,
            width: '100%',
            maxWidth: 1440,
          }}
        >
          {/* Torn Aged Newspaper / Archival Cutout */}
          <div
            style={{
              position: 'relative',
              backgroundColor: '#efe7d6',
              color: '#1b1916',
              padding: '44px 62px 48px 62px',
              clipPath: tornClipPath,
              overflow: 'hidden',
            }}
          >
            {/* Paper Grain Fiber SVG Texture */}
            <svg
              width="100%"
              height="100%"
              style={{
                position: 'absolute',
                inset: 0,
                opacity: 0.16,
                mixBlendMode: 'multiply',
                pointerEvents: 'none',
              }}
            >
              <filter id="aged-paper-fiber">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.04"
                  numOctaves={4}
                  seed={11}
                />
                <feColorMatrix type="saturate" values="0.2" />
              </filter>
              <rect width="100%" height="100%" filter="url(#aged-paper-fiber)" />
            </svg>

            {/* Masthead */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '3px double #2a2621',
                paddingBottom: 12,
                marginBottom: 20,
                fontFamily: 'Georgia, "Times New Roman", serif',
              }}
            >
              <span
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: '#3c362e',
                }}
              >
                {publication}
              </span>
              <span
                style={{
                  fontSize: 15,
                  fontFamily: 'monospace',
                  color: '#4e463c',
                  fontWeight: 700,
                }}
              >
                {dateLabel}
              </span>
              <span
                style={{
                  border: '2px solid #a63429',
                  color: '#a63429',
                  padding: '2px 10px',
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: '0.16em',
                  fontFamily: 'monospace',
                  transform: 'rotate(-2deg)',
                }}
              >
                {stampText}
              </span>
            </div>

            {/* Newspaper Headline */}
            <h2
              style={{
                margin: '0 0 10px 0',
                fontSize: 46,
                lineHeight: 1.12,
                fontWeight: 900,
                fontFamily: 'Georgia, "Times New Roman", serif',
                color: '#141210',
                letterSpacing: '-0.015em',
              }}
            >
              {headline}
            </h2>

            {subheadline && (
              <div
                style={{
                  fontSize: 21,
                  fontStyle: 'italic',
                  fontFamily: 'Georgia, "Times New Roman", serif',
                  color: '#3e3932',
                  borderBottom: '1px solid rgba(42,38,33,0.28)',
                  paddingBottom: 14,
                  marginBottom: 22,
                }}
              >
                {subheadline}
              </div>
            )}

            {/* Content Columns: Document Text + Optional Archival Halftone Photo */}
            <div
              style={{
                display: 'flex',
                gap: 36,
                alignItems: 'flex-start',
              }}
            >
              <div style={{flex: 1}}>
                {bodyLines.map((lineText, idx) => {
                  const hl = highlights.find((h) => h.lineIndex === idx);
                  const trigger = hl?.triggerFrame ?? 18 + idx * 28;
                  const sweepProgress = hl
                    ? interpolate(frame, [trigger, trigger + 22], [0, 100], {
                        easing: Easing.out(Easing.cubic),
                        extrapolateLeft: 'clamp',
                        extrapolateRight: 'clamp',
                      })
                    : 0;

                  const markerColor =
                    hl?.color === 'red'
                      ? 'rgba(224, 68, 56, 0.42)'
                      : 'rgba(247, 206, 56, 0.65)';

                  return (
                    <div
                      key={idx}
                      style={{
                        position: 'relative',
                        marginBottom: 14,
                        padding: '4px 8px',
                        fontSize: 25,
                        lineHeight: 1.48,
                        fontFamily: 'Georgia, "Times New Roman", serif',
                        color: '#1b1916',
                      }}
                    >
                      {/* Animated Marker Highlighter Sweep */}
                      {hl && sweepProgress > 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            left: 2,
                            top: 3,
                            bottom: 2,
                            width: `${sweepProgress}%`,
                            backgroundColor: markerColor,
                            mixBlendMode: 'multiply',
                            borderRadius: '3px 6px 4px 2px',
                            transform: 'skewX(-4deg)',
                            boxShadow:
                              hl.color === 'red'
                                ? '0 1px 0 rgba(190,40,30,0.35)'
                                : '0 1px 0 rgba(215,170,20,0.35)',
                          }}
                        />
                      )}
                      <span style={{position: 'relative', zIndex: 2}}>
                        {lineText}
                      </span>
                    </div>
                  );
                })}
              </div>

              {archivalImageSrc && (
                <div
                  style={{
                    width: 360,
                    flexShrink: 0,
                    border: '1px solid #3c362e',
                    padding: 8,
                    backgroundColor: '#e5dcc8',
                  }}
                >
                  <Img
                    src={
                      archivalImageSrc.startsWith('http')
                        ? archivalImageSrc
                        : staticFile(archivalImageSrc)
                    }
                    style={{
                      width: '100%',
                      height: 250,
                      objectFit: 'cover',
                      filter: 'grayscale(85%) sepia(24%) contrast(115%)',
                    }}
                  />
                  <div
                    style={{
                      marginTop: 8,
                      fontSize: 12,
                      fontFamily: 'monospace',
                      color: '#3f3931',
                      lineHeight: 1.35,
                    }}
                  >
                    FIG 1. ARCHIVAL PLATE // VERIFIED PUBLIC DOMAIN SOURCE
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </AbsoluteFill>

      <CinematicOverlays grainOpacity={0.065} vignetteStrength={0.68} />
    </AbsoluteFill>
  );
};
