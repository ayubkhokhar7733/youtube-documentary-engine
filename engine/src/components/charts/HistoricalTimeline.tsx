import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {HistoricalTimelineProps} from '../../types/storyboard';
import {CinematicOverlays} from '../typography/CinematicOverlays';

export const HistoricalTimeline: React.FC<HistoricalTimelineProps> = ({
  eraTitle,
  startYear,
  endYear,
  milestones = [],
  accentColor = '#f5b942',
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width} = useVideoConfig();

  const parsedMilestones = milestones.map((ms: any) => {
    const rawYear = typeof ms.year === 'number' ? ms.year : Number.parseInt(String(ms.year), 10);
    const safeYear = Number.isFinite(rawYear) ? rawYear : 0;
    return {
      ...ms,
      year: safeYear,
      yearDisplay: ms.yearDisplay || String(ms.year ?? safeYear),
      title: ms.title || ms.label || '',
      description: ms.description || ms.detail || '',
    };
  });
  const years = parsedMilestones.map((m) => m.year).filter((y) => Number.isFinite(y));
  const safeStartYear = Number.isFinite(Number(startYear))
    ? Number(startYear)
    : years.length
      ? Math.min(...years) - 2
      : 1700;
  const safeEndYear = Number.isFinite(Number(endYear))
    ? Number(endYear)
    : years.length
      ? Math.max(...years) + 2
      : safeStartYear + 100;
  const safeEraTitle = eraTitle || 'Timeline';

  const glideProgress = interpolate(
    frame,
    [10, Math.max(30, durationInFrames - 20)],
    [0, 1],
    {
      easing: Easing.inOut(Easing.cubic),
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }
  );

  const trackPixelSpan = Math.max(2200, parsedMilestones.length * 540);
  const cameraYear = Math.round(
    interpolate(glideProgress, [0, 1], [safeStartYear, safeEndYear])
  );
  const translateX = interpolate(
    glideProgress,
    [0, 1],
    [width * 0.28, width * 0.72 - trackPixelSpan]
  );

  const fadeOut = interpolate(
    frame,
    [Math.max(1, durationInFrames - 12), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  const formatYear = (yr: number) =>
    yr < 0 ? `${Math.abs(yr)} BCE` : `${yr} CE`;

  const yearRange = Math.max(1, safeEndYear - safeStartYear);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#080c14',
        opacity: fadeOut,
        overflow: 'hidden',
      }}
    >
      {/* Top Era Header & Live Gliding Year Counter */}
      <div
        style={{
          position: 'absolute',
          top: 76,
          left: 110,
          right: 110,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          borderBottom: '1px solid rgba(255,255,255,0.12)',
          paddingBottom: 20,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 14,
              fontFamily: 'monospace',
              letterSpacing: '0.24em',
              color: accentColor,
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            CHRONOLOGICAL PROGRESSION
          </div>
          <h2
            style={{
              margin: 0,
              fontSize: 46,
              fontWeight: 800,
              color: '#f7f4ec',
              fontFamily: 'Georgia, "Times New Roman", serif',
            }}
          >
            {safeEraTitle}
          </h2>
        </div>

        <div
          style={{
            fontSize: 54,
            fontWeight: 900,
            fontFamily: 'monospace',
            color: accentColor,
            letterSpacing: '-0.02em',
          }}
        >
          {formatYear(cameraYear)}
        </div>
      </div>

      {/* Center Reticle Marker */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 230,
          bottom: 130,
          width: 2,
          backgroundColor: `${accentColor}44`,
          transform: 'translateX(-1px)',
        }}
      />

      {/* Horizontal Gliding Timeline Rail */}
      <div
        style={{
          position: 'absolute',
          top: 540,
          left: 0,
          width: trackPixelSpan,
          transform: `translateX(${translateX}px)`,
        }}
      >
        {/* Main Axis Line */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: 3,
            backgroundColor: 'rgba(244,241,234,0.28)',
          }}
        />

        {/* Minor Ruler Ticks */}
        {Array.from({length: 41}).map((_, idx) => {
          const x = (idx / 40) * trackPixelSpan;
          const yr = Math.round(safeStartYear + (idx / 40) * yearRange);
          const isMajor = idx % 5 === 0;
          return (
            <div
              key={`tick-${idx}`}
              style={{
                position: 'absolute',
                left: x,
                top: isMajor ? -14 : -7,
                width: isMajor ? 2 : 1,
                height: isMajor ? 30 : 16,
                backgroundColor: isMajor
                  ? 'rgba(244,241,234,0.55)'
                  : 'rgba(244,241,234,0.2)',
              }}
            >
              {isMajor && (
                <div
                  style={{
                    position: 'absolute',
                    top: 36,
                    left: -45,
                    width: 90,
                    textAlign: 'center',
                    fontSize: 13,
                    fontFamily: 'monospace',
                    color: 'rgba(244,241,234,0.5)',
                  }}
                >
                  {formatYear(yr)}
                </div>
              )}
            </div>
          );
        })}

        {/* Milestone Callout Cards */}
        {parsedMilestones.map((ms, mIdx) => {
          const norm = Math.max(
            0,
            Math.min(1, (ms.year - safeStartYear) / yearRange)
          );
          const x = norm * trackPixelSpan;
          const isTop = mIdx % 2 === 0;

          const cardAppear = spring({
            frame: Math.max(0, frame - mIdx * 10),
            fps,
            config: {damping: 16, stiffness: 100},
          });

          return (
            <div
              key={`${ms.year}-${mIdx}`}
              style={{
                position: 'absolute',
                left: x,
                top: 0,
                transform: `scale(${cardAppear})`,
              }}
            >
              {/* Node Dot */}
              <div
                style={{
                  position: 'absolute',
                  left: -9,
                  top: -8,
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  backgroundColor: ms.highlight ? accentColor : '#121b2c',
                  border: `3px solid ${accentColor}`,
                  boxShadow: `0 0 16px ${accentColor}88`,
                }}
              />

              {/* Connector Stem */}
              <div
                style={{
                  position: 'absolute',
                  left: -1,
                  top: isTop ? -74 : 10,
                  width: 2,
                  height: 64,
                  backgroundColor: accentColor,
                }}
              />

              {/* Callout Card */}
              <div
                style={{
                  position: 'absolute',
                  left: -190,
                  top: isTop ? -258 : 76,
                  width: 380,
                  backgroundColor: 'rgba(13, 20, 34, 0.92)',
                  border: `1px solid ${ms.highlight ? accentColor : 'rgba(255,255,255,0.16)'}`,
                  borderTop: `4px solid ${accentColor}`,
                  borderRadius: 8,
                  padding: '16px 20px',
                  boxShadow: '0 16px 40px rgba(0,0,0,0.65)',
                }}
              >
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 800,
                    fontFamily: 'monospace',
                    color: accentColor,
                    letterSpacing: '0.12em',
                    marginBottom: 6,
                  }}
                >
                  {ms.yearDisplay || formatYear(ms.year)}
                </div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    color: '#f7f4ec',
                    marginBottom: 6,
                    lineHeight: 1.25,
                  }}
                >
                  {ms.title}
                </div>
                <div
                  style={{
                    fontSize: 15,
                    color: 'rgba(244,241,234,0.74)',
                    lineHeight: 1.4,
                  }}
                >
                  {ms.description}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <CinematicOverlays grainOpacity={0.055} vignetteStrength={0.68} />
    </AbsoluteFill>
  );
};
