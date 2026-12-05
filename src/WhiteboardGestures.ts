export interface Point2D {
  x: number;
  y: number;
}

export const MAX_PAGES_PER_ROW = 12;
export const ROW_GAP = 140;

/**
 * Menghitung posisi (x, y) tiap lembar kerja dengan batas maksimal 12 lembar per baris.
 * - pageIdx === -1 adalah Lembar Cover (berada di sebelah kiri Lembar 1).
 * - pageIdx >= 0 otomatis turun ke baris bawah setelah 12 lembar.
 */
export function getPageOrigin(
  pageIdx: number,
  paperW: number,
  paperH: number,
  pageGap: number,
  gridSize: number
): Point2D {
  const colStride = Math.ceil((paperW + pageGap) / gridSize) * gridSize;
  const rowStride = Math.ceil((paperH + ROW_GAP) / gridSize) * gridSize;

  if (pageIdx < 0) {
    return { x: -colStride, y: 0 };
  }

  const col = pageIdx % MAX_PAGES_PER_ROW;
  const row = Math.floor(pageIdx / MAX_PAGES_PER_ROW);
  return {
    x: col * colStride,
    y: row * rowStride,
  };
}

/**
 * Menentukan halaman mana yang paling dekat dengan titik (x, y) di kanvas.
 */
export function getPageIndexAtPoint(
  x: number,
  y: number,
  paperW: number,
  paperH: number,
  pageGap: number,
  gridSize: number,
  pageCount: number,
  includeCover: boolean
): number {
  const colStride = Math.ceil((paperW + pageGap) / gridSize) * gridSize;
  const rowStride = Math.ceil((paperH + ROW_GAP) / gridSize) * gridSize;

  if (includeCover && x < -pageGap / 2 && y < paperH + ROW_GAP / 2) {
    return -1;
  }

  const col = Math.max(
    0,
    Math.min(MAX_PAGES_PER_ROW - 1, Math.floor((x + pageGap / 2) / colStride))
  );
  const row = Math.max(0, Math.floor((y + ROW_GAP / 2) / rowStride));
  const idx = row * MAX_PAGES_PER_ROW + col;
  return Math.max(0, Math.min(pageCount - 1, idx));
}

/**
 * Mengubah array titik coretan menjadi kurva SVG halus (Quadratic Bezier)
 * agar tulisan & sketsa Apple Pencil terasa mulus seperti Apple Freeform.
 */
export function pointsToSmoothSvgPath(points: Point2D[]): string {
  if (!points || points.length === 0) return "";
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${(
      points[0].x + 0.1
    ).toFixed(1)} ${(points[0].y + 0.1).toFixed(1)}`;
  }
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(
      1
    )} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(
      1
    )} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

/**
 * Snap ujung garis lurus ke sudut 0° / 45° / 90° untuk sketsa dinding & ukuran eksisting.
 */
export function snapStraightLinePoint(
  start: Point2D,
  current: Point2D,
  angleStepDeg = 15
): Point2D {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 4) return current;

  const angleRad = Math.atan2(dy, dx);
  const stepRad = (angleStepDeg * Math.PI) / 180;
  const snappedRad = Math.round(angleRad / stepRad) * stepRad;

  return {
    x: Math.round((start.x + Math.cos(snappedRad) * dist) * 10) / 10,
    y: Math.round((start.y + Math.sin(snappedRad) * dist) * 10) / 10,
  };
}

/**
 * State tracker untuk Multi-Touch Gesture bawaan iPad:
 * - Pinch-to-Zoom (2 jari) berpusat tepat di titik tengah antar jari
 * - 2-Finger Pan (geser kanvas sambil zoom)
 * - 2-Finger Tap = Undo
 * - 3-Finger Tap = Redo
 */
export interface MultiTouchState {
  activeTouches: Map<number, Point2D>;
  maxTouchCount: number;
  gestureStartTime: number;
  movedSignificantly: boolean;
  initialPinchDist: number;
  initialMidpoint: Point2D;
  initialPan: Point2D;
  initialZoom: number;
}

export function createInitialMultiTouchState(): MultiTouchState {
  return {
    activeTouches: new Map(),
    maxTouchCount: 0,
    gestureStartTime: 0,
    movedSignificantly: false,
    initialPinchDist: 0,
    initialMidpoint: { x: 0, y: 0 },
    initialPan: { x: 0, y: 0 },
    initialZoom: 1,
  };
}

export function getTouchDistance(a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function getTouchMidpoint(a: Point2D, b: Point2D): Point2D {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

/**
 * Menghitung pan & zoom baru saat pengguna melakukan Pinch-to-Zoom + 2-Finger Pan
 * agar titik di antara 2 jari tetap terkunci di layar (tidak melompat).
 */
export function computePinchZoomTransform(
  state: MultiTouchState,
  currentMid: Point2D,
  currentDist: number,
  viewportLeft: number,
  viewportTop: number,
  minZoom = 0.1,
  maxZoom = 2.5
): { pan: Point2D; zoom: number } {
  const scaleRatio =
    state.initialPinchDist > 10 ? currentDist / state.initialPinchDist : 1;
  const nextZoom = Math.min(
    maxZoom,
    Math.max(minZoom, Number((state.initialZoom * scaleRatio).toFixed(3)))
  );

  const initLocalX = state.initialMidpoint.x - viewportLeft;
  const initLocalY = state.initialMidpoint.y - viewportTop;
  const curLocalX = currentMid.x - viewportLeft;
  const curLocalY = currentMid.y - viewportTop;

  const worldX = (initLocalX - state.initialPan.x) / state.initialZoom;
  const worldY = (initLocalY - state.initialPan.y) / state.initialZoom;

  return {
    zoom: nextZoom,
    pan: {
      x: Math.round(curLocalX - worldX * nextZoom),
      y: Math.round(curLocalY - worldY * nextZoom),
    },
  };
}
