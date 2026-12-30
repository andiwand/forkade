// One's own weapon answers at the press of the button, and not when the server has heard of it. The rules for when it strikes are the ones
// of the server (Room.act), so the browser knows them beforehand. What was hit only the server says.
import { STEP, TICK } from '../../../shared/physics.ts';
import { BTN, type Blow } from '../../../shared/protocol.ts';

/** After so many steps nobody waits for the server any more: it has seen it otherwise. */
const FORGET = 90;
/** So many steps before and after a weapon is ready nobody can be sure of it, since the steps don't come evenly. */
const CLOSE = 3;

export class Blows {
  /** How far something is drawn back, 0 to 1, or null when only the server knows. */
  draw: number | null = null;
  private was = 0;
  /** So many steps the button has been up, and how many until the weapon is ready again. */
  private up = 9;
  private wait = 0;
  private now = 0;
  /** How long it takes until the next one, and whether the last one was not sure. */
  private every = 0;
  private doubt = false;
  /** The strikes that the server has not told about yet, by their steps. */
  private early: number[] = [];
  private known = false;

  /** One step of the own character. true: it strikes. */
  step(buttons: number, blow: Blow | null | undefined, ammo: number | null): boolean {
    this.now++;
    this.wait = Math.max(0, this.wait - 1);
    while (this.early[0] !== undefined && this.now - this.early[0] > FORGET) this.early.shift();
    const down = !!(buttons & BTN.primary);
    const pressed = down && !(this.was & BTN.primary);
    // The server looks at two steps at once, so it may miss a button that was up for a very short time.
    const sure = this.up > 2;
    this.up = down ? 0 : this.up + 1;
    this.was = buttons;
    if (!blow) {
      this.draw = null;
      return false;
    }
    const [every, how, auto] = blow;
    const left = ammo === null || ammo > (how === 'bow' ? 0 : this.early.length);
    if (how === 'bow' || how === 'throw') {
      const drawn = this.draw ?? 0;
      // Who holds the button since before they had it in the hand draws it as well.
      if (down && left) this.draw = Math.min(1, drawn + STEP / every);
      else this.draw = 0;
      return !down && drawn > 0 && how === 'throw' && this.strike(0);
    }
    this.draw = null;
    if (!left || !(pressed || (auto && down))) return false;
    let ticks = 0;
    for (let cool = every; cool > 0; ticks++) cool = Math.max(0, cool - TICK);
    const next = ticks * 2 + (auto ? 0 : CLOSE);
    this.every = next;
    if (this.wait > 0 || (pressed && !sure)) {
      // It may strike or not: the server says it, as before. Until then nobody knows when the next one is due.
      if (pressed && (this.doubt || this.wait <= CLOSE * 2)) [this.wait, this.doubt] = [next, true];
      return false;
    }
    this.doubt = false;
    return this.strike(next);
  }
  private strike(wait: number): boolean {
    this.wait = wait;
    this.early.push(this.now);
    return true;
  }

  /** The server tells of an own strike, so many steps ago. true: it was shown already. */
  told(ago: number): boolean {
    this.known = this.early.shift() !== undefined;
    if (!this.known) [this.wait, this.doubt] = [Math.max(0, this.every - ago), false];
    return this.known;
  }
  /** The sound to it comes right after. */
  heard(): boolean {
    return this.known;
  }
}
