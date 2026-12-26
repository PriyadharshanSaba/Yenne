/** Remembers small things on this device. Private browsing may refuse, which is fine. */
export class BrowserStorage {
  constructor(prefix) { this.prefix = prefix; }
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(this.prefix + key)) ?? fallback; } catch { return fallback; } }
  set(key, value) { try { localStorage.setItem(this.prefix + key, JSON.stringify(value)); } catch { /* not kept */ } }
}
