/**
 * ui/views/not-found.js — an address Zelos has no page for.
 *
 * It used to be one of two things, both wrong (TT-4072): an unknown path was
 * the server's bare text "Not found", with no app around it and nothing to
 * click; an unknown hash quietly showed Now, as if the link had worked. Now
 * both land here, inside the app's own frame — rail and tab bar included — with
 * a heading that says what happened and one plain way back.
 *
 * The heading is focusable (tabindex -1) so the shell can move focus to it on
 * arrival: the first thing a screen reader hears is what went wrong, and the
 * next Tab is the way home.
 */

import { el, meander } from '../lib/dom.js';

export const NOT_FOUND_TITLE = 'Page not found';
export const NOT_FOUND_HEADING_ID = 'not-found-title';

export function renderNotFound() {
  return el('div', { class: 'view view-missing' }, [
    el('div', { class: 'empty' }, [
      meander({ class: 'empty-rule' }),
      el('h1', { class: 'empty-title', id: NOT_FOUND_HEADING_ID, tabindex: '-1', text: NOT_FOUND_TITLE }),
      el('p', {
        class: 'empty-detail',
        text: 'Zelos has no page at this address. It may be an old bookmark or a mistyped link. Nothing on your board has changed.',
      }),
      // A full address, not a hash: from an unknown PATH a bare "#/now" would
      // keep the unknown path and land right back here.
      el('a', { class: 'btn solid', href: '/#/now', text: 'Go to Now' }),
    ]),
  ]);
}
