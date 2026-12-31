// Looking around with the head only: the view turns, and where one faces, aims and steers stays as it is.

const LOW = -1.35;
const HIGH = 1.2;
/** So many milliseconds after one has looked around from a car, the view goes back to the road. */
const STAYS = 1500;

export class Glance {
  yaw = 0;
  pitch = 0;
  private at = -Infinity;

  /** base: how far up the view is without it. */
  turn(yaw: number, pitch: number, base: number, now: number) {
    if (!yaw && !pitch) return;
    this.at = now;
    this.yaw += yaw;
    this.pitch = Math.max(LOW - base, Math.min(HIGH - base, this.pitch + pitch));
  }

  /** Once a frame. holds: it stays for as long as one likes. rides: it stays for a moment. */
  settle(dt: number, now: number, holds: boolean, rides: boolean) {
    if (!this.away || holds || (rides && now - this.at < STAYS)) return;
    const k = Math.exp(-dt * (rides ? 4 : 10));
    // The short way back, however often one has turned around.
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)) * k;
    this.pitch *= k;
    if (Math.hypot(this.yaw, this.pitch) < 0.002) this.clear();
  }

  /** Where one looks up or down, from there. That may have changed since: a plane pulls up its nose. */
  from(base: number): number {
    return this.away ? Math.max(LOW, Math.min(HIGH, base + this.pitch)) : base;
  }

  clear() {
    this.yaw = this.pitch = 0;
  }
  get away(): boolean {
    return this.yaw !== 0 || this.pitch !== 0;
  }
}
