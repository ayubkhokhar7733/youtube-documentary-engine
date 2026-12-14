import {StoryboardData} from './types/storyboard';

export const defaultStoryboard: StoryboardData = {
  slug: 'silk-road-preview',
  title: 'How the Silk Road Connected the Ancient World',
  fps: 30,
  width: 1920,
  height: 1080,
  totalFrames: 900,
  durationSeconds: 30,
  showCaptions: true,
  words: [],
  scenes: [
    {
      id: 'scene-1-title',
      type: 'TitleCard',
      startFrame: 0,
      durationInFrames: 180,
      props: {
        chapterNumber: 'CHAPTER I',
        eyebrow: 'EURASIAN TRADE NETWORKS',
        title: 'How the Silk Road Connected the Ancient World',
        subtitle:
          'Four thousand miles of desert passes, mountain corridors, and merchant relay cities that reshaped civilization.',
        yearLabel: '130 BCE - 1453 CE',
        accentColor: '#f5b942',
      },
    },
    {
      id: 'scene-2-map',
      type: 'MapScene',
      startFrame: 180,
      durationInFrames: 360,
      lowerThird: {
        tag: 'TRANSCONTINENTAL CORRIDOR',
        title: "Chang'an to Constantinople",
        subtitle: '6,400 km overland caravan network across Central Asia',
      },
      props: {
        fromCenter: [95, 34],
        toCenter: [58, 38],
        fromZoom: 1.55,
        toZoom: 2.35,
        highlightedCountries: [
          'China',
          'Uzbekistan',
          'Iran',
          'Turkey',
          'Italy',
          'Turkmenistan',
          'Iraq',
        ],
        routes: [
          {
            id: 'main-silk-corridor',
            points: [
              [108.94, 34.34],
              [94.66, 40.14],
              [75.99, 39.47],
              [66.97, 39.65],
              [51.39, 35.69],
              [36.16, 36.2],
              [28.98, 41.01],
            ],
            color: '#f5b942',
            dashed: true,
          },
        ],
        pins: [
          {
            coordinates: [108.94, 34.34],
            label: "Chang'an",
            sublabel: 'HAN DYNASTY TERMINUS',
            appearAtProgress: 0.05,
          },
          {
            coordinates: [66.97, 39.65],
            label: 'Samarkand',
            sublabel: 'SOGDIAN MERCHANT HUB',
            appearAtProgress: 0.35,
          },
          {
            coordinates: [28.98, 41.01],
            label: 'Constantinople',
            sublabel: 'MEDITERRANEAN GATEWAY',
            appearAtProgress: 0.7,
          },
        ],
      },
    },
    {
      id: 'scene-3-document',
      type: 'DocumentCutout',
      startFrame: 540,
      durationInFrames: 360,
      props: {
        publication: 'IMPERIAL HAN CHRONICLE // ARCHIVAL TRANSLATION',
        dateLabel: '126 BCE // ZHANG QIAN DISPATCH',
        headline: 'Silk, Paper, and Astronomy Cross the Pamir Mountains',
        subheadline:
          'Diplomatic envoys report thriving oasis markets linking East Asia with Persia and Rome.',
        bodyLines: [
          'Caravans departing the Jade Gate carried bolts of woven mulberry silk, lacquerware, and iron.',
          'Along oasis relay towns like Dunhuang and Samarkand, merchants traded ideas alongside cargo.',
          'Paper-making, numerals, glasswork, and astronomy traveled this highway centuries before modern empires.',
        ],
        highlights: [
          {lineIndex: 0, color: 'yellow', triggerFrame: 20},
          {lineIndex: 2, color: 'red', triggerFrame: 120},
        ],
      },
    },
  ],
};
