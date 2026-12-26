// What this phone calls its settings, for telling people how to switch things back on.
const UA = navigator.userAgent;
const isApple = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const browser = /CriOS/.test(UA) ? "Chrome" : /FxiOS/.test(UA) ? "Firefox" : /EdgiOS/.test(UA) ? "Edge" : "Safari Websites";

export const HOW_TO_ALLOW = {
  location: isApple ? `Open Settings, Privacy & Security, Location Services. Turn it on, then set ${browser} to While Using. Come back and reload this page.`
    : "Turn on Location in your phone's quick settings. Then tap the icon beside the web address, open Permissions and allow Location.",
  motion: isApple ? "Close this tab, open the page again and tap Allow when asked for motion."
    : "Tap the icon beside the web address, open Permissions and allow Motion sensors. Then reload this page.",
};

let lock = null;
export async function stayAwake() { try { lock = await navigator.wakeLock?.request("screen"); } catch { /* optional */ } }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && lock) stayAwake(); });
