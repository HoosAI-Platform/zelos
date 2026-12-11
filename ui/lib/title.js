/**
 * ui/lib/title.js — the window title.
 *
 * The desktop window and a browser tab both show document.title. It said
 * "Zelos" on every view, so a window switcher, a screen reader announcing the
 * window, and a row of tabs could not tell Now from Settings (TT-4071). The
 * title names the screen first and the app second, the way an app with more
 * than one place in it is expected to.
 */

export const APP_TITLE = 'Zelos';

/** "Now" -> "Now · Zelos"; nothing to name -> "Zelos". */
export function pageTitle(name) {
  return name ? `${name} · ${APP_TITLE}` : APP_TITLE;
}
