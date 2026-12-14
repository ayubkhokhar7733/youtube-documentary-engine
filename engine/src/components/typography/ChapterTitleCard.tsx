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
import {TitleCardProps} from '../../types/storyboard';
import {CinematicOverlays} from './CinematicOverlays';

export const ChapterTitleCard: React.FC<TitleCardProps> = ({
  chapterNumber = 'CHAPTER I',
  eyebrow = 'HISTORICAL INVESTIGATION',
  title,
  subtitle,
  yearLabel,
  accentColor = '#e2a03f',
  backgroundImage,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const enterSpring = spring({
    frame,
    fps,
    config: {damping: 18, stiffness: 90, mass: 0.9},
  });

  const subtitleSpring = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: {damping: 20, stiffness: 85},
  });

  const fadeOut = interpolate(
    frame,
    [Math.max(1, durationInFrames - 15), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  const bgScale = interpolate(frame, [0, durationInFrames], [1.04, 1.14], {
    extrapolateRight: 'clamp',
  });

  const lineExpand = interpolate(enterSpring, [0, 1], [0, 220]);
  const titleY = interpolate(enterSpring, [0, 1], [34, 0]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#080b11',
        opacity: fadeOut,
        overflow: 'hidden',
      }}
    >
      {/* Optional darkened archival background texture */}
      {backgroundImage && (
        <AbsoluteFill style={{opacity: 0.22}}>
          <Img
            src={staticFile(backgroundImage)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${bgScale})`,
              filter: 'grayscale(75%) contrast(118%) brightness(65%)',
            }}
          />
        </AbsoluteFill>
      )}

      {/* Subtle architectural coordinate grid */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '96px 96px',
        }}
      />

      {/* Editorial Safe Frame Border Marks */}
      <div
        style={{
          position: 'absolute',
          inset: '64px 88px',
          border: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '0 110px',
          textAlign: 'center',
        }}
      >
        {/* Top corner editorial metadata */}
        <div
          style={{
            position: 'absolute',
            top: 24,
            left: 32,
            right: 32,
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 15,
            letterSpacing: '0.24em',
            color: 'rgba(244,241,234,0.52)',
            fontFamily: 'monospace',
            textTransform: 'uppercase',
          }}
        >
          <span>{chapterNumber}</span>
          <span>{eyebrow}</span>
          <span>{yearLabel || 'ARCHIVE EDITION'}</span>
        </div>

        {/* Accent Eyebrow Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 14,
            marginBottom: 24,
            opacity: enterSpring,
          }}
        >
          <div style={{width: 36, height: 2, backgroundColor: accentColor}} />
          <span
            style={{
              color: accentColor,
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: '0.28em',
              textTransform: 'uppercase',
            }}
          >
            {chapterNumber}
          </span>
          <div style={{width: 36, height: 2, backgroundColor: accentColor}} />
        </div>

        {/* Main Documentary Display Title */}
        <h1
          style={{
            margin: 0,
            maxWidth: 1380,
            fontSize: 82,
            lineHeight: 1.08,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            color: '#f7f4ec',
            fontFamily: 'Georgia, "Times New Roman", serif',
            transform: `translateY(${titleY}px)`,
            opacity: enterSpring,
            textShadow: '0 12px 36px rgba(0,0,0,0.65)',
          }}
        >
          {title}
        </h1>

        {/* Expanding Rule */}
        <div
          style={{
            width: lineExpand,
            height: 3,
            backgroundColor: accentColor,
            marginTop: 32,
            marginBottom: 28,
            borderRadius: 2,
          }}
        />

        {/* Subtitle */}
        {subtitle && (
          <p
            style={{
              margin: 0,
              maxWidth: 980,
              fontSize: 28,
              lineHeight: 1.45,
              fontWeight: 400,
              color: 'rgba(244,241,234,0.8)',
              opacity: subtitleSpring,
              transform: `translateY(${interpolate(subtitleSpring, [0, 1], [18, 0])}px)`,
            }}
          >
            {subtitle}
          </p>
        )}
      </div>

      <CinematicOverlays
        grainOpacity={0.07}
        vignetteStrength={0.72}
        showLightLeak={true}
        accentColor={accentColor}
      />
    </AbsoluteFill>
  );
};
