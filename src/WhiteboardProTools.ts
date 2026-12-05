import { getPageOrigin, getPageIndexAtPoint } from "./WhiteboardGestures";

export interface CustomRoomBoard {
  id: string;
  label: string;
}

export interface HistorySnapshot {
  type: "add" | "delete" | "update";
  itemId: string;
  before?: any;
  after?: any;
}

/**
 * Hitung perubahan koordinat (x, y) seluruh item saat halaman `fromIdx`
 * di-drag dan dipindahkan ke posisi `toIdx`.
 */
export function computePageReorderUpdates(
  items: any[],
  fromIdx: number,
  toIdx: number,
  paperW: number,
  paperH: number,
  pageGap: number,
  gridSize: number,
  pageCount: number,
  includeCover: boolean
): { id: string; x: number; y: number }[] {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return [];

  // Susun urutan indeks halaman baru: newOrder[newPos] = oldPos
  const order: number[] = [];
  for (let i = 0; i < pageCount; i++) order.push(i);
  const [moved] = order.splice(fromIdx, 1);
  order.splice(toIdx, 0, moved);

  // Peta dari posisi lama -> posisi baru
  const oldToNew: { [oldIdx: number]: number } = {};
  order.forEach((oldIdx, newIdx) => {
    oldToNew[oldIdx] = newIdx;
  });

  const updates: { id: string; x: number; y: number }[] = [];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.type === "stroke") continue;
    const cx = it.x + (it.width || 200) / 2;
    const cy = it.y + (it.height || 140) / 2;
    const oldPageIdx = getPageIndexAtPoint(
      cx,
      cy,
      paperW,
      paperH,
      pageGap,
      gridSize,
      pageCount,
      includeCover
    );
    if (oldPageIdx < 0) continue; // Item di Cover tidak ikut bergeser

    const newPageIdx = oldToNew[oldPageIdx];
    if (newPageIdx === undefined || newPageIdx === oldPageIdx) continue;

    const oldOrigin = getPageOrigin(oldPageIdx, paperW, paperH, pageGap, gridSize);
    const newOrigin = getPageOrigin(newPageIdx, paperW, paperH, pageGap, gridSize);

    updates.push({
      id: it.id,
      x: Math.round(it.x - oldOrigin.x + newOrigin.x),
      y: Math.round(it.y - oldOrigin.y + newOrigin.y),
    });
  }

  return updates;
}

/**
 * Susun ulang peta nama ruangan per halaman (`pageTitles`) saat urutan halaman digeser.
 */
export function reorderPageTitles(
  pageTitles: { [idx: number]: string },
  fromIdx: number,
  toIdx: number,
  pageCount: number
): { [idx: number]: string } {
  const arr: string[] = [];
  for (let i = 0; i < pageCount; i++) {
    arr.push(pageTitles[i] || "");
  }
  const [moved] = arr.splice(fromIdx, 1);
  arr.splice(toIdx, 0, moved);

  const nextMap: { [idx: number]: string } = {};
  arr.forEach((title, idx) => {
    if (title) nextMap[idx] = title;
  });
  return nextMap;
}

/**
 * Ambil semua ID item yang termasuk dalam satu grup bersama item yang diklik.
 */
export function expandGroupSelection(
  clickedItem: any,
  allItems: any[]
): string[] {
  if (clickedItem.groupId) {
    return allItems
      .filter((it) => it.groupId === clickedItem.groupId)
      .map((it) => it.id);
  }
  return [clickedItem.id];
}
