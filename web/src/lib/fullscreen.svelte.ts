/** The whole screen for the game. With the Esc key for us where the browser allows it, so it still opens the menu. */
class Fullscreen {
  on = $state(false);
  /** Not for the installed app on a phone, which has no bar of the browser to begin with. */
  readonly can = document.fullscreenEnabled && !matchMedia('(display-mode: fullscreen)').matches;
  constructor() {
    document.addEventListener('fullscreenchange', () => (this.on = !!document.fullscreenElement));
  }
  async toggle() {
    const keys = (navigator as { keyboard?: { lock?(k: string[]): Promise<void>; unlock?(): void } }).keyboard;
    try {
      if (document.fullscreenElement) {
        keys?.unlock?.();
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        await keys?.lock?.(['Escape']);
        // A phone turns to the wide side, where it can.
        if (matchMedia('(pointer: coarse)').matches) await (screen.orientation as { lock?(o: string): Promise<void> }).lock?.('landscape');
      }
    } catch {
      // The browser doesn't want to: then it stays as it is.
    }
  }
}
export const fullscreen = new Fullscreen();
