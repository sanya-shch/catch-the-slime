// Headless stand-ins for the parts of PixiJS the game uses, so the game logic can
// run in a plain browser page without WebGL. Only behaviour the tests rely on is
// implemented. The test bundle maps "pixi.js" to this file (see tests/run.mjs).

export class Texture {
  source = { scaleMode: "linear" };
  label?: string;
  static from(_name: string) {
    return new Texture();
  }
}

export class Spritesheet {
  textures: Record<string, Texture> = {};
}

export class Ticker {
  fns: Array<(ticker: Ticker) => void> = [];
  deltaMS = 0;

  add(fn: (ticker: Ticker) => void) {
    this.fns.push(fn);
    return this;
  }

  remove(fn: (ticker: Ticker) => void) {
    this.fns = this.fns.filter((existing) => existing !== fn);
    return this;
  }

  /** Test helper: advance time by `ms` and run every registered callback once. */
  tick(ms: number) {
    this.deltaMS = ms;
    for (const fn of [...this.fns]) fn(this);
  }
}

export class Container {
  children: Container[] = [];
  parent: Container | null = null;
  x = 0;
  y = 0;
  zIndex = 0;
  alpha = 1;
  tint = 0xffffff;
  visible = true;
  scale: any = 1;
  eventMode = "auto";
  cursor = "auto";
  sortableChildren = false;
  destroyed = false;
  handlers: Record<string, (...args: any[]) => void> = {};

  addChild<T extends Container>(child: T): T {
    if (child.parent) child.parent.removeChild(child);
    this.children.push(child);
    child.parent = this;
    return child;
  }

  addChildAt<T extends Container>(child: T, _index: number): T {
    return this.addChild(child);
  }

  removeChild<T extends Container>(child: T): T {
    this.children = this.children.filter((existing) => existing !== child);
    if (child.parent === this) child.parent = null;
    return child;
  }

  on(event: string, handler: (...args: any[]) => void) {
    this.handlers[event] = handler;
    return this;
  }

  removeAllListeners() {
    this.handlers = {};
    return this;
  }

  destroy() {
    this.destroyed = true;
  }
}

export class Rectangle {
  constructor(
    public x = 0,
    public y = 0,
    public width = 0,
    public height = 0
  ) {}
}

export class Sprite extends Container {
  hitArea: unknown = null;

  constructor(public texture?: any) {
    super();
  }
}

export class Graphics extends Container {
  circle(..._args: number[]) {
    return this;
  }
  ellipse(..._args: number[]) {
    return this;
  }
  fill(_style: unknown) {
    return this;
  }
}

export class Text extends Container {
  text: string;
  anchor = { set(_value: number) {} };

  constructor(options: { text: string; style?: unknown }) {
    super();
    this.text = options.text;
  }
}

export class AnimatedSprite extends Sprite {
  playing = false;
  loop = true;
  animationSpeed = 1;
  onComplete?: () => void;
  /** Frame index passed to the last gotoAndPlay() call. */
  startFrame?: number;
  textures: Texture[];

  constructor(textures: Texture[]) {
    super();
    this.textures = textures;
  }

  play() {
    this.playing = true;
  }

  stop() {
    this.playing = false;
  }

  gotoAndPlay(frame: number) {
    this.playing = true;
    this.startFrame = frame;
  }
}

export class Application {
  stage = new Container();
  ticker = new Ticker();
  screen = { width: 800, height: 600 };

  async init(_options?: unknown) {}
}

export const Assets = {
  add(_asset: unknown) {},
  async load<T = any>(_alias: string): Promise<T> {
    throw new Error("Assets.load() is not mocked in this test");
  },
};
