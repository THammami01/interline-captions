/**
 * YouTube's "json3" caption format: what the player downloads from
 * /api/timedtext?fmt=json3 and renders into its caption box.
 *
 * Two shapes show up in practice:
 * - Uploaded captions: one event per caption, a single seg with the whole text.
 * - Auto-generated (ASR) captions: a window event (`id`), then one event per
 *   line whose segs are single words timed with `tOffsetMs`, separated by
 *   `aAppend` events that add the newline for YouTube's two-row roll-up.
 */
export interface Json3Seg {
  utf8?: string;
  /** Offset from the event's tStartMs at which this seg appears. */
  tOffsetMs?: number;
  pPenId?: number;
  acAsrConf?: number;
}

export interface Json3Event {
  tStartMs: number;
  dDurationMs?: number;
  /** Set on window-definition events. */
  id?: number;
  /** Window this event is drawn into (a window-definition event's id). */
  wWinId?: number;
  /** 1 when the event appends to the window instead of replacing it. */
  aAppend?: number;
  wpWinPosId?: number;
  wsWinStyleId?: number;
  segs?: Json3Seg[];
}

export interface Json3WindowPosition {
  /** Anchor point, 0-8 left to right, top to bottom (6 = bottom left, 7 = bottom centre). */
  apPoint?: number;
  /** Horizontal anchor position, 0-100 (% of the video width). */
  ahHorPos?: number;
  /** Vertical anchor position, 0-100 (% of the video height). */
  avVerPos?: number;
  rcRows?: number;
  ccCols?: number;
}

export interface Json3WindowStyle {
  /** Text justification: 0 left, 1 right, 2 centre. */
  juJustifCode?: number;
  /**
   * How the player draws the window: 0 shows only the current caption, sized
   * to fit; 1 lays out all of the window's captions in advance; 2 rolls lines
   * up (auto-generated captions). Unset, the player picks from the window's contents.
   */
  mhModeHint?: number;
  sdScrollDir?: number;
}

export interface Json3 {
  wireMagic?: string;
  pens?: Record<string, unknown>[];
  wsWinStyles?: Json3WindowStyle[];
  wpWinPositions?: Json3WindowPosition[];
  events: Json3Event[];
}

export function isJson3(value: unknown): value is Json3 {
  return typeof value === 'object' && value !== null && Array.isArray((value as Json3).events);
}

export type TextEvent = Json3Event & { segs: Json3Seg[] };

/** Text-bearing events: skips window definitions and the roll-up newline appends. */
export function textEvents(track: Json3): TextEvent[] {
  return track.events.filter((e): e is TextEvent => !e.aAppend && !!e.segs && e.segs.length > 0);
}

export function eventEnd(event: Json3Event): number {
  return event.tStartMs + (event.dDurationMs ?? 0);
}
