import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile} from 'remotion';
import {
  DataChartProps,
  DocumentCutoutProps,
  HistoricalTimelineProps,
  KenBurnsProps,
  KineticBeatProps,
  MapSceneProps,
  StoryboardData,
  StoryboardScene,
  TechnicalDiagram3DProps,
  TitleCardProps,
} from './types/storyboard';
import {ChapterTitleCard} from './components/typography/ChapterTitleCard';
import {KineticBeat} from './components/typography/KineticBeat';
import {LowerThird} from './components/typography/LowerThird';
import {WordSyncedCaptions} from './components/typography/WordSyncedCaptions';
import {AnimatedMap} from './components/maps/AnimatedMap';
import {KenBurnsPhoto} from './components/archival/KenBurnsPhoto';
import {DocumentCutout} from './components/archival/DocumentCutout';
import {DataChart} from './components/charts/DataChart';
import {HistoricalTimeline} from './components/charts/HistoricalTimeline';
import {TechnicalDiagram3D} from './components/diagrams/TechnicalDiagram3D';

export interface DocumentaryCompositionProps {
  storyboard: StoryboardData;
}

const SceneRenderer: React.FC<{scene: StoryboardScene}> = ({scene}) => {
  switch (scene.type) {
    case 'TitleCard':
      return <ChapterTitleCard {...(scene.props as TitleCardProps)} />;
    case 'MapScene':
      return <AnimatedMap {...(scene.props as MapSceneProps)} />;
    case 'KenBurns':
      return <KenBurnsPhoto {...(scene.props as KenBurnsProps)} />;
    case 'DocumentCutout':
      return <DocumentCutout {...(scene.props as DocumentCutoutProps)} />;
    case 'DataChart':
      return <DataChart {...(scene.props as DataChartProps)} />;
    case 'HistoricalTimeline':
      return (
        <HistoricalTimeline {...(scene.props as HistoricalTimelineProps)} />
      );
    case 'TechnicalDiagram3D':
      return (
        <TechnicalDiagram3D {...(scene.props as TechnicalDiagram3DProps)} />
      );
    case 'KineticBeat':
      return <KineticBeat {...(scene.props as KineticBeatProps)} />;
    default:
      return (
        <ChapterTitleCard
          title={scene.props?.title || 'Documentary Scene'}
          subtitle={scene.props?.subtitle}
        />
      );
  }
};

export const DocumentaryComposition: React.FC<DocumentaryCompositionProps> = ({
  storyboard,
}) => {
  const scenes = storyboard.scenes || [];

  return (
    <AbsoluteFill style={{backgroundColor: '#080b11'}}>
      {/* Master Ducked Audio Track (when staged in public/) */}
      {storyboard.audioSrc && <Audio src={staticFile(storyboard.audioSrc)} />}

      {/* Storyboard Visual Scenes */}
      {scenes.map((scene) => (
        <Sequence
          key={scene.id}
          name={`${scene.id} (${scene.type})`}
          from={scene.startFrame}
          durationInFrames={scene.durationInFrames}
        >
          <AbsoluteFill>
            <SceneRenderer scene={scene} />
            {scene.lowerThird && <LowerThird config={scene.lowerThird} />}
          </AbsoluteFill>
        </Sequence>
      ))}

      {/* Global Broadcast Word-Synced Captions */}
      {storyboard.showCaptions !== false &&
        storyboard.words &&
        storyboard.words.length > 0 && (
          <WordSyncedCaptions words={storyboard.words} />
        )}
    </AbsoluteFill>
  );
};
