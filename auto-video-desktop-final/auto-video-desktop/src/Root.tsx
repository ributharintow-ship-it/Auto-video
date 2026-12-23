import React from 'react';
import {Composition} from 'remotion';
import {AutoVideo} from './components/AutoVideo';
import defaultJob from './data/job.json';
import {AutoVideoJob} from './types';

const calcFrames = (job: AutoVideoJob) => {
  const fps = job.fps || 30;
  const totalSec = job.scenes.reduce((sum, s) => sum + Math.max(1.5, s.durationSec), 0);
  return Math.max(30, Math.round(totalSec * fps));
};

const initialJob = defaultJob as AutoVideoJob;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="ShortAuto"
      component={AutoVideo}
      width={1080}
      height={1920}
      fps={initialJob.fps || 30}
      durationInFrames={calcFrames(initialJob)}
      defaultProps={{job: {...initialJob, format: '9:16'}}}
      calculateMetadata={({props}) => ({
        fps: props.job.fps || 30,
        durationInFrames: calcFrames(props.job),
      })}
    />
    <Composition
      id="YouTubeAuto"
      component={AutoVideo}
      width={1920}
      height={1080}
      fps={initialJob.fps || 30}
      durationInFrames={calcFrames(initialJob)}
      defaultProps={{job: {...initialJob, format: '16:9'}}}
      calculateMetadata={({props}) => ({
        fps: props.job.fps || 30,
        durationInFrames: calcFrames(props.job),
      })}
    />
  </>
);
