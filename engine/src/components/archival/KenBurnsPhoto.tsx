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
import {KenBurnsProps} from '../../types/storyboard';
import {CinematicOverlays} from '../typography/CinematicOverlays';

export const KenBurnsPhoto: React.FC<KenBurnsProps> = ({
  imageSrc,
  caption,
  archiveSource = 'WIKIMEDIA COMMONS PUBLIC DOMAIN ARCHIVE',
  year,
  startScale = 1.04,
  endScale = 1.2,
  startX = -18,
  endX = 18,
  startY = -10,
  endY = 12,
  tiltDegrees = 2.2,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    easing: Easing.inOut(Easing.quad),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const scale = interpolate(progress, [0, 1], [startScale, endScale]);
  const panX = interpolate(progress, [0, 1], [startX, endX]);
  const panY = interpolate(progress, [0, 1], [startY, endY]);
  const rotY = interpolate(progress, [0, 1], [-tiltDegrees, tiltDegrees]);
  const rotX = interpolate(progress, [0, 1], [tiltDegrees * 0.45, -tiltDegrees * 0.45]);

  const cardEnter = spring({
    frame,
    fps,
    config: {damping: 18, stiffness: 95},
  });

  const fadeOut = interpolate(
    frame,
    [Math.max(1, durationInFrames - 12), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  const resolvedSrc = imageSrc.startsWith('http') ? imageSrc : staticFile(imageSrc);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#090c12',
        opacity: fadeOut,
        overflow: 'hidden',
      }}
    >
      {/* Blurred atmospheric backdrop derived from same archival photo */}
      <AbsoluteFill style={{opacity: 0.25}}>
        <Img
          src={resolvedSrc}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'blur(36px) saturate(60%) brightness(55%)',
            transform: 'scale(1.15)',
          }}
        />
      </AbsoluteFill>

      {/* 3D Perspective Stage */}
      <AbsoluteFill
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          perspective: '1600px',
          padding: '72px 130px 118px 130px',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            backgroundColor: '#151922',
            padding: 16,
            borderRadius: 4,
            border: '1px solid rgba(244,241,234,0.18)',
            boxShadow: '0 32px 80px rgba(0,0,0,0.75)',
            transform: `scale(${interpolate(cardEnter, [0, 1], [0.94, 1])}) rotateY(${rotY}deg) rotateX(${rotX}deg)`,
            transformStyle: 'preserve-3d',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              overflow: 'hidden',
              backgroundColor: '#0c0f15',
            }}
          >
            <Img
              src={resolvedSrc}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: `scale(${scale}) translate(${panX}px, ${panY}px)`,
                filter: 'sepia(14%) contrast(108%) brightness(94%)',
              }}
            />
          </div>

          {/* Archival Date Stamp */}
          {year && (
            <div
              style={{
                position: 'absolute',
                top: 34,
                right: 36,
                backgroundColor: 'rgba(10, 13, 18, 0.85)',
                border: '1px solid rgba(226, 160, 63, 0.5)',
                padding: '6px 16px',
                borderRadius: 4,
                color: '#f5b942',
                fontFamily: 'monospace',
                fontSize: 16,
                fontWeight: 700,
                letterSpacing: '0.14em',
              }}
            >
              {year}
            </div>
          )}

          {/* Editorial Caption & Attribution Footer */}
          {(caption || archiveSource) && (
            <div
              style={{
                position: 'absolute',
                left: 36,
                right: 36,
                bottom: 32,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                background:
                  'linear-gradient(to top, rgba(6,8,13,0.92) 0%, rgba(6,8,13,0.72) 70%, transparent 100%)',
                padding: '28px 24px 16px 24px',
                borderRadius: 4,
              }}
            >
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 600,
                  color: '#f7f4ec',
                  maxWidth: '72%',
                }}
              >
                {caption}
              </div>
              <div
                style={{
                  fontSize: 12,
                  fontFamily: 'monospace',
                  letterSpacing: '0.14em',
                  color: 'rgba(244,241,234,0.6)',
                  textTransform: 'uppercase',
                }}
              >
                {archiveSource}
              </div>
            </div>
          )}
        </div>
      </AbsoluteFill>

      <CinematicOverlays grainOpacity={0.075} vignetteStrength={0.68} />
    </AbsoluteFill>
  );
};
