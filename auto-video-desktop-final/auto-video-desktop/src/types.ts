export type VideoFormat = '9:16' | '16:9';

export interface AutoScene {
  id: number;
  narration: string;
  headline: string;
  visualQuery: string;
  durationSec: number;
  audioFile?: string; // relative path inside public/ e.g. "generated/scene-0.mp3"
  mediaFile?: string; // relative path inside public/ e.g. "generated/scene-0.jpg"
  mediaType?: 'image' | 'video' | 'none';
}

export interface AutoVideoJob {
  title: string;
  format: VideoFormat;
  fps: number;
  accentColor: string;
  sourceName?: string;
  scenes: AutoScene[];
}
