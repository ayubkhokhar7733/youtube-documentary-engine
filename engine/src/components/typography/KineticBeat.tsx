import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {KineticBeatProps} from '../../types/storyboard';
import {CinematicOverlays} from './CinematicOverlays';

export const KineticBeat: React.FC<KineticBeatProps> = ({
  eyebrow = 'KEY FACT',
  headline,
  highlightWord,
  subtext,
  accentColor = '#f5b942',
  backgroundImage,
  variant = 'editorial',
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: {damping: 16, stiffness: 120, mass: 0.8},
  });

  const fadeOut = interpolate(
    frame,
    [Math.max(1, durationInFrames - 10), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  const bgScale = interpolate(frame, [0, durationInFrames], [1.06, 1.18], {
    extrapolateRight: 'clamp',
  });
  const bgPanX = interpolate(
    frame,
    [0, durationInFrames],
    variant === 'left-focus' ? [-22, 16] : [18, -18],
    {extrapolateRight: 'clamp'}
  );

  const barWidth = interpolate(enter, [0, 1], [0, 180]);
  const slideY = interpolate(enter, [0, 1], [28, 0]);

  const alignLeft = variant === 'left-focus';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#070a11',
        opacity: fadeOut,
        overflow: 'hidden',
      }}
    >
      {backgroundImage && (
        <AbsoluteFill style={{opacity: 0.34}}>
          <Img
            src={
              backgroundImage.startsWith('http')
                ? backgroundImage
                : staticFile(backgroundImage)
            }
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${bgScale}) translateX(${bgPanX}px)`,
              filter: 'grayscale(55%) contrast(120%) brightness(58%)',
            }}
          />
        </AbsoluteFill>
      )}

      {/* High-contrast editorial gradient scrim */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: alignLeft
            ? 'linear-gradient(90deg, rgba(6,9,16,0.94) 0%, rgba(6,9,16,0.78) 55%, rgba(6,9,16,0.42) 100%)'
            : 'radial-gradient(circle at 50% 46%, rgba(10,15,26,0.68) 0%, rgba(6,9,16,0.92) 85%)',
        }}
      />

      {/* Safe Frame Content */}
      <div
        style={{
          position: 'absolute',
          inset: '84px 128px 136px 128px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: alignLeft ? 'flex-start' : 'center',
          textAlign: alignLeft ? 'left' : 'center',
        }}
      >
        {/* Eyebrow Tag */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            marginBottom: 22,
            opacity: enter,
            transform: `translateY(${slideY * 0.5}px)`,
          }}
        >
          <span
            style={{
              backgroundColor: `${accentColor}22`,
              border: `1px solid ${accentColor}`,
              color: accentColor,
              padding: '6px 16px',
              borderRadius: 4,
              fontSize: 15,
              fontFamily: 'monospace',
              fontWeight: 700,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
            }}
          >
            {eyebrow}
          </span>
        </div>

        {/* Optional Giant Highlight Stat/Date */}
        {highlightWord && (
          <div
            style={{
              fontSize: 108,
              fontWeight: 900,
              lineHeight: 1.0,
              fontFamily: 'monospace',
              color: accentColor,
              letterSpacing: '-0.02em',
              marginBottom: 18,
              opacity: enter,
              transform: `scale(${interpolate(enter, [0, 1], [0.9, 1])})`,
              textShadow: `0 0 42px ${accentColor}44`,
            }}
          >
            {highlightWord}
          </div>
        )}

        {/* Kinetic Headline */}
        <h2
          style={{
            margin: 0,
            maxWidth: alignLeft ? 1180 : 1380,
            fontSize: highlightWord ? 54 : 66,
            lineHeight: 1.14,
            fontWeight: 800,
            color: '#f7f4ec',
            fontFamily: 'Georgia, "Times New Roman", serif',
            opacity: enter,
            transform: `translateY(${slideY}px)`,
            textShadow: '0 10px 32px rgba(0,0,0,0.75)',
          }}
        >
          {headline}
        </h2>

        {/* Animated Accent Rule */}
        <div
          style={{
            width: barWidth,
            height: 4,
            backgroundColor: accentColor,
            marginTop: 28,
            marginBottom: subtext ? 22 : 0,
            borderRadius: 2,
          }}
        />

        {subtext && (
          <p
            style={{
              margin: 0,
              maxWidth: 980,
              fontSize: 26,
              lineHeight: 1.4,
              color: 'rgba(244,241,234,0.78)',
              opacity: enter,
            }}
          >
            {subtext}
          </p>
        )}
      </div>

      <CinematicOverlays
        grainOpacity={0.065}
        vignetteStrength={0.68}
        showLightLeak={variant === 'editorial'}
        accentColor={accentColor}
      />
    </AbsoluteFill>
  );
};
