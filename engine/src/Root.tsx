import React from 'react';
import {Composition} from 'remotion';
import {
  DocumentaryComposition,
  DocumentaryCompositionProps,
} from './DocumentaryComposition';
import {defaultStoryboard} from './defaultStoryboard';
import {DataChart} from './components/charts/DataChart';
import {HistoricalTimeline} from './components/charts/HistoricalTimeline';
import {TechnicalDiagram3D} from './components/diagrams/TechnicalDiagram3D';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="DocumentaryEpisode"
        component={DocumentaryComposition as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={defaultStoryboard.totalFrames}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          storyboard: defaultStoryboard,
        }}
        calculateMetadata={({props}) => {
          const typed = props as unknown as DocumentaryCompositionProps;
          const sb = typed?.storyboard || defaultStoryboard;
          return {
            durationInFrames: Math.max(30, sb.totalFrames || 900),
            fps: sb.fps || 30,
            width: sb.width || 1920,
            height: sb.height || 1080,
          };
        }}
      />

      {/* Standalone Component Inspection Compositions for Remotion Studio */}
      <Composition
        id="ChartShowcase"
        component={DataChart as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={180}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          mode: 'bar',
          title: 'Overland Caravan Route Lengths by Corridor',
          subtitle: 'Approximate historical merchant distances across Eurasia',
          unit: ' km',
          data: [
            {label: 'Northern Steppe Corridor', value: 6400, color: '#f5b942'},
            {label: 'Tarim Basin Oasis Route', value: 4850, color: '#69b7ff'},
            {label: 'Persian Royal Highway', value: 2699, color: '#e06c75'},
            {label: 'Sogdian Pamir Spur', value: 1920, color: '#98c379'},
          ],
        }}
      />

      <Composition
        id="TimelineShowcase"
        component={HistoricalTimeline as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={210}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          eraTitle: 'Rise and Transformation of the Silk Road',
          startYear: -150,
          endYear: 1460,
          milestones: [
            {
              year: -130,
              yearDisplay: '130 BCE',
              title: 'Zhang Qian Mission West',
              description: 'Han Dynasty opens official diplomatic and trade corridor into Central Asia.',
              highlight: true,
            },
            {
              year: 751,
              yearDisplay: '751 CE',
              title: 'Papermaking Spreads West',
              description: 'Craftsmanship moves through Samarkand toward Baghdad and Europe.',
            },
            {
              year: 1271,
              yearDisplay: '1271 CE',
              title: 'Pax Mongolica Peak',
              description: 'Marco Polo travels protected transcontinental postal and caravan routes.',
              highlight: true,
            },
            {
              year: 1453,
              yearDisplay: '1453 CE',
              title: 'Maritime Shift Begins',
              description: 'Fall of Constantinople accelerates European oceanic spice expeditions.',
            },
          ],
        }}
      />

      <Composition
        id="Diagram3DShowcase"
        component={TechnicalDiagram3D as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={180}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          title: 'Celestial Caravan Navigation System',
          subtitle: '3D multi-axis astrolabe model used to cross featureless desert basins',
          modelType: 'astrolabe',
        }}
      />
    </>
  );
};
