/**
 * The "Sign in for multi-language captions" button on YouTube's player, shown
 * while nobody is signed in. It lives in a shadow root so YouTube's styles can't
 * reach it, and is built with DOM calls because YouTube's page enforces Trusted
 * Types.
 */

import { applyUiLanguage, t } from './i18n';

/** The popup's font, under a name of its own so nothing on the page clashes with it. */
const FONT_FAMILY = 'Interline Mono';

/** lucide's log-in icon. */
const ICON_PATHS = ['m10 17 5-5-5-5', 'M15 12H3', 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4'];

/** Space between the button and the player's right edge, or YouTube's buttons there. */
const EDGE_GAP_PX = 8;

const STYLE = `
:host {
  all: initial;
  position: absolute;
  top: 12px;
  /* Spans the player, with the button at its right end: a translation too long
     for a small player is cut short instead of running off the video. */
  left: ${EDGE_GAP_PX}px;
  right: ${EDGE_GAP_PX}px;
  display: flex;
  justify-content: flex-end;
  /* Above the video, the captions and YouTube's overlays (59), whose top row
     spans the player's width and would take the button's clicks; below its
     menus and panels (73 and up). */
  z-index: 60;
  /* Only the button takes clicks, and only while it shows. */
  pointer-events: none;
}

:host-context(.ad-showing) {
  display: none;
}

button {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  height: 28px;
  padding: 0 11px;
  border: 0;
  border-radius: 0;
  background: #2346dd;
  color: #fff;
  font: 400 12px/1 '${FONT_FAMILY}', ui-monospace, 'SF Mono', Menlo, monospace;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;
  transition: opacity 0.25s cubic-bezier(0, 0, 0.2, 1);
}

/* With a monospace font ahead of it, Arabic script shows unjoined: the system font joins it. */
button[dir='rtl'] {
  font-family: system-ui, sans-serif;
}

button:hover {
  background: #1c39bb;
}

button:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

/* Fades out with YouTube's controls while the video plays, and back in with
   them; stays while it has the keyboard's focus. */
:host-context(.ytp-autohide) button:not(:focus-visible) {
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.1s cubic-bezier(0.4, 0, 1, 1);
}

span {
  overflow: hidden;
  line-height: 18px; /* room for the letters that reach below the line */
  text-overflow: ellipsis;
}

svg {
  flex: none;
}

/* The arrow points the way the text runs. */
button[dir='rtl'] svg {
  transform: scaleX(-1);
}
`;

/**
 * Events that must not reach the player: it would pause or play the video on a
 * click, go fullscreen on a double click, or show its own menu.
 */
const PLAYER_EVENTS = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'contextmenu'];
/** Keys that press the button; YouTube would also take Space as play/pause. */
const PRESS_KEYS = new Set(['Enter', ' ']);

/** Builds the button. Show it with `placeSignInButton`. */
export function createSignInButton(onClick: () => void): HTMLElement {
  const host = document.createElement('div');
  host.id = 'interline-sign-in';
  const root = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = STYLE;
  const button = document.createElement('button');
  button.type = 'button';
  applyUiLanguage(button);
  const label = document.createElement('span');
  label.textContent = t('signInButton');
  button.append(logInIcon(), label);
  button.addEventListener('click', onClick);
  root.append(style, button);

  for (const type of PLAYER_EVENTS) host.addEventListener(type, (event) => event.stopPropagation());
  for (const type of ['keydown', 'keyup']) {
    host.addEventListener(type, (event) => {
      if (PRESS_KEYS.has((event as KeyboardEvent).key)) event.stopPropagation();
    });
  }
  return host;
}

/**
 * Puts the button at the top right of the player, left of any buttons YouTube
 * shows there itself (it does in some modes, for example for info cards).
 */
export function placeSignInButton(host: HTMLElement, player: Element): void {
  if (host.parentElement !== player) player.append(host);
  // YouTube hides its top buttons along with its other controls, and the button
  // fades out with them: leave it where it is, or it would come back over them.
  if (player.classList.contains('ytp-autohide')) return;
  const taken = topButtonsWidth(player);
  const right = taken > 0 ? `${taken + EDGE_GAP_PX}px` : '';
  if (host.style.right !== right) host.style.right = right;
}

/** How far in from the player's right edge YouTube's own top buttons reach; 0 while none show. */
function topButtonsWidth(player: Element): number {
  const buttons = player.querySelector('.ytp-chrome-top-buttons');
  if (!buttons) return 0;
  let left = Infinity;
  for (const button of buttons.children) {
    const rect = button.getBoundingClientRect();
    if (rect.width > 0) left = Math.min(left, rect.left);
  }
  return left === Infinity ? 0 : Math.max(0, player.getBoundingClientRect().right - left);
}

let fontAdded = false;

/** Makes the button's font available on the page. Until it loads, the system's monospace font shows. */
export function loadSignInButtonFont(url: string): void {
  if (fontAdded) return;
  fontAdded = true;
  const face = new FontFace(FONT_FAMILY, `url("${url}") format("woff2")`, { weight: '100 800', display: 'swap' });
  document.fonts.add(face);
  face.load().catch(() => {});
}

function logInIcon(): SVGSVGElement {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVG_NS, 'svg');
  const attributes = {
    width: '14',
    height: '14',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  };
  for (const [name, value] of Object.entries(attributes)) svg.setAttribute(name, value);
  for (const d of ICON_PATHS) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
