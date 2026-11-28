// Headless stand-in for Howler.js: no audio, but it remembers what was asked.

export class Howl {
  static created: Howl[] = [];
  options: any;
  isPlaying = false;
  playCount = 0;

  constructor(options: any) {
    this.options = options;
    Howl.created.push(this);
  }

  play() {
    this.isPlaying = true;
    this.playCount++;
    return this.playCount;
  }

  stop() {
    this.isPlaying = false;
    return this;
  }

  pause() {
    this.isPlaying = false;
    return this;
  }

  playing() {
    return this.isPlaying;
  }
}

export const Howler = {
  muted: false,
  masterVolume: 1,
  mute(value: boolean) {
    this.muted = value;
  },
  volume(value: number) {
    this.masterVolume = value;
  },
};
