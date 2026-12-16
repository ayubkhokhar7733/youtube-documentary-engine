export interface WordTimestamp {
  word: string;
  start: number;
  end: number;
  startFrame: number;
  endFrame: number;
  probability?: number;
}

export interface SfxCue {
  file:
    | 'paper_rustle.wav'
    | 'marker_highlight.wav'
    | 'camera_shutter.wav'
    | 'map_whoosh.wav'
    | 'bass_riser.wav'
    | 'typewriter_click.wav'
    | string;
  offsetSeconds?: number;
  offsetFrames?: number;
  absoluteFrame?: number;
  absoluteSeconds?: number;
  volume?: number;
}

export interface LowerThirdConfig {
  tag?: string;
  title: string;
  subtitle?: string;
}

export interface TitleCardProps {
  chapterNumber?: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  yearLabel?: string;
  accentColor?: string;
  backgroundImage?: string;
}

export interface MapPin {
  coordinates: [number, number]; // [lon, lat]
  label: string;
  sublabel?: string;
  appearAtProgress?: number;
  color?: string;
}

export interface MapRoute {
  id?: string;
  label?: string;
  points: [number, number][]; // array of [lon, lat]
  color?: string;
  dashed?: boolean;
}

export interface MapSceneProps {
  title?: string;
  subtitle?: string;
  projection?: 'naturalEarth' | 'mercator' | 'orthographic';
  fromCenter: [number, number]; // [lon, lat]
  toCenter: [number, number]; // [lon, lat]
  fromZoom?: number;
  toZoom?: number;
  highlightedCountries?: string[]; // Country names or ISO numeric codes
  routes?: MapRoute[];
  pins?: MapPin[];
  legendLabel?: string;
}

export interface KenBurnsProps {
  imageSrc: string; // path inside public/ e.g. "archival/silk-road.jpg"
  caption?: string;
  archiveSource?: string;
  year?: string;
  startScale?: number;
  endScale?: number;
  startX?: number;
  endX?: number;
  startY?: number;
  endY?: number;
  tiltDegrees?: number;
}

export interface DocumentHighlight {
  lineIndex: number;
  color?: 'yellow' | 'red';
  anchorPhrase?: string;
  triggerFrame?: number;
}

export interface DocumentCutoutProps {
  publication: string;
  dateLabel: string;
  headline: string;
  subheadline?: string;
  bodyLines: string[];
  highlights?: DocumentHighlight[];
  archivalImageSrc?: string;
  stampText?: string;
}

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
  suffix?: string;
}

export interface DataChartProps {
  mode: 'bar' | 'line' | 'counter';
  title: string;
  subtitle?: string;
  unit?: string;
  prefix?: string;
  data: ChartDatum[];
  sourceNote?: string;
  heroValue?: number;
  heroLabel?: string;
}

export interface TimelineMilestone {
  year: number;
  yearDisplay: string;
  title: string;
  description: string;
  highlight?: boolean;
}

export interface HistoricalTimelineProps {
  eraTitle: string;
  startYear: number;
  endYear: number;
  milestones: TimelineMilestone[];
  accentColor?: string;
}

export interface TechnicalDiagram3DProps {
  blueprintCode?: string;
  title: string;
  subtitle?: string;
  modelType?: 'astrolabe' | 'globe-grid' | 'gyro-mechanism';
  annotations?: {
    label: string;
    detail: string;
  }[];
  accentColor?: string;
}

export interface KineticBeatProps {
  eyebrow?: string;
  headline: string;
  highlightWord?: string;
  subtext?: string;
  accentColor?: string;
  backgroundImage?: string;
  variant?: 'editorial' | 'left-focus';
}

export type SceneComponentType =
  | 'TitleCard'
  | 'MapScene'
  | 'KenBurns'
  | 'DocumentCutout'
  | 'DataChart'
  | 'HistoricalTimeline'
  | 'TechnicalDiagram3D'
  | 'KineticBeat';

export interface StoryboardScene {
  id: string;
  type: SceneComponentType;
  anchorPhrase?: string;
  startSeconds?: number;
  endSeconds?: number;
  startFrame: number;
  durationInFrames: number;
  narrationText?: string;
  lowerThird?: LowerThirdConfig;
  sfx?: SfxCue[];
  props: Record<string, any>;
}

export interface StoryboardData {
  slug: string;
  title: string;
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  durationSeconds: number;
  audioSrc?: string;
  showCaptions?: boolean;
  scenes: StoryboardScene[];
  words: WordTimestamp[];
}
