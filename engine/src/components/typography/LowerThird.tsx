import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {LowerThirdConfig} from '../../types/storyboard';

interface LowerThirdProps {
  config: LowerThirdConfig;
  accentColor?: string;
}

export const LowerThird: React.FC<LowerThirdProps> = ({
  config,
  accentColor = '#e2a03f',
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const enter = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: {damping: 18, stiffness: 110},
  });

  const exit = interpolate(
    frame,
    [Math.max(12, durationInFrames - 18), Math.max(13, durationInFrames - 4)],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  const visibility = enter * exit;
  const slideX = interpolate(visibility, [0, 1], [-36, 0]);

  return (
    <div
      style={{
        position: 'absolute',
        left: 96,
        top: 84,
        display: 'flex',
        alignItems: 'stretch',
        opacity: visibility,
        transform: `translateX(${slideX}px)`,
        zIndex: 30,
        maxWidth: 680,
      }}
    >
      <div
        style={{
          width: 6,
          backgroundColor: accentColor,
          borderRadius: '3px 0 0 3px',
          boxShadow: `0 0 16px ${accentColor}88`,
        }}
      />
      <div
        style={{
          backgroundColor: 'rgba(10, 15, 24, 0.86)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(255,255,255,0.12)',
          borderLeft: 'none',
          padding: '14px 24px',
          borderRadius: '0 6px 6px 0',
          boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
        }}
      >
        {config.tag && (
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: '0.2em',
              color: accentColor,
              textTransform: 'uppercase',
              marginBottom: 4,
              fontFamily: 'monospace',
            }}
          >
            {config.tag}
          </div>
        )}
        <div
          style={{
            fontSize: 26,
            fontWeight: 700,
            color: '#f7f4ec',
            lineHeight: 1.2,
          }}
        >
          {config.title}
        </div>
        {config.subtitle && (
          <div
            style={{
              fontSize: 17,
              color: 'rgba(244,241,234,0.72)',
              marginTop: 3,
              lineHeight: 1.3,
            }}
          >
            {config.subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
