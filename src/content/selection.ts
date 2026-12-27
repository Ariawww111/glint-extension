import { isValidCapture } from '../core/capture';

export interface SelectionRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SelectionSnapshot {
  text: string;
  rect: SelectionRect;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface OverlayPosition {
  left: number;
  top: number;
}

const BUTTON_WIDTH = 92;
const BUTTON_HEIGHT = 34;
const VIEWPORT_MARGIN = 8;
const OFFSET_Y = 8;

export function readSelectionSnapshot(win: Window = window): SelectionSnapshot | null {
  const selection = win.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }

  const text = selection.toString();
  if (!isValidCapture(text)) {
    return null;
  }

  const range = selection.getRangeAt(0);
  let rect: DOMRect | undefined = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    const rects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 0 || r.height > 0,
    );
    rect = rects[rects.length - 1];
  }

  if (!rect || (rect.width === 0 && rect.height === 0)) {
    return null;
  }

  return {
    text,
    rect: {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    },
  };
}

export function computeButtonPosition(
  rect: SelectionRect,
  viewport: ViewportSize,
): OverlayPosition {
  const maxLeft = Math.max(VIEWPORT_MARGIN, viewport.width - BUTTON_WIDTH - VIEWPORT_MARGIN);
  const rawLeft = rect.right - BUTTON_WIDTH / 2;
  const left = Math.min(Math.max(VIEWPORT_MARGIN, rawLeft), maxLeft);

  const preferredTop = rect.bottom + OFFSET_Y;
  const maxTop = Math.max(VIEWPORT_MARGIN, viewport.height - BUTTON_HEIGHT - VIEWPORT_MARGIN);
  let top = preferredTop;
  if (preferredTop > maxTop) {
    const aboveTop = rect.top - BUTTON_HEIGHT - OFFSET_Y;
    top = aboveTop >= VIEWPORT_MARGIN ? aboveTop : maxTop;
  }
  top = Math.max(VIEWPORT_MARGIN, top);

  return {
    left: Math.round(left),
    top: Math.round(top),
  };
}
