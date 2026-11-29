import { Howl, Howler } from "howler";
import {
  getPreferences,
  getSettings,
  resetSettings,
  savePreferences,
  saveSettings,
} from "../storage";
import { toneDataUri } from "../utils/synth";

const synth = (options: Parameters<typeof toneDataUri>[0]) =>
  new Howl({ src: [toneDataUri(options)], format: ["wav"] });

export class SoundManager {
  private bgSound: Howl;
  private killSound: Howl;
  private winSound: Howl;
  private loseSound: Howl;
  private wrongSound: Howl;
  private hitSound: Howl;
  private tickSound: Howl;
  private muted: boolean;
  private volume: number;
  private musicOn: boolean;
  private bgWanted = false;

  constructor() {
    this.bgSound = new Howl({
      src: ["assets/sounds/bg.mp3"],
      loop: true,
      volume: 0.5,
    });
    this.killSound = new Howl({ src: ["assets/sounds/kill.mp3"] });
    this.winSound = new Howl({ src: ["assets/sounds/win.mp3"] });
    this.loseSound = new Howl({ src: ["assets/sounds/lose.mp3"] });

    this.wrongSound = synth({ from: 240, to: 110, durationMs: 220, wave: "square", volume: 0.3 });
    this.hitSound = synth({ from: 520, to: 260, durationMs: 110, wave: "saw", volume: 0.3 });
    this.tickSound = synth({ from: 900, to: 900, durationMs: 70, wave: "sine", volume: 0.35 });

    // Restore what the player chose last time.
    const settings = getSettings();
    this.muted = settings.muted;
    this.volume = settings.volume;
    Howler.mute(this.muted);
    Howler.volume(this.volume);
    this.musicOn = getPreferences().music;
  }

  public playBg = () => {
    this.bgWanted = true;
    if (!this.musicOn) return;

    if (this.killSound.playing()) this.killSound.stop();
    if (this.winSound.playing()) this.winSound.stop();
    if (this.loseSound.playing()) this.loseSound.stop();

    if (!this.bgSound.playing()) this.bgSound.play();
  };

  public stopBg = () => {
    this.bgWanted = false;
    this.bgSound.stop();
  };

  public pauseBg = () => {
    this.bgWanted = false;
    this.bgSound.pause();
  };

  public playKill = () => {
    this.killSound.play();
  };

  public playWin = () => {
    this.winSound.play();
  };

  public playLose = () => {
    this.loseSound.play();
  };

  public playWrong = () => {
    this.wrongSound.play();
  };

  public playHit = () => {
    this.hitSound.play();
  };

  public playTick = () => {
    this.tickSound.play();
  };

  public toggleMute = () => {
    this.muted = !this.muted;
    Howler.mute(this.muted);
    saveSettings({ muted: this.muted });

    return this.muted;
  };

  public setVolume = (volume: number) => {
    this.volume = Math.min(Math.max(volume, 0), 1);
    Howler.volume(this.volume);
    saveSettings({ volume: this.volume });
  };

  /** Switches only the background music; the sound effects stay on. */
  public setMusic = (on: boolean) => {
    this.musicOn = on;
    savePreferences({ music: on });

    if (!on) this.bgSound.pause();
    else if (this.bgWanted && !this.bgSound.playing()) this.bgSound.play();
  };

  public isMusicOn = () => this.musicOn;

  /** Back to the default volume / mute / music; returns what is now set. */
  public resetAudio = () => {
    const { settings, preferences } = resetSettings();
    this.muted = settings.muted;
    this.volume = settings.volume;
    Howler.mute(this.muted);
    Howler.volume(this.volume);
    this.setMusic(preferences.music);
  };

  public isMuted = () => this.muted;

  public getVolume = () => this.volume;
}
