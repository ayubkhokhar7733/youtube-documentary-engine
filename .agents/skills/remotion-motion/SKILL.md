---
name: remotion-motion
description: Enforces deterministic frame-accurate animations (useCurrentFrame, interpolate, spring), 1920x1080 broadcast safe margins, documentary typography hierarchy, and zero layout overflow in Remotion components.
---

# Remotion Documentary Motion Rules (`remotion-motion`)

Follow these engineering rules whenever authoring or editing React components in `/engine/src/components/`.

## 1. Frame-Accurate Determinism
- Drive every animation exclusively from `useCurrentFrame()` and `useVideoConfig()`.
- Never use CSS transitions (`transition: all 0.3s`), CSS `@keyframes`, `requestAnimationFrame`, `setTimeout`, or `@react-three/fiber` `useFrame()` delta clocks. Headless Chromium renders frames out of order across concurrency workers.
- Always clamp `interpolate()` ranges explicitly:
  ```tsx
  const opacity = interpolate(frame, [0, 18], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  ```
- Use `spring({ frame, fps, config: { damping: 18, stiffness: 95 } })` for physical documentary motion without cartoonish overshoot.

## 2. Broadcast 16:9 Safe Margins (1920x1080)
- **Outer Action Safe**: Keep all cards, lower-thirds, HUD badges, and charts at least `88px` from left/right edges and `64px` from top/bottom edges.
- **Caption Clearance Zone**: Reserve the bottom `115px` (`y: 965..1080`) for `WordSyncedCaptions` so scene cards, map legends, and document cutouts never collide with subtitles.
- **Overflow Protection**: Always set `overflow: 'hidden'` on root `<AbsoluteFill>` containers.

## 3. Documentary Typography Hierarchy
- **Display Headlines**: Serif (`Georgia, "Times New Roman", serif`), `46px - 82px`, weight `800-900`, tight tracking (`-0.02em`), line-height `1.08 - 1.15`.
- **Body / Subtitles**: Clean geometric sans (`Inter, "Segoe UI", sans-serif`), `20px - 28px`, line-height `1.4`, max width `980px`.
- **Telemetry / Stamps / Metadata**: Monospace, `12px - 16px`, uppercase with wide tracking (`0.16em - 0.24em`).

## 4. Verification
Always run TypeScript verification inside `/engine/` after modifying any component:
```powershell
npm --prefix engine run typecheck
```
