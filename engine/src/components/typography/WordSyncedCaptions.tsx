import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import {WordTimestamp} from '../../types/storyboard';

interface WordSyncedCaptionsProps {
  words: WordTimestamp[];
  accentColor?: string;
}

interface CaptionChunk {
  startFrame: number;
  endFrame: number;
  words: WordTimestamp[];
}

export const WordSyncedCaptions: React.FC<WordSyncedCaptionsProps> = ({
  words,
  accentColor = '#f5b942',
}) => {
  const frame = useCurrentFrame();

  const chunks = useMemo<CaptionChunk[]>(() => {
    if (!words || words.length === 0) return [];
    const result: CaptionChunk[] = [];
    const maxWordsPerChunk = 7;

    let current: WordTimestamp[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      current.push(w);
      const endsSentence = /[.!?;:]$/.test(w.word);
      const nextWord = words[i + 1];
      const longPause = nextWord ? nextWord.start - w.end > 0.45 : true;

      if (current.length >= maxWordsPerChunk || endsSentence || longPause) {
        result.push({
          startFrame: current[0].startFrame,
          endFrame: current[current.length - 1].endFrame + 8,
          words: current,
        });
        current = [];
      }
    }
    if (current.length > 0) {
      result.push({
        startFrame: current[0].startFrame,
        endFrame: current[current.length - 1].endFrame + 8,
        words: current,
      });
    }
    return result;
  }, [words]);

  const activeChunk = chunks.find(
    (c) => frame >= c.startFrame && frame <= c.endFrame
  );

  if (!activeChunk) {
    return null;
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: 160,
        right: 160,
        bottom: 54,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 50,
      }}
    >
      <div
        style={{
          backgroundColor: 'rgba(8, 11, 17, 0.84)',
          border: '1px solid rgba(255,255,255,0.12)',
          padding: '10px 26px',
          borderRadius: 8,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '8px',
          maxWidth: 1320,
          boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
        }}
      >
        {activeChunk.words.map((w, idx) => {
          const isSpeaking = frame >= w.startFrame && frame <= w.endFrame + 2;
          const hasSpoken = frame > w.endFrame + 2;
          return (
            <span
              key={`${w.startFrame}-${idx}`}
              style={{
                fontSize: 28,
                fontWeight: isSpeaking ? 800 : 600,
                lineHeight: 1.35,
                color: isSpeaking
                  ? accentColor
                  : hasSpoken
                    ? '#f7f4ec'
                    : 'rgba(244,241,234,0.68)',
                transition: 'none',
                textShadow: isSpeaking
                  ? `0 0 18px ${accentColor}55`
                  : '0 2px 6px rgba(0,0,0,0.8)',
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};
