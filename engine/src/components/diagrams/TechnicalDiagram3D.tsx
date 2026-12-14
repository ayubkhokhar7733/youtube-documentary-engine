import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {TechnicalDiagram3DProps} from '../../types/storyboard';
import {CinematicOverlays} from '../typography/CinematicOverlays';

const BlueprintMechanism3D: React.FC<{
  frame: number;
  accentColor: string;
  modelType: string;
}> = ({frame, accentColor, modelType}) => {
  const rotY = frame * 0.014;
  const rotX = Math.sin(frame * 0.01) * 0.28 + 0.32;
  const innerSpin = -frame * 0.024;

  return (
    <group rotation={[rotX, rotY, 0]}>
      <ambientLight intensity={0.8} />
      <directionalLight position={[5, 6, 5]} intensity={1.6} color="#ffffff" />
      <pointLight position={[-4, -3, 4]} intensity={1.1} color={accentColor} />

      {/* Outer Meridian Gimbal Ring */}
      <mesh rotation={[0, 0, 0]}>
        <torusGeometry args={[2.15, 0.045, 20, 96]} />
        <meshStandardMaterial
          color={accentColor}
          metalness={0.65}
          roughness={0.25}
        />
      </mesh>

      {/* Secondary Equatorial Ring */}
      <mesh rotation={[Math.PI / 2.4, innerSpin, 0]}>
        <torusGeometry args={[1.75, 0.038, 18, 84]} />
        <meshStandardMaterial color="#69b7ff" metalness={0.5} roughness={0.3} />
      </mesh>

      {/* Tertiary Ecliptic Ring */}
      <mesh rotation={[-Math.PI / 3.2, 0, innerSpin * 0.8]}>
        <torusGeometry args={[1.38, 0.032, 16, 72]} />
        <meshStandardMaterial
          color="#f7f4ec"
          metalness={0.4}
          roughness={0.35}
        />
      </mesh>

      {/* Core Wireframe Geodesic Sphere / Astrolabe Core */}
      <mesh rotation={[0, frame * 0.01, 0]}>
        {modelType === 'gyro-mechanism' ? (
          <icosahedronGeometry args={[0.88, 1]} />
        ) : (
          <sphereGeometry args={[0.92, 24, 18]} />
        )}
        <meshStandardMaterial
          color="#3b82f6"
          wireframe
          emissive="#1d4ed8"
          emissiveIntensity={0.45}
        />
      </mesh>

      {/* Central Precision Axis Spindle */}
      <mesh rotation={[0, 0, Math.PI / 4]}>
        <cylinderGeometry args={[0.025, 0.025, 4.5, 12]} />
        <meshStandardMaterial color={accentColor} />
      </mesh>
    </group>
  );
};

export const TechnicalDiagram3D: React.FC<TechnicalDiagram3DProps> = ({
  blueprintCode = 'SCHEMATIC // FIG-04A',
  title,
  subtitle,
  modelType = 'astrolabe',
  annotations = [
    {
      label: 'CELESTIAL NAVIGATION',
      detail: 'Astronomical latitude triangulation along desert caravan corridors',
    },
    {
      label: 'GEODESIC BEARING',
      detail: 'Multi-ring brass gimbal calibrated to solar and stellar azimuths',
    },
    {
      label: 'NODAL RELAY STATIONS',
      detail: 'Caravanserai intervals spaced at 30-kilometer daily march radii',
    },
  ],
  accentColor = '#f5b942',
}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width, height} = useVideoConfig();

  const fadeOut = interpolate(
    frame,
    [Math.max(1, durationInFrames - 12), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  const hudDraw = interpolate(frame, [0, 35], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#07111f',
        opacity: fadeOut,
        overflow: 'hidden',
      }}
    >
      {/* Blueprint Engineering Grid */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(to right, rgba(88, 166, 255, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(88, 166, 255, 0.08) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Layered SVG Technical Reticle Rings */}
      <svg
        width={width}
        height={height}
        style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}
      >
        <g transform={`translate(${width * 0.36}, ${height * 0.52})`}>
          <circle
            r={330}
            fill="none"
            stroke="rgba(105, 183, 255, 0.2)"
            strokeWidth={1.2}
            strokeDasharray="8 8"
          />
          <circle
            r={380}
            fill="none"
            stroke="rgba(245, 185, 66, 0.18)"
            strokeWidth={1}
            strokeDasharray={`${hudDraw * 2400} 2400`}
          />
          <line
            x1={-430}
            y1={0}
            x2={430}
            y2={0}
            stroke="rgba(105, 183, 255, 0.15)"
            strokeWidth={1}
          />
          <line
            x1={0}
            y1={-430}
            x2={0}
            y2={430}
            stroke="rgba(105, 183, 255, 0.15)"
            strokeWidth={1}
          />
        </g>
      </svg>

      {/* 3D Three.js Canvas shifted slightly left to balance right-hand blueprint callouts */}
      <div
        style={{
          position: 'absolute',
          left: -260,
          top: 20,
          width,
          height,
        }}
      >
        <ThreeCanvas
          width={width}
          height={height}
          camera={{position: [0, 0, 6.5], fov: 45}}
        >
          <BlueprintMechanism3D
            frame={frame}
            accentColor={accentColor}
            modelType={modelType}
          />
        </ThreeCanvas>
      </div>

      {/* Right-side Blueprint Specifications Panel */}
      <div
        style={{
          position: 'absolute',
          right: 108,
          top: 118,
          width: 680,
          display: 'flex',
          flexDirection: 'column',
          gap: 22,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 13,
              fontFamily: 'monospace',
              letterSpacing: '0.22em',
              color: '#69b7ff',
              marginBottom: 8,
            }}
          >
            {blueprintCode}
          </div>
          <h2
            style={{
              margin: 0,
              fontSize: 46,
              fontWeight: 800,
              color: '#f7f4ec',
              lineHeight: 1.15,
            }}
          >
            {title}
          </h2>
          {subtitle && (
            <div
              style={{
                fontSize: 20,
                color: 'rgba(244,241,234,0.74)',
                marginTop: 10,
                lineHeight: 1.4,
              }}
            >
              {subtitle}
            </div>
          )}
        </div>

        {annotations.map((ann, idx) => {
          const itemSpring = spring({
            frame: Math.max(0, frame - (12 + idx * 10)),
            fps,
            config: {damping: 18, stiffness: 100},
          });

          return (
            <div
              key={idx}
              style={{
                backgroundColor: 'rgba(9, 20, 38, 0.85)',
                border: '1px solid rgba(105, 183, 255, 0.26)',
                borderLeft: `4px solid ${accentColor}`,
                padding: '16px 22px',
                borderRadius: '0 6px 6px 0',
                opacity: itemSpring,
                transform: `translateX(${interpolate(itemSpring, [0, 1], [32, 0])}px)`,
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  letterSpacing: '0.16em',
                  color: accentColor,
                  marginBottom: 6,
                }}
              >
                0{idx + 1} // {ann.label}
              </div>
              <div
                style={{
                  fontSize: 18,
                  color: '#e8edf5',
                  lineHeight: 1.4,
                }}
              >
                {ann.detail}
              </div>
            </div>
          );
        })}
      </div>

      <CinematicOverlays grainOpacity={0.045} vignetteStrength={0.62} />
    </AbsoluteFill>
  );
};
