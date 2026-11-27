import type { Enemy } from "./Enemy";

export interface IEnemyBehavior {
  onClick(enemy: Enemy): void;
}

export class EnemyBehavior implements IEnemyBehavior {
  constructor(
    private shouldKill: (enemy: Enemy) => boolean,
    private onKilledCallback: (enemy: Enemy) => void,
    private onWrongColorClick?: (enemy: Enemy) => void,
    private onHitCallback?: (enemy: Enemy) => void
  ) {}

  onClick = (enemy: Enemy) => {
    if (!this.shouldKill(enemy)) {
      this.onWrongColorClick?.(enemy);
      return;
    }

    // `hit()` returns true when this click defeated the slime; tough slimes
    // survive the first hit.
    if (enemy.hit()) {
      this.onKilledCallback(enemy);
    } else {
      this.onHitCallback?.(enemy);
    }
  };
}
