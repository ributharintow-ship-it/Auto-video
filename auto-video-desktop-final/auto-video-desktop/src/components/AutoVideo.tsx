import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Series,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {AutoScene, AutoVideoJob} from '../types';

const FALLBACK_GRADIENTS = [
  'linear-gradient(135deg, #0F172A 0%, #1E293B 55%, #064E3B 100%)',
  'linear-gradient(135deg, #111827 0%, #1E1B4B 60%, #0F172A 100%)',
  'linear-gradient(135deg, #090D16 0%, #172554 55%, #064E3B 100%)',
  'linear-gradient(135deg, #18181B 0%, #27272A 50%, #14532D 100%)',
];

const SceneView: React.FC<{
  scene: AutoScene;
  index: number;
  accent: string;
}> = ({scene, index, accent}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, width, height} = useVideoConfig();
  const isVertical = height > width;

  const zoom = interpolate(frame, [0, durationInFrames], [1.0, 1.12], {
    extrapolateRight: 'clamp',
  });

  const pop = spring({frame, fps, config: {damping: 14, stiffness: 120}});
  const fadeOut = interpolate(
    frame,
    [Math.max(5, durationInFrames - 10), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}
  );

  const words = scene.narration.split(/\s+/).filter(Boolean);
  const wordsPerGroup = isVertical ? 5 : 8;
  const groups: string[] = [];
  for (let i = 0; i < words.length; i += wordsPerGroup) {
    groups.push(words.slice(i, i + wordsPerGroup).join(' '));
  }
  const progress = Math.min(0.999, frame / Math.max(1, durationInFrames));
  const activeGroup = groups[Math.floor(progress * Math.max(1, groups.length))] || '';

  return (
    <AbsoluteFill style={{backgroundColor: '#0B0F17', overflow: 'hidden', opacity: fadeOut}}>
      {scene.mediaType === 'video' && scene.mediaFile ? (
        <OffthreadVideo
          src={staticFile(scene.mediaFile)}
          muted
          style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})`}}
        />
      ) : scene.mediaType === 'image' && scene.mediaFile ? (
        <Img
          src={staticFile(scene.mediaFile)}
          style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})`}}
        />
      ) : (
        <AbsoluteFill
          style={{
            background: FALLBACK_GRADIENTS[index % FALLBACK_GRADIENTS.length],
            transform: `scale(${zoom})`,
          }}
        />
      )}

      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(2,6,23,0.45) 0%, rgba(2,6,23,0.58) 50%, rgba(2,6,23,0.88) 100%)',
        }}
      />

      {scene.audioFile ? <Audio src={staticFile(scene.audioFile)} /> : null}

      <AbsoluteFill
        style={{
          padding: isVertical ? '160px 80px 260px' : '90px 130px 120px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
        }}
      >
        <div
          style={{
            marginTop: isVertical ? 140 : 40,
            transform: `translateY(${interpolate(pop, [0, 1], [40, 0])}px)`,
            opacity: interpolate(pop, [0, 1], [0, 1]),
          }}
        >
          <div
            style={{
              display: 'inline-block',
              padding: '10px 24px',
              borderRadius: 999,
              backgroundColor: accent,
              color: '#052E16',
              fontSize: isVertical ? 28 : 24,
              fontWeight: 800,
              marginBottom: 28,
            }}
          >
            {`BAGIAN ${index + 1}`}
          </div>
          <h1
            style={{
              margin: 0,
              color: '#F8FAFC',
              fontSize: isVertical ? 90 : 84,
              fontWeight: 900,
              lineHeight: 1.06,
              letterSpacing: '-0.03em',
              textShadow: '0 8px 28px rgba(0,0,0,0.45)',
              maxWidth: isVertical ? '100%' : '82%',
            }}
          >
            {scene.headline}
          </h1>
        </div>

        <div style={{display: 'flex', justifyContent: 'center'}}>
          <div
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.82)',
              border: `2px solid ${accent}`,
              borderRadius: 24,
              padding: isVertical ? '26px 36px' : '22px 42px',
              maxWidth: isVertical ? '96%' : '78%',
              textAlign: 'center',
              boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
            }}
          >
            <span
              style={{
                color: '#FFFFFF',
                fontSize: isVertical ? 44 : 38,
                fontWeight: 800,
                lineHeight: 1.25,
              }}
            >
              {activeGroup}
            </span>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const AutoVideo: React.FC<{job: AutoVideoJob}> = ({job}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames, height, width} = useVideoConfig();
  const isVertical = height > width;
  const accent = job.accentColor || '#22C55E';
  const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));

  return (
    <AbsoluteFill style={{backgroundColor: '#0B0F17'}}>
      <Series>
        {job.scenes.map((scene, idx) => (
          <Series.Sequence
            key={`${scene.id}-${idx}`}
            durationInFrames={Math.max(30, Math.round(scene.durationSec * fps))}
          >
            <SceneView scene={scene} index={idx} accent={accent} />
          </Series.Sequence>
        ))}
      </Series>

      {/* Progress Bar */}
      <div
        style={{
          position: 'absolute',
          top: 40,
          left: 60,
          right: 60,
          height: 8,
          borderRadius: 999,
          backgroundColor: 'rgba(255,255,255,0.2)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${progress * 100}%`,
            height: '100%',
            backgroundColor: accent,
          }}
        />
      </div>

      {/* News Source Attribution Badge */}
      {job.sourceName ? (
        <div
          style={{
            position: 'absolute',
            top: isVertical ? 68 : 64,
            right: 60,
            padding: '8px 18px',
            borderRadius: 999,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid rgba(255,255,255,0.22)',
            color: '#E2E8F0',
            fontSize: isVertical ? 24 : 20,
            fontWeight: 600,
            fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
          }}
        >
          {`Sumber: ${job.sourceName}`}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
