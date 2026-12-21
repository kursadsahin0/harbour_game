/** Plain 2D point in either screen (canvas) or world units. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Axis-aligned rectangle; `x`/`y` are the top-left corner. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Result of classifying a pointer press: a short press or a pan. */
export type GestureKind = 'tap' | 'drag';
