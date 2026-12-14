import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {DataChartProps} from '../../types/storyboard';
import {CinematicOverlays} from '../typography/CinematicOverlays';

export const DataChart: React.FC<DataChartProps> = ({
  mode = 'bar',
  title,
  subtitle,
  unit = '',
  prefix = '',
  data = [],
  sourceNote = 'COMPILED HISTORICAL DATA ARCHIVE',
  heroValue,
  heroLabel,
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const headerSpring = spring({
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

  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#090e18',
        opacity: fadeOut,
        overflow: 'hidden',
      }}
    >
      {/* Editorial Grid Backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
          backgroundSize: '80px 80px',
        }}
      />

      <div
        style={{
          position: 'absolute',
          inset: '84px 128px 120px 128px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            opacity: headerSpring,
            transform: `translateY(${interpolate(headerSpring, [0, 1], [24, 0])}px)`,
            marginBottom: 36,
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontFamily: 'monospace',
              letterSpacing: '0.22em',
              color: '#f5b942',
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            QUANTITATIVE EVIDENCE
          </div>
          <h2
            style={{
              margin: 0,
              fontSize: 50,
              fontWeight: 800,
              color: '#f7f4ec',
              fontFamily: 'Georgia, "Times New Roman", serif',
            }}
          >
            {title}
          </h2>
          {subtitle && (
            <div
              style={{
                fontSize: 22,
                color: 'rgba(244,241,234,0.72)',
                marginTop: 8,
              }}
            >
              {subtitle}
            </div>
          )}
        </div>

        {/* BAR CHART MODE */}
        {mode === 'bar' && (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 24,
            }}
          >
            {data.map((item, idx) => {
              const barSpring = spring({
                frame: Math.max(0, frame - (10 + idx * 7)),
                fps,
                config: {damping: 16, stiffness: 90},
              });
              const pct = (item.value / maxVal) * 100 * barSpring;
              const currentNum = Math.round(item.value * barSpring);
              const color = item.color || '#f5b942';

              return (
                <div
                  key={`${item.label}-${idx}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 24,
                  }}
                >
                  <div
                    style={{
                      width: 280,
                      fontSize: 22,
                      fontWeight: 600,
                      color: '#f7f4ec',
                      textAlign: 'right',
                    }}
                  >
                    {item.label}
                  </div>
                  <div
                    style={{
                      flex: 1,
                      height: 44,
                      backgroundColor: 'rgba(255,255,255,0.06)',
                      borderRadius: 6,
                      overflow: 'hidden',
                      position: 'relative',
                    }}
                  >
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: `linear-gradient(90deg, ${color}bb 0%, ${color} 100%)`,
                        borderRadius: 6,
                        boxShadow: `0 0 24px ${color}44`,
                      }}
                    />
                  </div>
                  <div
                    style={{
                      width: 170,
                      fontSize: 26,
                      fontWeight: 800,
                      fontFamily: 'monospace',
                      color,
                    }}
                  >
                    {prefix}
                    {currentNum.toLocaleString()}
                    {item.suffix ?? unit}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* LINE GRAPH MODE */}
        {mode === 'line' && data.length >= 2 && (
          <div style={{flex: 1, position: 'relative', paddingTop: 12}}>
            {(() => {
              const svgW = 1600;
              const svgH = 520;
              const padL = 80;
              const padR = 60;
              const padT = 40;
              const padB = 70;
              const plotW = svgW - padL - padR;
              const plotH = svgH - padT - padB;

              const drawProg = interpolate(
                frame,
                [10, Math.max(36, Math.floor(durationInFrames * 0.72))],
                [0, 1],
                {
                  easing: Easing.out(Easing.cubic),
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                }
              );

              const pts = data.map((d, i) => {
                const x = padL + (i / (data.length - 1)) * plotW;
                const y = padT + plotH - (d.value / maxVal) * plotH;
                return {x, y, datum: d};
              });

              const lineD =
                'M ' + pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ');
              const areaD = `${lineD} L ${pts[pts.length - 1].x},${padT + plotH} L ${pts[0].x},${padT + plotH} Z`;

              return (
                <svg width="100%" height="100%" viewBox={`0 0 ${svgW} ${svgH}`}>
                  <defs>
                    <linearGradient id="line-area-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f5b942" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#f5b942" stopOpacity={0.0} />
                    </linearGradient>
                    <clipPath id="line-reveal-clip">
                      <rect
                        x={0}
                        y={0}
                        width={padL + plotW * drawProg + 20}
                        height={svgH}
                      />
                    </clipPath>
                  </defs>

                  {/* Horizontal reference lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((tick, tIdx) => {
                    const y = padT + plotH - tick * plotH;
                    return (
                      <g key={tIdx}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke="rgba(255,255,255,0.1)"
                          strokeDasharray="4 6"
                        />
                        <text
                          x={padL - 14}
                          y={y + 5}
                          textAnchor="end"
                          fill="rgba(244,241,234,0.55)"
                          fontSize={15}
                          fontFamily="monospace"
                        >
                          {Math.round(maxVal * tick)}
                        </text>
                      </g>
                    );
                  })}

                  <g clipPath="url(#line-reveal-clip)">
                    <path d={areaD} fill="url(#line-area-grad)" />
                    <path
                      d={lineD}
                      fill="none"
                      stroke="#f5b942"
                      strokeWidth={4.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {pts.map((pt, i) => (
                      <g key={i}>
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={7}
                          fill="#090e18"
                          stroke="#f5b942"
                          strokeWidth={3.5}
                        />
                        <text
                          x={pt.x}
                          y={pt.y - 16}
                          textAnchor="middle"
                          fill="#f7f4ec"
                          fontSize={18}
                          fontWeight={700}
                          fontFamily="monospace"
                        >
                          {prefix}
                          {pt.datum.value}
                          {unit}
                        </text>
                      </g>
                    ))}
                  </g>

                  {/* X-Axis Labels */}
                  {pts.map((pt, i) => (
                    <text
                      key={`lbl-${i}`}
                      x={pt.x}
                      y={padT + plotH + 34}
                      textAnchor="middle"
                      fill="rgba(244,241,234,0.75)"
                      fontSize={17}
                      fontWeight={600}
                    >
                      {pt.datum.label}
                    </text>
                  ))}
                </svg>
              );
            })()}
          </div>
        )}

        {/* COUNTER TICKER MODE */}
        {mode === 'counter' && (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 32,
            }}
          >
            {(() => {
              const target = heroValue ?? data[0]?.value ?? 4000;
              const tickerProg = interpolate(
                frame,
                [8, Math.max(36, Math.floor(durationInFrames * 0.65))],
                [0, 1],
                {
                  easing: Easing.out(Easing.cubic),
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                }
              );
              const currentCount = Math.round(target * tickerProg);

              return (
                <>
                  <div
                    style={{
                      fontSize: 138,
                      fontWeight: 900,
                      fontFamily: 'monospace',
                      color: '#f5b942',
                      letterSpacing: '-0.03em',
                      textShadow: '0 0 48px rgba(245, 185, 66, 0.32)',
                    }}
                  >
                    {prefix}
                    {currentCount.toLocaleString()}
                    {unit}
                  </div>
                  <div
                    style={{
                      fontSize: 30,
                      fontWeight: 600,
                      color: '#f7f4ec',
                      textAlign: 'center',
                      maxWidth: 880,
                    }}
                  >
                    {heroLabel || data[0]?.label || ''}
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* Source Footer */}
        <div
          style={{
            borderTop: '1px solid rgba(255,255,255,0.1)',
            paddingTop: 14,
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 13,
            fontFamily: 'monospace',
            color: 'rgba(244,241,234,0.48)',
            letterSpacing: '0.14em',
          }}
        >
          <span>SOURCE // {sourceNote}</span>
          <span>1920x1080 // DATA LAYER</span>
        </div>
      </div>

      <CinematicOverlays grainOpacity={0.055} vignetteStrength={0.65} />
    </AbsoluteFill>
  );
};
