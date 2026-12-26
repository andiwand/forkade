// Shapes that several things on the screen share.
import type { Built } from './models.ts';

/** Keeps what was built last, by name. Don't change or dispose what comes out of it. */
export class Shelf {
  private kept = new Map<string, Built>();
  private most: number;
  constructor(most: number) {
    this.most = most;
  }

  get(key: string, make: () => Built): Built {
    const m = this.kept.get(key) ?? make();
    // The newest are at the end. What is dropped here and still in use is loaded again when it is drawn.
    this.kept.delete(key);
    this.kept.set(key, m);
    if (this.kept.size > this.most) this.drop(this.kept.keys().next().value!);
    return m;
  }
  clear() {
    for (const key of [...this.kept.keys()]) this.drop(key);
  }
  private drop(key: string) {
    for (const p of this.kept.get(key)!) p.geometry.dispose();
    this.kept.delete(key);
  }
}
