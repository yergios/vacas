/**
 * The page's own Ctrl shortcuts, Ctrl+K to the search box (UI-16) and Ctrl+G to Find date
 * (UI-25): each takes the browser's own shortcut for that letter while the focus is on the
 * page, and one rule for both says when.
 */

const MAC = navigator.userAgent.includes("Mac");

/** The shortcut as the reader's machine names it: the handler takes either modifier, but
 * telling a Mac user to press Ctrl would just be wrong, and Ctrl is a different habit on a
 * Mac entirely. */
export function shortcutLabel(letter: string): string {
  return MAC ? `⌘${letter.toUpperCase()}` : `Ctrl ${letter.toUpperCase()}`;
}

/** Whether a key down is Ctrl or ⌘ with `letter`, to be taken from the browser. */
export function isPageShortcut(event: KeyboardEvent, letter: string): boolean {
  // Lower-cased because Caps Lock makes it upper case, and bailing on that would leave the
  // browser's own shortcut to take it instead. Shift held is the browser's other shortcut on
  // that letter, find previous on G and Firefox's web console on K, and is left to it
  // (docs/decisions/0044); Alt held is another character on many layouts, and another
  // shortcut.
  if (event.key.toLowerCase() !== letter || !(event.ctrlKey || event.metaKey)) return false;
  if (event.shiftKey || event.altKey) return false;
  // A dialog owns the keyboard while it's up. Yanking the focus out of a half-filled form, to
  // a field the user can't even see behind it, is worse than the shortcut simply not firing.
  // Asked of the page rather than of a prop, so a dialog a page adds later cannot be forgotten
  // here: every dialog is an AppModal, which marks itself this way.
  return !document.querySelector('[aria-modal="true"]');
}
