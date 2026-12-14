import React, {useMemo} from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {
  geoGraticule10,
  geoInterpolate,
  geoMercator,
  geoNaturalEarth1,
  geoOrthographic,
  geoPath,
} from 'd3-geo';
import {feature, mesh} from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import {MapSceneProps} from '../../types/storyboard';
import {CinematicOverlays} from '../typography/CinematicOverlays';

export const AnimatedMap: React.FC<MapSceneProps> = ({
  title,
  subtitle,
  projection: projectionMode = 'naturalEarth',
  fromCenter = [45, 34],
  toCenter = [68, 37],
  fromZoom = 1.4,
  toZoom = 2.45,
  highlightedCountries = [],
  routes = [],
  pins = [],
  legendLabel = 'HISTORICAL CARTOGRAPHY // NATURAL EARTH 110M',
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width, height} = useVideoConfig();

  // Extract offline Natural Earth countries & borders once
  const {countries, borders, graticule} = useMemo(() => {
    const topo = worldAtlas as any;
    const countriesCollection = feature(topo, topo.objects.countries) as any;
    const interiorBorders = mesh(
      topo,
      topo.objects.countries,
      (a: any, b: any) => a !== b
    );
    return {
      countries: countriesCollection.features || [],
      borders: interiorBorders,
      graticule: geoGraticule10(),
    };
  }, []);

  // Smooth camera move across the scene duration
  const cameraProgress = interpolate(
    frame,
    [0, Math.max(30, durationInFrames - 15)],
    [0, 1],
    {
      easing: Easing.inOut(Easing.cubic),
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }
  );

  const currentLon = interpolate(cameraProgress, [0, 1], [fromCenter[0], toCenter[0]]);
  const currentLat = interpolate(cameraProgress, [0, 1], [fromCenter[1], toCenter[1]]);
  const currentZoom = interpolate(cameraProgress, [0, 1], [fromZoom, toZoom]);

  const baseScale = projectionMode === 'orthographic' ? 430 : 320;

  const projection = useMemo(() => {
    if (projectionMode === 'orthographic') {
      return geoOrthographic()
        .scale(baseScale * currentZoom)
        .translate([width / 2, height / 2])
        .rotate([-currentLon, -currentLat, 0])
        .clipAngle(90);
    }
    if (projectionMode === 'mercator') {
      return geoMercator()
        .center([currentLon, currentLat])
        .scale(baseScale * currentZoom)
        .translate([width / 2, height / 2]);
    }
    return geoNaturalEarth1()
      .center([currentLon, currentLat])
      .scale(baseScale * currentZoom)
      .translate([width / 2, height / 2]);
  }, [projectionMode, baseScale, currentZoom, width, height, currentLon, currentLat]);

  const pathGenerator = useMemo(() => geoPath(projection), [projection]);

  const normalizedHighlights = useMemo(
    () => highlightedCountries.map((c) => c.toLowerCase().trim()),
    [highlightedCountries]
  );

  const routeDrawProgress = interpolate(
    frame,
    [12, Math.max(36, Math.floor(durationInFrames * 0.78))],
    [0, 1],
    {
      easing: Easing.inOut(Easing.quad),
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }
  );

  const fadeOut = interpolate(
    frame,
    [Math.max(1, durationInFrames - 12), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#070d17',
        opacity: fadeOut,
        overflow: 'hidden',
      }}
    >
      {/* Deep Tactical Ocean Radial Backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 48%, #101e33 0%, #070d17 78%)',
        }}
      />

      <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
        <defs>
          <filter id="map-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="route-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Lat/Lon Graticule */}
        <path
          d={pathGenerator(graticule) || ''}
          fill="none"
          stroke="rgba(130, 175, 230, 0.09)"
          strokeWidth={1}
          strokeDasharray="3 5"
        />

        {/* Base Countries */}
        <g>
          {countries.map((country: any, idx: number) => {
            const cName = String(country.properties?.name || '').toLowerCase();
            const cId = String(country.id || '');
            const isHighlighted = normalizedHighlights.some(
              (target) =>
                target === cId ||
                (cName && (cName === target || cName.includes(target)))
            );
            const d = pathGenerator(country);
            if (!d) return null;

            return (
              <path
                key={country.id || idx}
                d={d}
                fill={isHighlighted ? 'rgba(226, 160, 63, 0.24)' : '#152236'}
                stroke={isHighlighted ? '#f0b354' : '#263a57'}
                strokeWidth={isHighlighted ? 1.8 : 0.8}
                filter={isHighlighted ? 'url(#map-glow)' : undefined}
              />
            );
          })}
        </g>

        {/* Crisp Interior Borders Mesh */}
        <path
          d={pathGenerator(borders as any) || ''}
          fill="none"
          stroke="rgba(148, 184, 228, 0.22)"
          strokeWidth={0.85}
        />

        {/* Animated Geodesic Trade / Flight Routes */}
        {routes.map((route, rIdx) => {
          const pts = route.points || [];
          if (pts.length < 2) return null;
          const color = route.color || '#f5b942';

          // Sample great-circle geodesic coordinates along all route legs
          const sampledCoords: [number, number][] = [];
          const samplesPerLeg = 42;
          for (let leg = 0; leg < pts.length - 1; leg++) {
            const interp = geoInterpolate(pts[leg], pts[leg + 1]);
            for (let s = 0; s <= samplesPerLeg; s++) {
              if (leg > 0 && s === 0) continue;
              sampledCoords.push(interp(s / samplesPerLeg));
            }
          }

          const projectedAll = sampledCoords
            .map((coord) => projection(coord))
            .filter((p): p is [number, number] => Array.isArray(p));

          if (projectedAll.length < 2) return null;

          const activeCount = Math.max(
            2,
            Math.round(projectedAll.length * routeDrawProgress)
          );
          const activePts = projectedAll.slice(0, activeCount);

          const fullPathD =
            'M ' + projectedAll.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L ');
          const activePathD =
            'M ' + activePts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L ');

          const head = activePts[activePts.length - 1];

          return (
            <g key={route.id || rIdx}>
              {/* Ghost preview line */}
              <path
                d={fullPathD}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth={2}
                strokeDasharray="6 8"
              />
              {/* Glowing progressive route */}
              <path
                d={activePathD}
                fill="none"
                stroke={color}
                strokeWidth={4}
                strokeLinecap="round"
                strokeDasharray={route.dashed !== false ? '12 8' : undefined}
                filter="url(#route-glow)"
              />
              {/* Leading moving head beacon */}
              {head && routeDrawProgress > 0.01 && (
                <g transform={`translate(${head[0]}, ${head[1]})`}>
                  <circle r={12} fill={`${color}33`} />
                  <circle r={5.5} fill="#ffffff" stroke={color} strokeWidth={2.5} />
                </g>
              )}
            </g>
          );
        })}

        {/* Pulsing Location Pins & Tactical Labels */}
        {pins.map((pin, pIdx) => {
          const projected = projection(pin.coordinates);
          if (!projected) return null;
          const [px, py] = projected;
          if (px < -80 || px > width + 80 || py < -80 || py > height + 80) {
            return null;
          }

          const triggerFrame = Math.round(
            (pin.appearAtProgress ?? pIdx / Math.max(1, pins.length)) *
              Math.floor(durationInFrames * 0.65)
          );
          const pinSpring = spring({
            frame: Math.max(0, frame - triggerFrame),
            fps,
            config: {damping: 14, stiffness: 130},
          });
          if (frame < triggerFrame) return null;

          const pinColor = pin.color || '#f5b942';
          const pulseCycle = ((frame - triggerFrame) % 45) / 45;
          const pulseRadius = interpolate(pulseCycle, [0, 1], [6, 28]);
          const pulseAlpha = interpolate(pulseCycle, [0, 1], [0.75, 0]);

          // Alternate label placement above/below to keep multi-stop routes clean
          const labelAbove = pIdx % 2 === 0;
          const cardY = labelAbove ? -52 : 20;
          const labelWidth = Math.max(132, pin.label.length * 11 + 32);

          return (
            <g
              key={`${pin.label}-${pIdx}`}
              transform={`translate(${px}, ${py}) scale(${pinSpring})`}
            >
              <circle
                r={pulseRadius}
                fill="none"
                stroke={pinColor}
                strokeWidth={2}
                opacity={pulseAlpha}
              />
              <circle
                r={6.5}
                fill={pinColor}
                stroke="#08101c"
                strokeWidth={2.5}
              />
              <line
                x1={0}
                y1={labelAbove ? -8 : 8}
                x2={0}
                y2={labelAbove ? -20 : 20}
                stroke={pinColor}
                strokeWidth={1.8}
              />
              <g transform={`translate(${-labelWidth / 2}, ${cardY})`}>
                <rect
                  width={labelWidth}
                  height={pin.sublabel ? 44 : 32}
                  rx={5}
                  fill="rgba(8, 13, 23, 0.9)"
                  stroke={pinColor}
                  strokeWidth={1.2}
                />
                <text
                  x={labelWidth / 2}
                  y={pin.sublabel ? 18 : 21}
                  textAnchor="middle"
                  fill="#f7f4ec"
                  fontSize={15}
                  fontWeight={700}
                  fontFamily="Inter, Segoe UI, sans-serif"
                >
                  {pin.label}
                </text>
                {pin.sublabel && (
                  <text
                    x={labelWidth / 2}
                    y={35}
                    textAnchor="middle"
                    fill="rgba(244,241,234,0.68)"
                    fontSize={11}
                    fontFamily="monospace"
                  >
                    {pin.sublabel}
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </svg>

      {/* Top-Right Telemetry & Coordinate HUD */}
      <div
        style={{
          position: 'absolute',
          right: 88,
          top: 72,
          backgroundColor: 'rgba(8, 13, 22, 0.82)',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 6,
          padding: '12px 20px',
          textAlign: 'right',
          fontFamily: 'monospace',
        }}
      >
        <div
          style={{
            fontSize: 12,
            letterSpacing: '0.18em',
            color: '#f5b942',
            marginBottom: 4,
          }}
        >
          {legendLabel}
        </div>
        <div style={{fontSize: 15, color: 'rgba(244,241,234,0.82)'}}>
          LAT {currentLat.toFixed(2)}° N // LON {currentLon.toFixed(2)}° E // ZOOM{' '}
          {currentZoom.toFixed(2)}x
        </div>
      </div>

      {/* Optional Map Header */}
      {(title || subtitle) && (
        <div
          style={{
            position: 'absolute',
            left: 88,
            bottom: 128,
            backgroundColor: 'rgba(8, 13, 22, 0.85)',
            borderLeft: '4px solid #f5b942',
            padding: '14px 24px',
            borderRadius: '0 6px 6px 0',
            maxWidth: 680,
          }}
        >
          {title && (
            <div style={{fontSize: 26, fontWeight: 700, color: '#f7f4ec'}}>
              {title}
            </div>
          )}
          {subtitle && (
            <div
              style={{
                fontSize: 16,
                color: 'rgba(244,241,234,0.72)',
                marginTop: 4,
              }}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}

      <CinematicOverlays grainOpacity={0.05} vignetteStrength={0.62} />
    </AbsoluteFill>
  );
};
