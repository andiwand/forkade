/** Settings of this browser. Some browsers refuse to keep anything: then it lasts until the page is closed. */
export function saved(key: string): string | null {
  try {
    return localStorage.getItem('forkade.' + key);
  } catch {
    return null;
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem('forkade.' + key, value);
  } catch {
    // Nothing to do about it.
  }
}
