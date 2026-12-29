/** Forkade as an app, with an icon of its own and without the bar of the browser. */
interface Offer extends Event {
  prompt(): Promise<unknown>;
}
class Install {
  private offer = $state.raw<Offer | null>(null);
  /** It runs as an app already. */
  private inside = $state(matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!(navigator as { standalone?: boolean }).standalone);
  /** Apple has no question for it, so one has to do it by hand. An iPad says that it is a Mac. */
  private readonly apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  /** ask: the browser asks. hand: one does it in the menu of the browser. null: there already, or not possible. */
  readonly how = $derived<'ask' | 'hand' | null>(this.inside ? null : this.offer ? 'ask' : this.apple ? 'hand' : null);
  constructor() {
    addEventListener('beforeinstallprompt', (e) => {
      // Not at once, but when somebody wants it.
      e.preventDefault();
      this.offer = e as Offer;
    });
    addEventListener('appinstalled', () => {
      this.offer = null;
      this.inside = true;
    });
  }
  async ask() {
    const { offer } = this;
    // It can be used only once. The browser sends another one when it may ask again.
    this.offer = null;
    await offer?.prompt().catch(() => undefined);
  }
}
export const install = new Install();
