import React, { useState, useEffect, useRef } from "react";
import {
  MousePointer,
  Move,
  Pencil,
  Eraser,
  StickyNote,
  Image as ImageIcon,
  Upload,
  Type,
  Square,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
  Grid,
  LayoutGrid,
  Printer,
  Eye,
  EyeOff,
  X,
  Plus,
  Minus,
  Crop,
  RotateCcw,
  FileText,
  FileUp,
  Edit2,
  Layers,
  Lock,
  Unlock,
  Compass,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Copy,
  Sliders,
  ArrowUpToLine,
  ArrowDownToLine,
  ChevronUp,
  ChevronDown,
  Hash,
  Map as MapIcon,
  Hexagon,
  Undo2,
  Redo2,
  Group,
  Ungroup,
  Slash,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
} from "lucide-react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  setDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import { inferWorkflowPhase } from "./ProjectHubModal";
import {
  ArchSymbolId,
  getSymbolDef,
  renderSymbolSvgString,
  ArchSymbolGraphic,
  SymbolPickerModal,
} from "./WhiteboardSymbols";
import SiteMapModal from "./SiteMapModal";
import {
  getPageOrigin,
  getPageIndexAtPoint,
  pointsToSmoothSvgPath,
  snapStraightLinePoint,
  createInitialMultiTouchState,
  getTouchDistance,
  getTouchMidpoint,
  computePinchZoomTransform,
} from "./WhiteboardGestures";
import {
  CustomRoomBoard,
  computePageReorderUpdates,
  reorderPageTitles,
  expandGroupSelection,
} from "./WhiteboardProTools";

interface ProjectWhiteboardProps {
  project: any;
  currentUser: any;
  senderName: string;
  isPrincipal: boolean;
  onClose: () => void;
}

type ToolType = "select" | "pan" | "pen" | "eraser";
type PaperSizeId = "a4" | "a3" | "a2" | "a1" | "f4" | "slide";
type PaperOrientation = "landscape" | "portrait";
type CoverTextMode = "auto" | "dark" | "light";
type BoardTabId = string;
type ImageQualityMode = "standard" | "hd" | "original";
type PdfDpiMode = 150 | 240 | 300 | 400;
type HatchPatternId = "diagonal" | "cross" | "dots" | "solid";
type TextAlignMode = "left" | "center" | "right" | "justify";

interface Point {
  x: number;
  y: number;
}

interface ImageCrop {
  x: number;
  y: number;
  w: number;
  h: number;
  aspect: number;
}

interface AlignGuideLine {
  axis: "x" | "y";
  pos: number;
}

interface CustomFontEntry {
  name: string;
  dataUrl: string;
}

interface BoardItem {
  id: string;
  projectId: string;
  boardId?: BoardTabId;
  groupId?: string | null;
  type:
    | "sticky"
    | "image"
    | "text"
    | "frame"
    | "stroke"
    | "symbol"
    | "hatch"
    | "polygon";
  symbolId?: ArchSymbolId;
  hatchPattern?: HatchPatternId;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  opacity?: number;
  zIndex?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  textUnderline?: boolean;
  textStrike?: boolean;
  textAlign?: TextAlignMode;
  content?: string;
  text2?: string;
  text3?: string;
  title?: string;
  color?: string;
  strokeWidth?: number;
  points?: Point[];
  crop?: ImageCrop | null;
  locked?: boolean;
  authorName?: string;
  authorEmail?: string;
  createdAtMs?: number;
}

interface UndoEntry {
  kind: "add" | "delete" | "batch_move";
  items: BoardItem[];
  beforePositions?: { id: string; x: number; y: number }[];
  afterPositions?: { id: string; x: number; y: number }[];
}

const GRID_SIZE = 24;
const PAGE_GAP = 96;
const ALIGN_THRESHOLD = 8;
const DEFAULT_COVER_BG = "#d8d3bc";
const PAGE_HEADER_PX = 38;

const GITHUB_OWNER = "atelierduasisi";
const GITHUB_REPO = "atelierduasisi";

const STUDIO_LOGO_URL =
  "https://lh3.googleusercontent.com/d/1vvDEhKNalvn0WCR1JI_FBV3C2FjdnQvF";

const BUILTIN_FONTS = [
  { label: "Sans Clean (Arial / Inter)", value: "Inter, Arial, sans-serif" },
  { label: "Modern Geometric (Montserrat)", value: "'Montserrat', sans-serif" },
  {
    label: "Architectural Mono (Space Mono)",
    value: "'Space Mono', monospace",
  },
  {
    label: "Editorial Serif (Playfair)",
    value: "'Playfair Display', Georgia, serif",
  },
  { label: "Technical (Roboto)", value: "'Roboto', Helvetica, sans-serif" },
  {
    label: "Classic Serif (Georgia)",
    value: "Georgia, 'Times New Roman', serif",
  },
  {
    label: "Blueprint Typewriter (Courier)",
    value: "'Courier New', monospace",
  },
];

const PHASE_ORDER = [
  "pra_desain",
  "konsep",
  "pengembangan",
  "ded",
  "tender_rab",
  "serah_terima",
  "done",
];

function isSchematicOrLater(project: any): boolean {
  const phase = inferWorkflowPhase(project);
  return PHASE_ORDER.indexOf(phase) >= 1;
}

function getDefaultCoverSubtitle(
  boardId: BoardTabId,
  customBoards: CustomRoomBoard[]
): string {
  if (boardId === "site_analysis") return "SITE ANALYSIS FOR";
  if (boardId === "render_3d") return "3D IMAGE CONCEPT FOR";
  if (boardId === "moodboard") return "MOOD IMAGES FOR";
  const found = customBoards.find((b) => b.id === boardId);
  return found
    ? `3D RENDER — ${found.label.toUpperCase()} FOR`
    : "3D IMAGE CONCEPT FOR";
}

function getBoardDisplayLabel(
  boardId: BoardTabId,
  customBoards: CustomRoomBoard[]
): string {
  if (boardId === "site_analysis") return "Site Analysis";
  if (boardId === "render_3d") return "3D Image Concept";
  if (boardId === "moodboard") return "Mood Images";
  const found = customBoards.find((b) => b.id === boardId);
  return found ? found.label : "Ruangan";
}

const COVER_SUBTITLE_PRESETS = [
  "SITE ANALYSIS FOR",
  "MOOD IMAGES FOR",
  "3D IMAGE CONCEPT FOR",
  "IMAGE RENDER FOR",
  "CONCEPT DESIGN FOR",
  "DESIGN DEVELOPMENT FOR",
  "MATERIAL BOARD FOR",
  "PRESENTATION FOR",
];

const COVER_BG_PRESETS = [
  { hex: "#d8d3bc", label: "Cover Default (rgb 216,211,188)" },
  { hex: "#f4f1ea", label: "Warm Paper" },
  { hex: "#ffffff", label: "Putih Bersih" },
  { hex: "#e7dfd3", label: "Sand / Cream" },
  { hex: "#5c1a1b", label: "Maroon Studio" },
  { hex: "#7c3a2d", label: "Terracotta" },
  { hex: "#3f4a3c", label: "Sage / Olive" },
  { hex: "#1e293b", label: "Navy Slate" },
  { hex: "#262626", label: "Charcoal" },
  { hex: "#141414", label: "Hitam Elegan" },
];

const PAPER_SIZES: {
  [key in PaperSizeId]: {
    label: string;
    shortMm: number;
    longMm: number;
    shortPx: number;
    longPx: number;
    footerPx: number;
  };
} = {
  a4: {
    label: "A4",
    shortMm: 210,
    longMm: 297,
    shortPx: 794,
    longPx: 1123,
    footerPx: 48,
  },
  a3: {
    label: "A3",
    shortMm: 297,
    longMm: 420,
    shortPx: 1123,
    longPx: 1587,
    footerPx: 56,
  },
  a2: {
    label: "A2",
    shortMm: 420,
    longMm: 594,
    shortPx: 1587,
    longPx: 2245,
    footerPx: 72,
  },
  a1: {
    label: "A1",
    shortMm: 594,
    longMm: 841,
    shortPx: 2245,
    longPx: 3179,
    footerPx: 96,
  },
  f4: {
    label: "F4",
    shortMm: 216,
    longMm: 330,
    shortPx: 816,
    longPx: 1247,
    footerPx: 48,
  },
  slide: {
    label: "16:9 Slide",
    shortMm: 190.5,
    longMm: 338.7,
    shortPx: 720,
    longPx: 1280,
    footerPx: 48,
  },
};

const STICKY_COLORS = [
  { id: "yellow", bg: "#fef08a", border: "#eab308", label: "Catatan" },
  { id: "rose", bg: "#fecdd3", border: "#f43f5e", label: "Revisi" },
  { id: "emerald", bg: "#a7f3d0", border: "#10b981", label: "ACC" },
  { id: "sky", bg: "#bae6fd", border: "#0ea5e9", label: "Teknis" },
  { id: "white", bg: "#ffffff", border: "#a3a3a3", label: "Netral" },
];

const PEN_COLORS = [
  { hex: "#dc2626", label: "Merah Revisi" },
  { hex: "#171717", label: "Hitam" },
  { hex: "#2563eb", label: "Biru" },
  { hex: "#059669", label: "Hijau ACC" },
];

const QUICK_PRO_COLORS = [
  "#171717",
  "#dc2626",
  "#ea580c",
  "#1d4ed8",
  "#047857",
  "#9a3412",
  "#737373",
  "#ffffff",
];

function formatTodayDDMMYYYY(): string {
  const d = new Date();
  const day = d.getDate();
  const month = d.getMonth() + 1;
  return `${day < 10 ? "0" + day : day}-${
    month < 10 ? "0" + month : month
  }-${d.getFullYear()}`;
}

function normalizeColorToHex(raw: string, fallback = DEFAULT_COVER_BG): string {
  const clean = (raw || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    return (
      "#" +
      clean[1] +
      clean[1] +
      clean[2] +
      clean[2] +
      clean[3] +
      clean[3]
    ).toLowerCase();
  }
  const rgbMatch = clean.match(
    /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i
  );
  if (rgbMatch) {
    const toHex = (n: number) => {
      const h = Math.max(0, Math.min(255, n)).toString(16);
      return h.length < 2 ? "0" + h : h;
    };
    return (
      "#" +
      toHex(Number(rgbMatch[1])) +
      toHex(Number(rgbMatch[2])) +
      toHex(Number(rgbMatch[3]))
    ).toLowerCase();
  }
  return fallback;
}

function hexToRgba(hex: string, alpha: number): string {
  const full = normalizeColorToHex(hex, "#dc2626").slice(1);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getHatchCss(
  pattern: HatchPatternId = "diagonal",
  color = "#dc2626"
): {
  backgroundImage?: string;
  backgroundColor?: string;
  backgroundSize?: string;
} {
  const line = hexToRgba(color, 0.55);
  const tint = hexToRgba(color, 0.1);
  if (pattern === "solid") return { backgroundColor: hexToRgba(color, 0.22) };
  if (pattern === "dots") {
    return {
      backgroundColor: tint,
      backgroundImage: `radial-gradient(${hexToRgba(
        color,
        0.65
      )} 1.5px, transparent 1.5px)`,
      backgroundSize: "10px 10px",
    };
  }
  if (pattern === "cross") {
    return {
      backgroundColor: tint,
      backgroundImage: `repeating-linear-gradient(45deg, ${line} 0px, ${line} 1.5px, transparent 1.5px, transparent 10px), repeating-linear-gradient(-45deg, ${line} 0px, ${line} 1.5px, transparent 1.5px, transparent 10px)`,
    };
  }
  return {
    backgroundColor: tint,
    backgroundImage: `repeating-linear-gradient(45deg, ${line} 0px, ${line} 1.5px, transparent 1.5px, transparent 10px)`,
  };
}

function getPolygonPoints(item: BoardItem): Point[] {
  if (Array.isArray(item.points) && item.points.length >= 3) return item.points;
  const w = item.width || 240;
  const h = item.height || 170;
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
}

function getPolygonCentroid(pts: Point[]): Point {
  if (!pts || pts.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < pts.length; i++) {
    sx += pts[i].x;
    sy += pts[i].y;
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

function normalizePolygonBox(
  origX: number,
  origY: number,
  pts: Point[]
): { x: number; y: number; width: number; height: number; points: Point[] } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x < minX) minX = pts[i].x;
    if (pts[i].y < minY) minY = pts[i].y;
    if (pts[i].x > maxX) maxX = pts[i].x;
    if (pts[i].y > maxY) maxY = pts[i].y;
  }
  const width = Math.max(24, Math.round(maxX - minX));
  const height = Math.max(24, Math.round(maxY - minY));
  return {
    x: Math.round(origX + minX),
    y: Math.round(origY + minY),
    width,
    height,
    points: pts.map((p) => ({
      x: Math.round(p.x - minX),
      y: Math.round(p.y - minY),
    })),
  };
}

function renderPolygonSvgForPdf(item: BoardItem, patId: string): string {
  const pts = getPolygonPoints(item);
  const w = Math.max(24, item.width || 240);
  const h = Math.max(24, item.height || 170);
  const col = escapeHtml(item.color || "#dc2626");
  const sw = item.strokeWidth || 2.5;
  const pattern = item.hatchPattern || "diagonal";
  const pointsAttr = pts
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const center = getPolygonCentroid(pts);

  let defsHtml = "";
  let fillAttr = `fill="${col}" fill-opacity="0.22"`;

  if (pattern === "diagonal") {
    defsHtml = `<defs><pattern id="${patId}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke="${col}" stroke-opacity="0.55" stroke-width="2" /></pattern></defs>`;
    fillAttr = `fill="url(#${patId})"`;
  } else if (pattern === "cross") {
    defsHtml = `<defs><pattern id="${patId}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke="${col}" stroke-opacity="0.55" stroke-width="1.8" /><line x1="0" y1="0" x2="10" y2="0" stroke="${col}" stroke-opacity="0.55" stroke-width="1.8" /></pattern></defs>`;
    fillAttr = `fill="url(#${patId})"`;
  } else if (pattern === "dots") {
    defsHtml = `<defs><pattern id="${patId}" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="1.6" fill="${col}" fill-opacity="0.65" /></pattern></defs>`;
    fillAttr = `fill="url(#${patId})"`;
  }

  const tintPoly =
    pattern !== "solid"
      ? `<polygon points="${pointsAttr}" fill="${col}" fill-opacity="0.1" />`
      : "";
  const labelHtml = item.content
    ? `<text x="${center.x.toFixed(1)}" y="${center.y.toFixed(
        1
      )}" text-anchor="middle" dominant-baseline="middle" font-size="11" font-weight="700" letter-spacing="1" font-family="Arial,Helvetica,sans-serif" fill="${col}" stroke="#ffffff" stroke-width="3" paint-order="stroke">${escapeHtml(
        item.content
      )}</text>`
    : "";

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" style="overflow:visible;" xmlns="http://www.w3.org/2000/svg">${defsHtml}${tintPoly}<polygon points="${pointsAttr}" ${fillAttr} stroke="${col}" stroke-width="${sw}" stroke-linejoin="round" />${labelHtml}</svg>`;
}

function isLightHexColor(hex: string): boolean {
  const full = normalizeColorToHex(hex, "#ffffff").slice(1);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return true;
  return (r * 299 + g * 587 + b * 114) / 1000 >= 150;
}

function convertDriveLink(rawUrl: string): string {
  const url = rawUrl.trim();
  const matchD = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD && matchD[1])
    return `https://lh3.googleusercontent.com/d/${matchD[1]}`;
  const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId && matchId[1])
    return `https://lh3.googleusercontent.com/d/${matchId[1]}`;
  return url;
}

function convertDriveFontLink(rawUrl: string): string {
  const url = rawUrl.trim();
  const matchD = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD && matchD[1]) {
    return `https://drive.google.com/uc?export=download&id=${matchD[1]}`;
  }
  const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId && matchId[1]) {
    return `https://drive.google.com/uc?export=download&id=${matchId[1]}`;
  }
  return url;
}

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getTextDecorationValue(item: BoardItem): string {
  const parts: string[] = [];
  if (item.textUnderline) parts.push("underline");
  if (item.textStrike) parts.push("line-through");
  return parts.length > 0 ? parts.join(" ") : "none";
}

function computeFittedCropBox(boxW: number, boxH: number, aspect: number) {
  const safeAspect = aspect > 0 ? aspect : 1;
  let fitW = boxW;
  let fitH = boxW / safeAspect;
  if (fitH > boxH) {
    fitH = boxH;
    fitW = boxH * safeAspect;
  }
  return { fitW: Math.max(10, fitW), fitH: Math.max(10, fitH) };
}

function processImageWithQuality(
  blob: Blob,
  qualityMode: ImageQualityMode
): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  tooLarge?: boolean;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || "");
      const img = new window.Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung"));
      img.onload = () => {
        const natW = img.naturalWidth || 800;
        const natH = img.naturalHeight || 600;
        const ratio = natH / Math.max(1, natW);
        const cardW = Math.min(480, Math.max(240, Math.round(natW * 0.28)));
        const cardH = Math.max(140, Math.min(540, Math.round(cardW * ratio)));

        if (qualityMode === "original" && rawDataUrl.length <= 960000) {
          resolve({ dataUrl: rawDataUrl, width: cardW, height: cardH });
          return;
        }

        const isOriginal = qualityMode === "original";
        const isHd = qualityMode === "hd" || isOriginal;
        const maxSide = isOriginal ? 3200 : isHd ? 2400 : 1280;
        const maxChars = isOriginal ? 940000 : isHd ? 800000 : 480000;
        const startQuality = isOriginal ? 0.96 : isHd ? 0.93 : 0.82;
        const mimeType =
          isHd && blob.type === "image/png" ? "image/png" : "image/jpeg";

        let targetW = natW;
        let targetH = natH;
        if (targetW > maxSide || targetH > maxSide) {
          if (targetW >= targetH) {
            targetH = Math.round((targetH * maxSide) / targetW);
            targetW = maxSide;
          } else {
            targetW = Math.round((targetW * maxSide) / targetH);
            targetH = maxSide;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas tidak tersedia"));
        if (mimeType === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        let q = startQuality;
        let dataUrl = canvas.toDataURL(mimeType, q);
        while (dataUrl.length > maxChars && q > 0.45) {
          q -= 0.08;
          dataUrl = canvas.toDataURL("image/jpeg", q);
        }
        let scaleStep = 0.88;
        while (dataUrl.length > maxChars && scaleStep >= 0.45) {
          const sw = Math.round(targetW * scaleStep);
          const sh = Math.round(targetH * scaleStep);
          const c2 = document.createElement("canvas");
          c2.width = sw;
          c2.height = sh;
          const ctx2 = c2.getContext("2d");
          if (ctx2) {
            ctx2.fillStyle = "#ffffff";
            ctx2.fillRect(0, 0, sw, sh);
            ctx2.drawImage(canvas, 0, 0, sw, sh);
            dataUrl = c2.toDataURL("image/jpeg", 0.85);
          }
          scaleStep -= 0.12;
        }
        resolve({
          dataUrl,
          width: cardW,
          height: cardH,
          tooLarge: isOriginal && rawDataUrl.length > 960000,
        });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(blob);
  });
}

// Loader dinamis PDF.js resolusi tinggi
async function loadPdfJsLib(): Promise<any> {
  const w = window as any;
  if (w.pdfjsLib) return w.pdfjsLib;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Gagal memuat mesin PDF"));
    document.head.appendChild(script);
  });
  if (w.pdfjsLib) {
    w.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }
  return w.pdfjsLib;
}

// Daftarkan custom font (.ttf, .otf, .woff, .woff2) ke document.fonts
async function registerCustomFontFace(fontName: string, dataUrl: string) {
  try {
    if (typeof window !== "undefined" && (window as any).FontFace) {
      const face = new (window as any).FontFace(fontName, `url(${dataUrl})`);
      const loaded = await face.load();
      (document as any).fonts.add(loaded);
    }
  } catch (err) {
    console.error("Gagal memuat custom font:", err);
  }
}

// Auto-deteksi semua file font baru yang di-upload ke folder public/fonts/ di GitHub
async function fetchRepoFontsAutomatically(): Promise<CustomFontEntry[]> {
  const validExts = [".ttf", ".otf", ".woff", ".woff2"];
  const map = new Map<string, CustomFontEntry>();

  const studioFontFiles = [
    "Ailerons.ttf",
    "CODE Bold.otf",
    "CODE Light.otf",
    "Consensus-Bold.otf",
    "Consensus-Regular.otf",
    "Javata-L33an.otf",
    "Jost-Black.ttf",
    "Jost-Bold.ttf",
    "Jost-Italic.ttf",
    "Jost-Light.ttf",
    "Jost-Medium.ttf",
    "Jost-Regular.ttf",
    "Lato-Black.ttf",
    "Lato-Bold.ttf",
    "Lato-Italic.ttf",
    "Lato-Light.ttf",
    "Lato-Regular.ttf",
    "LeagueSpartan-Black.ttf",
    "LeagueSpartan-Bold.ttf",
    "LeagueSpartan-Light.ttf",
    "LeagueSpartan-Medium.ttf",
    "LeagueSpartan-Regular.ttf",
    "Mobsters.ttf",
    "Montserrat-Black.ttf",
    "Montserrat-Bold.ttf",
    "Montserrat-Italic.ttf",
    "Montserrat-Light.ttf",
    "Montserrat-Medium.ttf",
    "Montserrat-Regular.ttf",
    "NGARDEN TRIAL___.otf",
    "Poppins-Black.ttf",
    "Poppins-Bold.ttf",
    "Poppins-Italic.ttf",
    "Poppins-Light.ttf",
    "Poppins-Medium.ttf",
    "Poppins-Regular.ttf",
    "Quicksand-Bold.ttf",
    "Quicksand-Light.ttf",
    "Quicksand-Medium.ttf",
    "Quicksand-Regular.ttf",
    "Quicksand-SemiBold.ttf",
    "TypoGraphica.otf",
    "VarelaRound-Regular.ttf",
    "aleo-bold-webfont.ttf",
    "aleo-italic-webfont.ttf",
    "aleo-light-webfont.ttf",
    "aleo-regular-webfont.ttf",
  ];

  studioFontFiles.forEach((fileName) => {
    const cleanName = fileName
      .replace(/\.[^/.]+$/, "")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (cleanName) {
      map.set(cleanName.toLowerCase(), {
        name: cleanName,
        dataUrl: `/fonts/${encodeURIComponent(fileName)}`,
      });
    }
  });

  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/public/fonts`
    );
    if (res.ok) {
      const files = await res.json();
      if (Array.isArray(files)) {
        files.forEach((f: any) => {
          const fileName = String(f.name || "");
          if (!validExts.some((ext) => fileName.toLowerCase().endsWith(ext))) {
            return;
          }
          const cleanName = fileName
            .replace(/\.[^/.]+$/, "")
            .replace(/[-_]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          if (cleanName) {
            map.set(cleanName.toLowerCase(), {
              name: cleanName,
              dataUrl: `/fonts/${encodeURIComponent(fileName)}`,
            });
          }
        });
      }
    }
  } catch {
    // Abaikan jika repo Private / offline
  }

  return Array.from(map.values());
}

// IndexedDB untuk menyimpan file font besar hingga 10 MB di browser
const FONT_DB_NAME = "atelier_duasisi_fonts_db";
const FONT_STORE_NAME = "fonts";

function saveFontToIndexedDB(entry: CustomFontEntry): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(FONT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(FONT_STORE_NAME)) {
          db.createObjectStore(FONT_STORE_NAME, { keyPath: "name" });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(FONT_STORE_NAME, "readwrite");
        tx.objectStore(FONT_STORE_NAME).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function loadFontsFromIndexedDB(): Promise<CustomFontEntry[]> {
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(FONT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(FONT_STORE_NAME)) {
          db.createObjectStore(FONT_STORE_NAME, { keyPath: "name" });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(FONT_STORE_NAME, "readonly");
        const getAll = tx.objectStore(FONT_STORE_NAME).getAll();
        getAll.onsuccess = () => resolve(getAll.result || []);
        getAll.onerror = () => resolve([]);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function computeSmartAlignment(
  movingIds: string[],
  rawX: number,
  rawY: number,
  w: number,
  h: number,
  otherItems: BoardItem[]
): { x: number; y: number; guides: AlignGuideLine[] } {
  let x = rawX;
  let y = rawY;
  const guides: AlignGuideLine[] = [];
  let bestDx = ALIGN_THRESHOLD + 1;
  let snapX: number | null = null;
  let guideXPos: number | null = null;
  let bestDy = ALIGN_THRESHOLD + 1;
  let snapY: number | null = null;
  let guideYPos: number | null = null;

  for (let i = 0; i < otherItems.length; i++) {
    const o = otherItems[i];
    if (movingIds.indexOf(o.id) !== -1 || o.type === "stroke") continue;
    const ow = o.width || 240;
    const oh = o.height || 180;
    const xCand = [
      { diff: Math.abs(x - o.x), nextX: o.x, gPos: o.x },
      {
        diff: Math.abs(x + w / 2 - (o.x + ow / 2)),
        nextX: o.x + ow / 2 - w / 2,
        gPos: o.x + ow / 2,
      },
      {
        diff: Math.abs(x + w - (o.x + ow)),
        nextX: o.x + ow - w,
        gPos: o.x + ow,
      },
      { diff: Math.abs(x - (o.x + ow)), nextX: o.x + ow, gPos: o.x + ow },
      { diff: Math.abs(x + w - o.x), nextX: o.x - w, gPos: o.x },
    ];
    for (let c = 0; c < xCand.length; c++) {
      if (xCand[c].diff <= ALIGN_THRESHOLD && xCand[c].diff < bestDx) {
        bestDx = xCand[c].diff;
        snapX = xCand[c].nextX;
        guideXPos = xCand[c].gPos;
      }
    }
    const yCand = [
      { diff: Math.abs(y - o.y), nextY: o.y, gPos: o.y },
      {
        diff: Math.abs(y + h / 2 - (o.y + oh / 2)),
        nextY: o.y + oh / 2 - h / 2,
        gPos: o.y + oh / 2,
      },
      {
        diff: Math.abs(y + h - (o.y + oh)),
        nextY: o.y + oh - h,
        gPos: o.y + oh,
      },
      { diff: Math.abs(y - (o.y + oh)), nextY: o.y + oh, gPos: o.y + oh },
      { diff: Math.abs(y + h - o.y), nextY: o.y - h, gPos: o.y },
    ];
    for (let r = 0; r < yCand.length; r++) {
      if (yCand[r].diff <= ALIGN_THRESHOLD && yCand[r].diff < bestDy) {
        bestDy = yCand[r].diff;
        snapY = yCand[r].nextY;
        guideYPos = yCand[r].gPos;
      }
    }
  }
  if (snapX !== null && guideXPos !== null) {
    x = Math.round(snapX);
    guides.push({ axis: "x", pos: guideXPos });
  }
  if (snapY !== null && guideYPos !== null) {
    y = Math.round(snapY);
    guides.push({ axis: "y", pos: guideYPos });
  }
  return { x, y, guides };
}

export default function ProjectWhiteboard({
  project,
  currentUser,
  senderName,
  isPrincipal,
  onClose,
}: ProjectWhiteboardProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);

  const schematicUnlocked = isSchematicOrLater(project);
  const [activeBoardId, setActiveBoardId] = useState<BoardTabId>(() =>
    schematicUnlocked ? "render_3d" : "moodboard"
  );
  const [customBoards, setCustomBoards] = useState<CustomRoomBoard[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontEntry[]>([]);

  const [allProjectItems, setAllProjectItems] = useState<BoardItem[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);

  const [pan, setPan] = useState<Point>({ x: 80, y: 40 });
  const [zoom, setZoom] = useState<number>(0.65);
  const [tool, setTool] = useState<ToolType>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clipboardItems, setClipboardItems] = useState<BoardItem[]>([]);
  const [spacePressed, setSpacePressed] = useState<boolean>(false);
  const [showInspector, setShowInspector] = useState<boolean>(true);

  const [imageQuality, setImageQuality] = useState<ImageQualityMode>("hd");
  const [pdfDpi, setPdfDpi] = useState<PdfDpiMode>(300);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [smartAlignEnabled, setSmartAlignEnabled] = useState<boolean>(true);
  const [activeGuides, setActiveGuides] = useState<AlignGuideLine[]>([]);

  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);
  const [paperSize, setPaperSize] = useState<PaperSizeId>("a3");
  const [paperOrientation, setPaperOrientation] =
    useState<PaperOrientation>("landscape");
  const [pageCount, setPageCount] = useState<number>(1);
  const [activePageIndex, setActivePageIndex] = useState<number>(
    schematicUnlocked ? -1 : 0
  );
  const [showPrintArea, setShowPrintArea] = useState<boolean>(true);
  const [includeStudioFooter, setIncludeStudioFooter] = useState<boolean>(true);
  const [showPageHeader, setShowPageHeader] = useState<boolean>(true);
  const [pageTitles, setPageTitles] = useState<{ [idx: number]: string }>({});
  const [customFooterStudio, setCustomFooterStudio] =
    useState<string>("ATELIER DUASISI");
  const [customFooterSub, setCustomFooterSub] = useState<string>(
    "Architecture & Interior Design Studio"
  );
  const [draggedPageIdx, setDraggedPageIdx] = useState<number | null>(null);

  const [includeCoverPage, setIncludeCoverPage] = useState<boolean>(true);
  const [coverSubtitle, setCoverSubtitle] = useState<string>(
    getDefaultCoverSubtitle(schematicUnlocked ? "render_3d" : "moodboard", [])
  );
  const [coverTitle, setCoverTitle] = useState<string>(
    String(project?.name || "").toUpperCase()
  );
  const [coverDate, setCoverDate] = useState<string>(formatTodayDDMMYYYY());
  const [studioDefaultCoverBg, setStudioDefaultCoverBg] =
    useState<string>(DEFAULT_COVER_BG);
  const [studioDefaultTextMode, setStudioDefaultTextMode] =
    useState<CoverTextMode>("auto");
  const [hasProjectCustomCoverBg, setHasProjectCustomCoverBg] =
    useState<boolean>(false);
  const [coverBgColor, setCoverBgColor] = useState<string>(DEFAULT_COVER_BG);
  const [coverBgInput, setCoverBgInput] = useState<string>(DEFAULT_COVER_BG);
  const [coverTextMode, setCoverTextMode] = useState<CoverTextMode>("auto");
  const [saveAsStudioDefault, setSaveAsStudioDefault] =
    useState<boolean>(false);
  const [showCoverModal, setShowCoverModal] = useState<boolean>(false);
  const [duplicateBoardTarget, setDuplicateBoardTarget] = useState<{
    id: BoardTabId;
    label: string;
  } | null>(null);
  const [duplicateBoardName, setDuplicateBoardName] = useState<string>("");
  const [duplicatingBoard, setDuplicatingBoard] = useState<boolean>(false);

  const [showSymbolModal, setShowSymbolModal] = useState<boolean>(false);
  const [showSiteMapModal, setShowSiteMapModal] = useState<boolean>(false);
  const [cropTargetItem, setCropTargetItem] = useState<BoardItem | null>(null);
  const [isDraggingExternal, setIsDraggingExternal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [penColor, setPenColor] = useState("#dc2626");
  const [penWidth, setPenWidth] = useState(3);
  const [straightLineMode, setStraightLineMode] = useState<boolean>(false);
  const [activeStroke, setActiveStroke] = useState<Point[] | null>(null);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [redoStack, setRedoStack] = useState<UndoEntry[]>([]);
  const multiTouchRef = useRef(createInitialMultiTouchState());
  const isPinchingRef = useRef(false);

  const [showImageModal, setShowImageModal] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [imageCaptionInput, setImageCaptionInput] = useState("");

  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [dragState, setDragState] = useState<{
    leadId: string;
    startClientX: number;
    startClientY: number;
    leadOrigX: number;
    leadOrigY: number;
    leadW: number;
    leadH: number;
    movingOrigins: { id: string; x: number; y: number }[];
  } | null>(null);

  const [resizeState, setResizeState] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const [vertexDragState, setVertexDragState] = useState<{
    id: string;
    vertexIdx: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origPoints: Point[];
  } | null>(null);

  const [localOverrides, setLocalOverrides] = useState<{
    [id: string]: Partial<BoardItem>;
  }>({});

  const panZoomRef = useRef({
    pan,
    zoom,
    snapToGrid,
    activeBoardId,
    imageQuality,
    smartAlignEnabled,
    straightLineMode,
  });
  useEffect(() => {
    panZoomRef.current = {
      pan,
      zoom,
      snapToGrid,
      activeBoardId,
      imageQuality,
      smartAlignEnabled,
      straightLineMode,
    };
  }, [
    pan,
    zoom,
    snapToGrid,
    activeBoardId,
    imageQuality,
    smartAlignEnabled,
    straightLineMode,
  ]);

  useEffect(() => {
    if (
      !schematicUnlocked &&
      activeBoardId !== "site_analysis" &&
      activeBoardId !== "moodboard"
    ) {
      setActiveBoardId("moodboard");
    }
  }, [schematicUnlocked, activeBoardId]);

  const settingsDocId =
    activeBoardId === "moodboard"
      ? project.id
      : `${project.id}__${activeBoardId}`;

  const siteAnalysisCount = allProjectItems.filter(
    (i) => i.boardId === "site_analysis"
  ).length;
  const moodboardCount = allProjectItems.filter(
    (i) => !i.boardId || i.boardId === "moodboard"
  ).length;
  const render3dCount = allProjectItems.filter(
    (i) => i.boardId === "render_3d"
  ).length;

  const items = allProjectItems.filter((item) =>
    activeBoardId === "moodboard"
      ? !item.boardId || item.boardId === "moodboard"
      : item.boardId === activeBoardId
  );

  const getMergedItem = (item: BoardItem): BoardItem =>
    localOverrides[item.id] ? { ...item, ...localOverrides[item.id] } : item;

  const selectedRawItem = selectedId
    ? items.find((i) => i.id === selectedId) || null
    : null;
  const selectedItem = selectedRawItem ? getMergedItem(selectedRawItem) : null;

  const spec = PAPER_SIZES[paperSize];
  const paperW = paperOrientation === "landscape" ? spec.longPx : spec.shortPx;
  const paperH = paperOrientation === "landscape" ? spec.shortPx : spec.longPx;
  const paperWMm =
    paperOrientation === "landscape" ? spec.longMm : spec.shortMm;
  const paperHMm =
    paperOrientation === "landscape" ? spec.shortMm : spec.longMm;
  const footerHeightPx = includeStudioFooter ? spec.footerPx : 0;
  const coverScale = Math.min(paperW, paperH) / 794;

  const displayCoverTitle = (
    coverTitle.trim() || String(project?.name || "NAMA PROYEK")
  ).toUpperCase();
  const displayCoverSubtitle = (
    coverSubtitle.trim() || getDefaultCoverSubtitle(activeBoardId, customBoards)
  ).toUpperCase();
  const displayCoverDate = coverDate.trim() || formatTodayDDMMYYYY();

  const safeCoverBg = normalizeColorToHex(coverBgColor, DEFAULT_COVER_BG);
  const useDarkCoverText =
    coverTextMode === "dark" ||
    (coverTextMode === "auto" && isLightHexColor(safeCoverBg));
  const coverTextMain = useDarkCoverText ? "#171717" : "#ffffff";
  const coverTextMuted = useDarkCoverText
    ? "rgba(23, 23, 23, 0.65)"
    : "rgba(255, 255, 255, 0.78)";
  const coverLineColor = useDarkCoverText
    ? "rgba(23, 23, 23, 0.25)"
    : "rgba(255, 255, 255, 0.35)";

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3200);
  };

  const snapVal = (val: number, enabled = snapToGrid): number =>
    enabled ? Math.round(val / GRID_SIZE) * GRID_SIZE : Math.round(val);

  const applyCoverBgColor = (val: string) => {
    const hex = normalizeColorToHex(val, safeCoverBg);
    setCoverBgColor(hex);
    setCoverBgInput(hex);
  };

  const pushUndo = (entry: UndoEntry) => {
    setUndoStack((prev) => [...prev.slice(-24), entry]);
    setRedoStack([]);
  };

  const mergeFontEntries = (
    prev: CustomFontEntry[],
    incoming: CustomFontEntry[]
  ): CustomFontEntry[] => {
    const map = new Map<string, CustomFontEntry>();
    prev.forEach((p) => map.set(p.name.toLowerCase(), p));
    incoming.forEach((inc) => map.set(inc.name.toLowerCase(), inc));
    return Array.from(map.values());
  };

  // Sinkron daftar papan ruangan per proyek
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "project_whiteboard_settings", project.id),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as any;
          if (Array.isArray(data.customBoards)) {
            setCustomBoards(data.customBoards);
          }
        }
      },
      (err) => console.error("Gagal memuat daftar papan ruangan:", err)
    );
    return () => unsub();
  }, [project.id]);

  // Sinkron default cover + auto-load semua font dari public/fonts (GitHub), IndexedDB, & Firestore
  useEffect(() => {
    let active = true;

    void fetchRepoFontsAutomatically().then((repoFonts) => {
      if (!active || repoFonts.length === 0) return;
      repoFonts.forEach((rf) => {
        void registerCustomFontFace(rf.name, rf.dataUrl);
      });
      setCustomFonts((prev) => mergeFontEntries(prev, repoFonts));
    });

    void loadFontsFromIndexedDB().then((localFonts) => {
      if (!active || localFonts.length === 0) return;
      localFonts.forEach((f) => {
        if (f.name && f.dataUrl) void registerCustomFontFace(f.name, f.dataUrl);
      });
      setCustomFonts((prev) => mergeFontEntries(prev, localFonts));
    });

    const unsubCloudFonts = onSnapshot(
      collection(db, "studio_fonts"),
      (snap) => {
        const cloudFonts: CustomFontEntry[] = [];
        snap.forEach((d) => {
          const data = d.data() as any;
          if (data.name && data.dataUrl) {
            cloudFonts.push({ name: data.name, dataUrl: data.dataUrl });
            void registerCustomFontFace(data.name, data.dataUrl);
          }
        });
        if (cloudFonts.length > 0) {
          setCustomFonts((prev) => mergeFontEntries(prev, cloudFonts));
        }
      },
      (err) => console.error("Gagal memuat studio_fonts:", err)
    );

    const unsubDefaults = onSnapshot(
      doc(db, "studio_settings", "whiteboard_defaults"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as any;
          if (typeof data.defaultCoverBgColor === "string") {
            setStudioDefaultCoverBg(
              normalizeColorToHex(data.defaultCoverBgColor, DEFAULT_COVER_BG)
            );
          }
          if (
            data.defaultCoverTextMode === "auto" ||
            data.defaultCoverTextMode === "dark" ||
            data.defaultCoverTextMode === "light"
          ) {
            setStudioDefaultTextMode(data.defaultCoverTextMode);
          }
          if (Array.isArray(data.customFonts) && data.customFonts.length > 0) {
            data.customFonts.forEach((f: CustomFontEntry) => {
              if (f.name && f.dataUrl) {
                void registerCustomFontFace(f.name, f.dataUrl);
              }
            });
            setCustomFonts((prev) => mergeFontEntries(prev, data.customFonts));
          }
        }
      },
      (err) => console.error("Gagal memuat default cover/font:", err)
    );

    return () => {
      active = false;
      unsubCloudFonts();
      unsubDefaults();
    };
  }, []);

  // Sinkron pengaturan lembar per board
  useEffect(() => {
    setSelectedId(null);
    setSelectedIds([]);
    setActiveStroke(null);
    setActiveGuides([]);
    setLocalOverrides({});
    setPaperSize("a3");
    setPaperOrientation("landscape");
    setPageCount(1);
    setPageTitles({});
    setIncludeCoverPage(true);
    setCoverSubtitle(getDefaultCoverSubtitle(activeBoardId, customBoards));
    setCoverTitle(String(project?.name || "").toUpperCase());
    setCoverDate(formatTodayDDMMYYYY());
    setHasProjectCustomCoverBg(false);

    const unsub = onSnapshot(
      doc(db, "project_whiteboard_settings", settingsDocId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as any;
          if (data.paperSize && PAPER_SIZES[data.paperSize as PaperSizeId]) {
            setPaperSize(data.paperSize as PaperSizeId);
          }
          if (
            data.paperOrientation === "landscape" ||
            data.paperOrientation === "portrait"
          ) {
            setPaperOrientation(data.paperOrientation);
          }
          if (typeof data.pageCount === "number" && data.pageCount >= 1) {
            setPageCount(Math.min(36, Math.max(1, data.pageCount)));
          }
          if (typeof data.includeCoverPage === "boolean") {
            setIncludeCoverPage(data.includeCoverPage);
          }
          if (typeof data.showPageHeader === "boolean") {
            setShowPageHeader(data.showPageHeader);
          }
          if (data.pageTitles && typeof data.pageTitles === "object") {
            setPageTitles(data.pageTitles);
          }
          if (typeof data.customFooterStudio === "string") {
            setCustomFooterStudio(data.customFooterStudio);
          }
          if (typeof data.customFooterSub === "string") {
            setCustomFooterSub(data.customFooterSub);
          }
          if (
            typeof data.coverSubtitle === "string" &&
            data.coverSubtitle.trim()
          ) {
            setCoverSubtitle(data.coverSubtitle);
          } else {
            setCoverSubtitle(
              getDefaultCoverSubtitle(activeBoardId, customBoards)
            );
          }
          if (typeof data.coverTitle === "string" && data.coverTitle.trim()) {
            setCoverTitle(data.coverTitle);
          }
          if (typeof data.coverDate === "string" && data.coverDate.trim()) {
            setCoverDate(data.coverDate);
          }
          if (typeof data.coverBgColor === "string" && data.coverBgColor) {
            const norm = normalizeColorToHex(
              data.coverBgColor,
              DEFAULT_COVER_BG
            );
            setHasProjectCustomCoverBg(true);
            setCoverBgColor(norm);
            setCoverBgInput(norm);
          } else {
            setHasProjectCustomCoverBg(false);
          }
          if (
            data.coverTextMode === "auto" ||
            data.coverTextMode === "dark" ||
            data.coverTextMode === "light"
          ) {
            setCoverTextMode(data.coverTextMode);
          }
        } else {
          setHasProjectCustomCoverBg(false);
          setCoverSubtitle(
            getDefaultCoverSubtitle(activeBoardId, customBoards)
          );
        }
      },
      (err) => console.error("Gagal memuat pengaturan whiteboard:", err)
    );
    return () => unsub();
  }, [project.id, project.name, activeBoardId, settingsDocId]);

  useEffect(() => {
    if (!hasProjectCustomCoverBg) {
      setCoverBgColor(studioDefaultCoverBg);
      setCoverBgInput(studioDefaultCoverBg);
      setCoverTextMode(studioDefaultTextMode);
    }
  }, [hasProjectCustomCoverBg, studioDefaultCoverBg, studioDefaultTextMode]);

  const saveBoardSettings = async (patch: Record<string, any>) => {
    try {
      await setDoc(
        doc(db, "project_whiteboard_settings", settingsDocId),
        {
          projectId: project.id,
          boardId: activeBoardId,
          ...patch,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Gagal menyimpan pengaturan whiteboard:", err);
    }
  };

  useEffect(() => {
    setLoadingBoard(true);
    const q = query(
      collection(db, "project_whiteboards"),
      where("projectId", "==", project.id)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: BoardItem[] = [];
        snapshot.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
        list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
        setAllProjectItems(list);
        setLoadingBoard(false);
      },
      (err) => {
        console.error("Gagal memuat whiteboard:", err);
        setLoadingBoard(false);
      }
    );
    return () => unsub();
  }, [project.id]);

  const focusPage = (
    pageIdx: number,
    customPaperW = paperW,
    customPaperH = paperH
  ) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const availW = Math.max(280, rect.width - 140);
    const availH = Math.max(220, rect.height - 135);
    const fitZoom = Math.min(
      1.1,
      Math.max(0.12, Math.min(availW / customPaperW, availH / customPaperH))
    );
    const roundedZoom = Number(fitZoom.toFixed(2));
    const origin = getPageOrigin(
      pageIdx,
      customPaperW,
      customPaperH,
      PAGE_GAP,
      GRID_SIZE
    );
    setActivePageIndex(pageIdx);
    setZoom(roundedZoom);
    setPan({
      x: Math.round(
        (rect.width - customPaperW * roundedZoom) / 2 +
          24 -
          origin.x * roundedZoom
      ),
      y: Math.round(
        (rect.height - customPaperH * roundedZoom) / 2 - origin.y * roundedZoom
      ),
    });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      const idx =
        activePageIndex === -1
          ? includeCoverPage
            ? -1
            : 0
          : Math.min(activePageIndex, Math.max(0, pageCount - 1));
      focusPage(idx);
    }, 100);
    return () => clearTimeout(t);
  }, [paperSize, paperOrientation, activeBoardId]);

  const handleSwitchBoard = (nextBoard: BoardTabId) => {
    if (
      nextBoard !== "site_analysis" &&
      nextBoard !== "moodboard" &&
      !schematicUnlocked
    ) {
      showToast(
        "Pindahkan proyek ke Fase 02 (Konsep / Schematic) untuk membuka papan 3D & Ruangan."
      );
      return;
    }
    setActiveBoardId(nextBoard);
    const countForBoard = allProjectItems.filter((i) =>
      nextBoard === "moodboard"
        ? !i.boardId || i.boardId === "moodboard"
        : i.boardId === nextBoard
    ).length;
    const targetPage = countForBoard === 0 ? -1 : 0;
    setActivePageIndex(targetPage);
    setTimeout(() => focusPage(targetPage), 120);
  };

  const handleAddRoomBoard = async () => {
    const roomName = window.prompt(
      "Nama Papan Ruangan baru (contoh: Foyer, Living Room, Kitchen, Master Bedroom):"
    );
    if (!roomName || !roomName.trim()) return;
    const newBoard: CustomRoomBoard = {
      id: `room_${Date.now()}`,
      label: roomName.trim(),
    };
    const nextBoards = [...customBoards, newBoard];
    setCustomBoards(nextBoards);
    await setDoc(
      doc(db, "project_whiteboard_settings", project.id),
      { customBoards: nextBoards, updatedAt: serverTimestamp() },
      { merge: true }
    );
    setActiveBoardId(newBoard.id);
    setActivePageIndex(-1);
    showToast(`Papan ruangan "${newBoard.label}" dibuat!`);
  };

  const handleDeleteRoomBoard = async (boardId: string, label: string) => {
    if (!window.confirm(`Hapus tab papan ruangan "${label}"?`)) return;
    const nextBoards = customBoards.filter((b) => b.id !== boardId);
    setCustomBoards(nextBoards);
    await setDoc(
      doc(db, "project_whiteboard_settings", project.id),
      { customBoards: nextBoards, updatedAt: serverTimestamp() },
      { merge: true }
    );
    if (activeBoardId === boardId) setActiveBoardId("render_3d");
    showToast(`Papan "${label}" dihapus.`);
  };

  const openDuplicateBoardModal = (boardId: BoardTabId, label: string) => {
    setDuplicateBoardTarget({ id: boardId, label });
    setDuplicateBoardName(`${label} [R2]`);
  };

  const handleDuplicateBoardTab = async (includeItems: boolean) => {
    if (!duplicateBoardTarget || duplicatingBoard) return;
    const newLabel = duplicateBoardName.trim();
    if (!newLabel) {
      return showToast("Nama tab papan baru tidak boleh kosong.");
    }

    setDuplicatingBoard(true);
    const sourceBoardId = duplicateBoardTarget.id;
    const newBoardId = `room_${Date.now()}`;
    const newBoard: CustomRoomBoard = { id: newBoardId, label: newLabel };

    try {
      const nextBoards = [...customBoards, newBoard];
      setCustomBoards(nextBoards);
      await setDoc(
        doc(db, "project_whiteboard_settings", project.id),
        { customBoards: nextBoards, updatedAt: serverTimestamp() },
        { merge: true }
      );

      const sourceItems = allProjectItems.filter((i) =>
        sourceBoardId === "moodboard"
          ? !i.boardId || i.boardId === "moodboard"
          : i.boardId === sourceBoardId
      );

      let copiedPageCount = pageCount;
      let copiedPageTitles = { ...pageTitles };
      let copiedPaperSize = paperSize;
      let copiedOrientation = paperOrientation;
      let copiedIncludeCover = includeCoverPage;
      let copiedShowHeader = showPageHeader;
      let copiedCoverSub = coverSubtitle;
      let copiedCoverTitle = coverTitle;
      let copiedCoverDate = coverDate;
      let copiedCoverBg = safeCoverBg;
      let copiedCoverTextMode = coverTextMode;

      if (sourceBoardId !== activeBoardId) {
        copiedCoverSub = getDefaultCoverSubtitle(newBoardId, nextBoards);
        copiedPageTitles = {};
        let maxPage = 0;
        sourceItems.forEach((it) => {
          const pIdx = getPageIndexAtPoint(
            it.x + (it.width || 240) / 2,
            it.y + (it.height || 180) / 2,
            paperW,
            paperH,
            PAGE_GAP,
            GRID_SIZE,
            36,
            true
          );
          if (pIdx > maxPage) maxPage = pIdx;
        });
        copiedPageCount = Math.max(1, maxPage + 1);
      }

      await setDoc(
        doc(db, "project_whiteboard_settings", `${project.id}__${newBoardId}`),
        {
          projectId: project.id,
          boardId: newBoardId,
          paperSize: copiedPaperSize,
          paperOrientation: copiedOrientation,
          pageCount: copiedPageCount,
          pageTitles: copiedPageTitles,
          includeCoverPage: copiedIncludeCover,
          showPageHeader: copiedShowHeader,
          coverSubtitle: copiedCoverSub,
          coverTitle: copiedCoverTitle,
          coverDate: copiedCoverDate,
          coverBgColor: copiedCoverBg,
          coverTextMode: copiedCoverTextMode,
          customFooterStudio,
          customFooterSub,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      if (includeItems && sourceItems.length > 0) {
        showToast(
          `Menyalin ${sourceItems.length} item ke "${newLabel}" (harap tunggu)...`
        );
        for (let i = 0; i < sourceItems.length; i++) {
          const clone: any = { ...sourceItems[i] };
          delete clone.id;
          clone.boardId = newBoardId;
          clone.locked = false;
          clone.createdAtMs = Date.now() + i;
          clone.createdAt = serverTimestamp();
          await addDoc(collection(db, "project_whiteboards"), clone);
        }
      }

      setDuplicateBoardTarget(null);
      setActiveBoardId(newBoardId);
      setActivePageIndex(copiedIncludeCover ? -1 : 0);
      setTimeout(() => focusPage(copiedIncludeCover ? -1 : 0), 150);
      showToast(
        includeItems
          ? `Tab "${newLabel}" berhasil dibuat beserta seluruh isinya!`
          : `Tab "${newLabel}" dibuat (${copiedPageCount} lembar & judul ruangan, tanpa gambar)!`
      );
    } catch (err) {
      console.error("Gagal menduplikat tab papan:", err);
      alert("Gagal menduplikat tab papan.");
    } finally {
      setDuplicatingBoard(false);
    }
  };

  const handleChangePaperSize = (nextSize: PaperSizeId) => {
    setPaperSize(nextSize);
    void saveBoardSettings({ paperSize: nextSize });
  };

  const handleChangeOrientation = (nextOrient: PaperOrientation) => {
    setPaperOrientation(nextOrient);
    void saveBoardSettings({ paperOrientation: nextOrient });
  };

  const handleToggleCover = () => {
    const nextVal = !includeCoverPage;
    setIncludeCoverPage(nextVal);
    void saveBoardSettings({ includeCoverPage: nextVal });
    if (nextVal) {
      setTimeout(() => focusPage(-1), 60);
      showToast("Lembar Cover otomatis diaktifkan!");
    } else {
      if (activePageIndex === -1) setTimeout(() => focusPage(0), 60);
      showToast("Lembar Cover dinonaktifkan.");
    }
  };

  const handleSaveCoverSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalHex = normalizeColorToHex(coverBgInput, safeCoverBg);
    setCoverBgColor(finalHex);
    setCoverBgInput(finalHex);
    setHasProjectCustomCoverBg(true);
    await saveBoardSettings({
      includeCoverPage: true,
      coverSubtitle:
        coverSubtitle.trim() ||
        getDefaultCoverSubtitle(activeBoardId, customBoards),
      coverTitle: coverTitle.trim() || String(project?.name || ""),
      coverDate: coverDate.trim() || formatTodayDDMMYYYY(),
      coverBgColor: finalHex,
      coverTextMode,
    });
    if (saveAsStudioDefault) {
      try {
        await setDoc(
          doc(db, "studio_settings", "whiteboard_defaults"),
          {
            defaultCoverBgColor: finalHex,
            defaultCoverTextMode: coverTextMode,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        console.error("Gagal menyimpan default studio:", err);
      }
    }
    setIncludeCoverPage(true);
    setSaveAsStudioDefault(false);
    setShowCoverModal(false);
    setTimeout(() => focusPage(-1), 60);
    showToast("Tampilan Cover diperbarui!");
  };

  const handleAddPage = () => {
    if (pageCount >= 36)
      return showToast("Maksimal 36 lembar kerja dalam satu papan.");
    const nextCount = pageCount + 1;
    setPageCount(nextCount);
    void saveBoardSettings({ pageCount: nextCount });
    setTimeout(() => focusPage(nextCount - 1), 60);
    showToast(`Lembar kerja ${nextCount} ditambahkan!`);
  };

  const handleRemoveLastPage = () => {
    if (pageCount <= 1) return;
    if (
      !window.confirm(`Hapus Lembar Kerja ke-${pageCount} dari area cetak PDF?`)
    )
      return;
    const nextCount = pageCount - 1;
    setPageCount(nextCount);
    void saveBoardSettings({ pageCount: nextCount });
    if (activePageIndex >= nextCount)
      setTimeout(() => focusPage(nextCount - 1), 60);
  };

  const handleReorderPages = async (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    const updates = computePageReorderUpdates(
      items,
      fromIdx,
      toIdx,
      paperW,
      paperH,
      PAGE_GAP,
      GRID_SIZE,
      pageCount,
      includeCoverPage
    );
    const nextTitles = reorderPageTitles(pageTitles, fromIdx, toIdx, pageCount);
    setPageTitles(nextTitles);
    await saveBoardSettings({ pageTitles: nextTitles });
    await Promise.all(
      updates.map((u) => handleUpdateItemField(u.id, { x: u.x, y: u.y }))
    );
    focusPage(toIdx);
    showToast(
      `Halaman ${fromIdx + 1} dipindah ke posisi Halaman ${toIdx + 1}!`
    );
  };

  // Duplikat Lembar Kerja (Bisa beserta seluruh isi, atau lembar kosong dengan judul ruangan saja)
  const handleDuplicatePage = async (
    sourcePageIdx: number,
    includeItems: boolean
  ) => {
    if (pageCount >= 36) {
      return showToast("Maksimal 36 lembar kerja dalam satu papan.");
    }
    const targetPageIdx = sourcePageIdx + 1;
    const nextCount = pageCount + 1;

    const shiftPromises: Promise<void>[] = [];
    for (let idx = pageCount - 1; idx >= targetPageIdx; idx--) {
      const fromOrigin = getPageOrigin(
        idx,
        paperW,
        paperH,
        PAGE_GAP,
        GRID_SIZE
      );
      const toOrigin = getPageOrigin(
        idx + 1,
        paperW,
        paperH,
        PAGE_GAP,
        GRID_SIZE
      );
      const dx = toOrigin.x - fromOrigin.x;
      const dy = toOrigin.y - fromOrigin.y;

      items.forEach((it) => {
        if (it.type === "stroke") return;
        const w = it.width || 240;
        const h = it.height || 180;
        const pIdx = getPageIndexAtPoint(
          it.x + w / 2,
          it.y + h / 2,
          paperW,
          paperH,
          PAGE_GAP,
          GRID_SIZE,
          pageCount,
          includeCoverPage
        );
        if (pIdx === idx) {
          shiftPromises.push(
            handleUpdateItemField(it.id, { x: it.x + dx, y: it.y + dy })
          );
        }
      });
    }

    const nextTitles: { [idx: number]: string } = {};
    Object.keys(pageTitles).forEach((k) => {
      const numIdx = Number(k);
      if (isNaN(numIdx)) return;
      if (numIdx <= sourcePageIdx) {
        nextTitles[numIdx] = pageTitles[numIdx];
      } else {
        nextTitles[numIdx + 1] = pageTitles[numIdx];
      }
    });
    const baseTitle = (pageTitles[sourcePageIdx] || "").trim();
    nextTitles[targetPageIdx] = baseTitle
      ? `${baseTitle}${includeItems ? " (COPY)" : " (REVISI)"}`
      : "";

    setPageCount(nextCount);
    setPageTitles(nextTitles);
    await saveBoardSettings({ pageCount: nextCount, pageTitles: nextTitles });
    await Promise.all(shiftPromises);

    if (includeItems) {
      const srcOrigin = getPageOrigin(
        sourcePageIdx,
        paperW,
        paperH,
        PAGE_GAP,
        GRID_SIZE
      );
      const dstOrigin = getPageOrigin(
        targetPageIdx,
        paperW,
        paperH,
        PAGE_GAP,
        GRID_SIZE
      );
      const dx = dstOrigin.x - srcOrigin.x;
      const dy = dstOrigin.y - srcOrigin.y;

      const sourceItems = items.filter((it) => {
        if (it.type === "stroke") return false;
        const w = it.width || 240;
        const h = it.height || 180;
        return (
          getPageIndexAtPoint(
            it.x + w / 2,
            it.y + h / 2,
            paperW,
            paperH,
            PAGE_GAP,
            GRID_SIZE,
            pageCount,
            includeCoverPage
          ) === sourcePageIdx
        );
      });

      const created: BoardItem[] = [];
      for (let i = 0; i < sourceItems.length; i++) {
        const clone: any = { ...sourceItems[i] };
        delete clone.id;
        clone.x = Math.round((sourceItems[i].x || 0) + dx);
        clone.y = Math.round((sourceItems[i].y || 0) + dy);
        clone.locked = false;
        clone.zIndex = getNextTopZIndex() + i;
        clone.createdAtMs = Date.now() + i;
        clone.createdAt = serverTimestamp();
        const ref = await addDoc(collection(db, "project_whiteboards"), clone);
        created.push({ ...clone, id: ref.id });
      }
      if (created.length > 0) {
        pushUndo({ kind: "add", items: created });
      }
    }

    setTimeout(() => focusPage(targetPageIdx), 80);
    showToast(
      includeItems
        ? `Lembar ${sourcePageIdx + 1} diduplikat beserta seluruh isinya!`
        : `Lembar ${
            sourcePageIdx + 1
          } diduplikat (judul ruangan saja, siap diisi gambar revisi)!`
    );
  };

  const screenToWorld = (clientX: number, clientY: number): Point => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const { pan: curPan, zoom: curZoom } = panZoomRef.current;
    if (!rect) return { x: 48, y: 48 };
    return {
      x: (clientX - rect.left - curPan.x) / curZoom,
      y: (clientY - rect.top - curPan.y) / curZoom,
    };
  };

  const getViewportCenterWorld = (): Point => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const {
      pan: curPan,
      zoom: curZoom,
      snapToGrid: curSnap,
    } = panZoomRef.current;
    if (!rect) return { x: 96, y: 96 };
    const jitter = Math.floor(Math.random() * 2) * GRID_SIZE;
    return {
      x: snapVal((rect.width / 2 - curPan.x) / curZoom - 160 + jitter, curSnap),
      y: snapVal(
        (rect.height / 2 - curPan.y) / curZoom - 110 + jitter,
        curSnap
      ),
    };
  };

  const getNextTopZIndex = (): number => {
    let maxZ = 10;
    items.forEach((it) => {
      if (typeof it.zIndex === "number" && it.zIndex > maxZ) maxZ = it.zIndex;
    });
    return maxZ + 1;
  };

  const handleUpdateItemField = async (
    id: string,
    patch: Partial<BoardItem>
  ) => {
    setAllProjectItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
    );
    try {
      await updateDoc(doc(db, "project_whiteboards", id), patch as any);
    } catch (err) {
      console.error("Gagal memperbarui item whiteboard:", err);
    }
  };

  const handleDeleteItemsByIds = async (ids: string[], recordUndo = true) => {
    const targets = items.filter(
      (it) => ids.indexOf(it.id) !== -1 && !it.locked
    );
    if (targets.length === 0) return;
    if (recordUndo) pushUndo({ kind: "delete", items: targets });
    setSelectedId(null);
    setSelectedIds([]);
    try {
      await Promise.all(
        targets.map((t) => deleteDoc(doc(db, "project_whiteboards", t.id)))
      );
    } catch (err) {
      console.error("Gagal menghapus item:", err);
    }
  };

  const handleDeleteItem = async (id: string) => {
    await handleDeleteItemsByIds([id], true);
  };

  const handleUndo = async () => {
    if (undoStack.length === 0) return showToast("Tidak ada aksi untuk Undo.");
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-24), last]);

    if (last.kind === "add") {
      await Promise.all(
        last.items.map((it) => deleteDoc(doc(db, "project_whiteboards", it.id)))
      );
      showToast("Undo: item dibatalkan.");
    } else if (last.kind === "delete") {
      await Promise.all(
        last.items.map((it) => {
          const data: any = { ...it };
          delete data.id;
          return setDoc(doc(db, "project_whiteboards", it.id), data);
        })
      );
      showToast("Undo: item dikembalikan.");
    } else if (last.kind === "batch_move" && last.beforePositions) {
      await Promise.all(
        last.beforePositions.map((p) =>
          handleUpdateItemField(p.id, { x: p.x, y: p.y })
        )
      );
      showToast("Undo: posisi dikembalikan.");
    }
  };

  const handleRedo = async () => {
    if (redoStack.length === 0) return showToast("Tidak ada aksi untuk Redo.");
    const last = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-24), last]);

    if (last.kind === "add") {
      await Promise.all(
        last.items.map((it) => {
          const data: any = { ...it };
          delete data.id;
          return setDoc(doc(db, "project_whiteboards", it.id), data);
        })
      );
      showToast("Redo: item ditambahkan kembali.");
    } else if (last.kind === "delete") {
      await Promise.all(
        last.items.map((it) => deleteDoc(doc(db, "project_whiteboards", it.id)))
      );
      showToast("Redo: item dihapus kembali.");
    } else if (last.kind === "batch_move" && last.afterPositions) {
      await Promise.all(
        last.afterPositions.map((p) =>
          handleUpdateItemField(p.id, { x: p.x, y: p.y })
        )
      );
      showToast("Redo: posisi diterapkan kembali.");
    }
  };

  const handleSelectItem = (item: BoardItem, shiftKey: boolean) => {
    const groupIds = expandGroupSelection(item, items);
    if (shiftKey) {
      setSelectedIds((prev) => {
        const alreadyAll = groupIds.every((id) => prev.indexOf(id) !== -1);
        const next = alreadyAll
          ? prev.filter((id) => groupIds.indexOf(id) === -1)
          : Array.from(new Set([...prev, ...groupIds]));
        setSelectedId(next[next.length - 1] || null);
        return next;
      });
    } else {
      setSelectedIds(groupIds);
      setSelectedId(item.id);
    }
  };

  const handleGroupSelected = async () => {
    if (selectedIds.length < 2) {
      showToast("Tahan Shift lalu klik minimal 2 objek untuk Group.");
      return;
    }
    const newGroupId = `grp_${Date.now()}`;
    await Promise.all(
      selectedIds.map((id) =>
        handleUpdateItemField(id, { groupId: newGroupId })
      )
    );
    showToast(`${selectedIds.length} objek digabung jadi 1 Group!`);
  };

  const handleUngroupSelected = async () => {
    if (selectedIds.length === 0) return;
    await Promise.all(
      selectedIds.map((id) => handleUpdateItemField(id, { groupId: null }))
    );
    showToast("Group dipecah (Ungroup).");
  };

  const handleCopySelected = () => {
    const targets = items.filter(
      (it) => selectedIds.indexOf(it.id) !== -1 && it.type !== "stroke"
    );
    if (targets.length === 0) return;
    setClipboardItems(targets);
    showToast(`${targets.length} objek disalin (Ctrl+V untuk tempel).`);
  };

  const handlePasteInternalClipboard = async () => {
    if (clipboardItems.length === 0) return;
    const created: BoardItem[] = [];
    const newGroupId = clipboardItems.length > 1 ? `grp_${Date.now()}` : null;
    for (let i = 0; i < clipboardItems.length; i++) {
      const src = clipboardItems[i];
      const clone: any = { ...src };
      delete clone.id;
      clone.boardId = activeBoardId;
      clone.x = Math.round((src.x || 0) + 28);
      clone.y = Math.round((src.y || 0) + 28);
      clone.locked = false;
      clone.groupId = src.groupId ? newGroupId : null;
      clone.zIndex = getNextTopZIndex() + i;
      clone.createdAtMs = Date.now() + i;
      clone.createdAt = serverTimestamp();
      const ref = await addDoc(collection(db, "project_whiteboards"), clone);
      created.push({ ...clone, id: ref.id });
    }
    if (created.length > 0) {
      pushUndo({ kind: "add", items: created });
      setSelectedIds(created.map((c) => c.id));
      setSelectedId(created[created.length - 1].id);
      showToast(`${created.length} objek ditempel!`);
    }
  };

  const handleDuplicateSelected = async () => {
    const targets = items.filter(
      (it) => selectedIds.indexOf(it.id) !== -1 && it.type !== "stroke"
    );
    if (targets.length === 0) return;
    const created: BoardItem[] = [];
    for (let i = 0; i < targets.length; i++) {
      const clone: any = { ...targets[i] };
      delete clone.id;
      clone.x = Math.round((targets[i].x || 0) + 24);
      clone.y = Math.round((targets[i].y || 0) + 24);
      clone.locked = false;
      clone.zIndex = getNextTopZIndex() + i;
      clone.createdAtMs = Date.now() + i;
      clone.createdAt = serverTimestamp();
      const ref = await addDoc(collection(db, "project_whiteboards"), clone);
      created.push({ ...clone, id: ref.id });
    }
    if (created.length > 0) {
      pushUndo({ kind: "add", items: created });
      setSelectedIds(created.map((c) => c.id));
      setSelectedId(created[created.length - 1].id);
      showToast(`${created.length} objek diduplikat!`);
    }
  };

  const handleLayerOrder = async (
    item: BoardItem,
    mode: "front" | "back" | "up" | "down"
  ) => {
    const zValues = items
      .filter((i) => i.type !== "stroke")
      .map((i) => (typeof i.zIndex === "number" ? i.zIndex : 10));
    const maxZ = zValues.length > 0 ? Math.max.apply(null, zValues) : 10;
    const minZ = zValues.length > 0 ? Math.min.apply(null, zValues) : 10;
    const curZ = typeof item.zIndex === "number" ? item.zIndex : 10;
    let nextZ = curZ;
    if (mode === "front") nextZ = maxZ + 1;
    else if (mode === "back") nextZ = Math.max(1, minZ - 1);
    else if (mode === "up") nextZ = curZ + 1;
    else if (mode === "down") nextZ = Math.max(1, curZ - 1);
    await handleUpdateItemField(item.id, { zIndex: nextZ });
  };

  const handleAlignItemToSheet = async (
    item: BoardItem,
    align: "left" | "centerX" | "right" | "top" | "centerY" | "bottom"
  ) => {
    if (item.locked) return;
    const w = item.width || 240;
    const h = item.height || 160;
    const pIdx = getPageIndexAtPoint(
      item.x + w / 2,
      item.y + h / 2,
      paperW,
      paperH,
      PAGE_GAP,
      GRID_SIZE,
      pageCount,
      includeCoverPage
    );
    const origin = getPageOrigin(pIdx, paperW, paperH, PAGE_GAP, GRID_SIZE);
    const topPad = pIdx >= 0 && showPageHeader ? PAGE_HEADER_PX + 16 : 24;
    const usableH = pIdx === -1 ? paperH : paperH - footerHeightPx;
    const pad = 24;

    if (align === "left")
      await handleUpdateItemField(item.id, { x: origin.x + pad });
    else if (align === "centerX")
      await handleUpdateItemField(item.id, {
        x: Math.round(origin.x + (paperW - w) / 2),
      });
    else if (align === "right")
      await handleUpdateItemField(item.id, { x: origin.x + paperW - w - pad });
    else if (align === "top")
      await handleUpdateItemField(item.id, { y: origin.y + topPad });
    else if (align === "centerY")
      await handleUpdateItemField(item.id, {
        y: Math.round(origin.y + topPad + (usableH - topPad - h) / 2),
      });
    else if (align === "bottom")
      await handleUpdateItemField(item.id, {
        y: Math.max(origin.y + topPad, origin.y + usableH - h - pad),
      });
  };

  const handleAddPolygonVertexAtEdge = async (
    item: BoardItem,
    edgeIdx: number
  ) => {
    if (item.locked) return;
    const pts = getPolygonPoints(item);
    const a = pts[edgeIdx];
    const b = pts[(edgeIdx + 1) % pts.length];
    const mid: Point = {
      x: Math.round((a.x + b.x) / 2),
      y: Math.round((a.y + b.y) / 2),
    };
    const nextPts = [
      ...pts.slice(0, edgeIdx + 1),
      mid,
      ...pts.slice(edgeIdx + 1),
    ];
    await handleUpdateItemField(item.id, { points: nextPts });
    showToast(`Titik sudut ditambahkan (total ${nextPts.length}).`);
  };

  const handleRemovePolygonVertex = async (
    item: BoardItem,
    vertexIdx: number
  ) => {
    if (item.locked) return;
    const pts = getPolygonPoints(item);
    if (pts.length <= 3)
      return showToast("Poligon minimal memiliki 3 titik sudut.");
    const norm = normalizePolygonBox(
      item.x,
      item.y,
      pts.filter((_, i) => i !== vertexIdx)
    );
    await handleUpdateItemField(item.id, norm);
  };

  const handleScalePolygonDimension = async (
    item: BoardItem,
    nextW: number,
    nextH: number
  ) => {
    const oldW = Math.max(24, item.width || 240);
    const oldH = Math.max(24, item.height || 170);
    const pts = getPolygonPoints(item).map((p) => ({
      x: Math.round((p.x * nextW) / oldW),
      y: Math.round((p.y * nextH) / oldH),
    }));
    await handleUpdateItemField(item.id, {
      width: nextW,
      height: nextH,
      points: pts,
    });
  };

  const saveImageToBoard = async (
    srcUrl: string,
    title: string,
    pos: Point,
    width = 360,
    height = 240
  ) => {
    const { snapToGrid: curSnap, activeBoardId: curBoard } = panZoomRef.current;
    const payload: any = {
      projectId: project.id,
      boardId: curBoard,
      type: "image",
      x: snapVal(pos.x, curSnap),
      y: snapVal(pos.y, curSnap),
      width: snapVal(width, curSnap),
      height: snapVal(height, curSnap),
      rotation: 0,
      opacity: 1,
      zIndex: getNextTopZIndex(),
      content: srcUrl,
      title: title || getBoardDisplayLabel(curBoard, customBoards),
      crop: null,
      locked: false,
      authorName: senderName,
      authorEmail: (currentUser?.email || "").toLowerCase(),
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, "project_whiteboards"), payload);
    pushUndo({ kind: "add", items: [{ ...payload, id: docRef.id }] });
    setTool("select");
    setSelectedId(docRef.id);
    setSelectedIds([docRef.id]);
  };

  const handleImageFiles = async (files: File[], dropWorldPos?: Point) => {
    const imageFiles = files.filter(
      (f) => f.type && f.type.indexOf("image/") === 0
    );
    if (imageFiles.length === 0) return;
    const qMode = panZoomRef.current.imageQuality;
    showToast(`Memproses ${imageFiles.length} foto...`);
    const basePos = dropWorldPos || getViewportCenterWorld();
    let ok = 0;
    for (let i = 0; i < imageFiles.length; i++) {
      try {
        const p = await processImageWithQuality(imageFiles[i], qMode);
        const cleanName = imageFiles[i].name
          ? imageFiles[i].name.replace(/\.[^/.]+$/, "")
          : "Foto Clipboard";
        await saveImageToBoard(
          p.dataUrl,
          cleanName,
          {
            x: basePos.x + (i % 3) * (p.width + 24),
            y: basePos.y + Math.floor(i / 3) * (p.height + 24),
          },
          p.width,
          p.height
        );
        ok++;
      } catch (err) {
        console.error("Gagal proses foto:", err);
      }
    }
    if (ok > 0) showToast(`${ok} foto berhasil ditempel!`);
  };

  // =========================================================================
  // IMPORT PDF KUALITAS TINGGI (SCALE 2.5x - 3.0x SETARA ~240-300 DPI)
  // =========================================================================
  const handlePdfUpload = async (file: File, dropWorldPos?: Point) => {
    if (!file || file.type !== "application/pdf") return;
    showToast("Merender PDF resolusi tinggi (harap tunggu)...");
    try {
      const pdfjsLib = await loadPdfJsLib();
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const totalPages = pdfDoc.numPages || 1;
      const maxPagesToImport = Math.min(totalPages, 12);
      const basePos = dropWorldPos || getViewportCenterWorld();
      const baseTitle = file.name.replace(/\.pdf$/i, "");

      for (let pageNum = 1; pageNum <= maxPagesToImport; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const unscaledViewport = page.getViewport({ scale: 1 });
        const targetMaxPx = 2200;
        const autoScale = Math.min(
          3.0,
          Math.max(
            2.0,
            targetMaxPx /
              Math.max(
                1,
                Math.max(unscaledViewport.width, unscaledViewport.height)
              )
          )
        );
        const viewport = page.getViewport({ scale: autoScale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;

        let q = 0.92;
        let dataUrl = canvas.toDataURL("image/jpeg", q);
        while (dataUrl.length > 780000 && q > 0.5) {
          q -= 0.08;
          dataUrl = canvas.toDataURL("image/jpeg", q);
        }

        const ratio = canvas.height / Math.max(1, canvas.width);
        const cardW = Math.min(640, Math.max(360, Math.round(paperW * 0.52)));
        const cardH = Math.max(180, Math.round(cardW * ratio));

        await saveImageToBoard(
          dataUrl,
          totalPages > 1 ? `${baseTitle} — Hal ${pageNum}` : baseTitle,
          {
            x: basePos.x + (pageNum - 1) * 36,
            y: basePos.y + (pageNum - 1) * 36,
          },
          cardW,
          cardH
        );
      }

      if (totalPages > maxPagesToImport) {
        showToast(
          `${maxPagesToImport} halaman pertama PDF berhasil ditempel tajam (dari ${totalPages} halaman).`
        );
      } else {
        showToast(
          `${maxPagesToImport} halaman PDF kualitas HD berhasil ditempel ke Whiteboard!`
        );
      }
    } catch (err) {
      console.error("Gagal memproses PDF:", err);
      alert(
        "Gagal memproses file PDF. Pastikan file PDF tidak dikunci password."
      );
    }
  };

  // =========================================================================
  // UPLOAD FILE FONT SENDIRI HINGGA 10 MB (.TTF, .OTF, .WOFF, .WOFF2)
  // =========================================================================
  const handleUploadCustomFont = async (file: File) => {
    if (!file) return;
    const MAX_FONT_BYTES = 10 * 1024 * 1024;
    if (file.size > MAX_FONT_BYTES) {
      alert("Ukuran file font maksimal 10 MB.");
      return;
    }
    const cleanName = file.name
      .replace(/\.[^/.]+$/, "")
      .replace(/[-_]+/g, " ")
      .replace(/[^a-zA-Z0-9 ]/g, "")
      .trim();
    if (!cleanName) return;

    showToast(`Memuat font "${cleanName}"...`);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      const entry: CustomFontEntry = { name: cleanName, dataUrl };

      await registerCustomFontFace(cleanName, dataUrl);
      await saveFontToIndexedDB(entry);

      if (dataUrl.length <= 720000) {
        try {
          await setDoc(doc(db, "studio_fonts", cleanName.toLowerCase()), {
            name: cleanName,
            dataUrl,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.error("Info sinkron font cloud:", err);
        }
      }

      setCustomFonts((prev) => mergeFontEntries(prev, [entry]));

      if (selectedItem && selectedItem.type === "text") {
        await handleUpdateItemField(selectedItem.id, {
          fontFamily: `'${cleanName}', sans-serif`,
        });
      }
      showToast(
        dataUrl.length <= 720000
          ? `Font "${cleanName}" terpasang & tersinkron ke seluruh tim!`
          : `Font "${cleanName}" (${(file.size / (1024 * 1024)).toFixed(
              1
            )} MB) berhasil dipasang!`
      );
    };
    reader.readAsDataURL(file);
  };

  // Keyboard Shortcuts Lengkap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isTyping =
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement).isContentEditable);
      if (
        isTyping ||
        cropTargetItem ||
        showCoverModal ||
        duplicateBoardTarget ||
        showSymbolModal ||
        showSiteMapModal
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if (e.key === "Escape") {
        setSelectedId(null);
        setSelectedIds([]);
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      if (mod && k === "z" && !e.shiftKey) {
        e.preventDefault();
        void handleUndo();
        return;
      }
      if ((mod && k === "y") || (mod && k === "z" && e.shiftKey)) {
        e.preventDefault();
        void handleRedo();
        return;
      }
      if (mod && k === "c") {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleCopySelected();
        }
        return;
      }
      if (mod && k === "d") {
        if (selectedIds.length > 0) {
          e.preventDefault();
          void handleDuplicateSelected();
        }
        return;
      }
      if (mod && k === "g") {
        e.preventDefault();
        if (e.shiftKey) void handleUngroupSelected();
        else void handleGroupSelected();
        return;
      }

      if (selectedIds.length === 0) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        void handleDeleteItemsByIds(selectedIds, true);
        return;
      }

      const step = e.shiftKey ? 12 : 2;
      let dx = 0;
      let dy = 0;
      if (e.key === "ArrowLeft") dx = -step;
      else if (e.key === "ArrowRight") dx = step;
      else if (e.key === "ArrowUp") dy = -step;
      else if (e.key === "ArrowDown") dy = step;

      if (dx !== 0 || dy !== 0) {
        e.preventDefault();
        const movables = items.filter(
          (it) => selectedIds.indexOf(it.id) !== -1 && !it.locked
        );
        void Promise.all(
          movables.map((m) =>
            handleUpdateItemField(m.id, { x: m.x + dx, y: m.y + dy })
          )
        );
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [
    selectedIds,
    items,
    undoStack,
    redoStack,
    clipboardItems,
    cropTargetItem,
    showCoverModal,
    duplicateBoardTarget,
    showSymbolModal,
    showSiteMapModal,
  ]);

  // Global Paste
  useEffect(() => {
    const handleGlobalPaste: EventListener = (event: Event) => {
      const e = event as ClipboardEvent;
      const activeEl = document.activeElement;
      const isTyping =
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement).isContentEditable);
      if (
        isTyping ||
        cropTargetItem ||
        showCoverModal ||
        duplicateBoardTarget ||
        showSymbolModal ||
        showSiteMapModal
      ) {
        return;
      }

      const clip = e.clipboardData;
      const pastedFiles: File[] = [];
      if (clip && clip.items) {
        for (let i = 0; i < clip.items.length; i++) {
          if (
            clip.items[i].type &&
            clip.items[i].type.indexOf("image/") === 0
          ) {
            const f = clip.items[i].getAsFile();
            if (f) pastedFiles.push(f);
          }
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        void handleImageFiles(pastedFiles);
        return;
      }

      const htmlData = clip ? clip.getData("text/html") : "";
      if (htmlData) {
        const imgMatch = htmlData.match(/<img[^>]+src=["']([^"']+)["']/i);
        if (imgMatch && imgMatch[1]) {
          e.preventDefault();
          void saveImageToBoard(
            convertDriveLink(imgMatch[1]),
            "Referensi Web",
            getViewportCenterWorld()
          );
          return;
        }
      }

      const textData = clip ? (clip.getData("text/plain") || "").trim() : "";
      if (
        textData &&
        /^https?:\/\//i.test(textData) &&
        (/\.(jpg|jpeg|png|webp|gif|bmp)(\?.*)?$/i.test(textData) ||
          textData.indexOf("drive.google.com") !== -1 ||
          textData.indexOf("lh3.googleusercontent.com") !== -1)
      ) {
        e.preventDefault();
        void saveImageToBoard(
          convertDriveLink(textData),
          "Referensi Web",
          getViewportCenterWorld()
        );
        return;
      }

      if (clipboardItems.length > 0) {
        e.preventDefault();
        void handlePasteInternalClipboard();
      }
    };

    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, [
    project.id,
    activeBoardId,
    clipboardItems,
    cropTargetItem,
    showCoverModal,
    duplicateBoardTarget,
    showSymbolModal,
    showSiteMapModal,
  ]);

  const handleExternalDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const types = Array.from(e.dataTransfer.types || []);
    if (
      types.indexOf("Files") !== -1 ||
      types.indexOf("text/uri-list") !== -1
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (!isDraggingExternal) setIsDraggingExternal(true);
    }
  };

  const handleExternalDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) setIsDraggingExternal(false);
  };

  const handleExternalDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingExternal(false);
    const dropPos = screenToWorld(e.clientX, e.clientY);
    const allFiles = Array.from(e.dataTransfer.files || []);
    const pdfFile = allFiles.find((f) => f.type === "application/pdf");
    if (pdfFile) {
      await handlePdfUpload(pdfFile, dropPos);
      return;
    }
    const droppedFiles = allFiles.filter(
      (f) => f.type && f.type.indexOf("image/") === 0
    );
    if (droppedFiles.length > 0) {
      await handleImageFiles(droppedFiles, dropPos);
      return;
    }
    const uriData = (
      e.dataTransfer.getData("text/uri-list") ||
      e.dataTransfer.getData("text/plain") ||
      ""
    ).trim();
    if (uriData && /^https?:\/\//i.test(uriData)) {
      await saveImageToBoard(
        convertDriveLink(uriData),
        "Referensi Web",
        dropPos
      );
    }
  };

  const handleAutoArrangePhotosGrid = async () => {
    const photos = items.filter((i) => {
      if (i.type !== "image" || i.locked) return false;
      const pIdx = getPageIndexAtPoint(
        i.x + (i.width || 360) / 2,
        i.y + (i.height || 240) / 2,
        paperW,
        paperH,
        PAGE_GAP,
        GRID_SIZE,
        pageCount,
        includeCoverPage
      );
      return pIdx >= 0;
    });
    if (photos.length === 0)
      return showToast("Belum ada foto/PDF tidak terkunci untuk dirapikan.");

    const buckets: BoardItem[][] = [];
    for (let p = 0; p < pageCount; p++) buckets.push([]);
    photos.forEach((photo) => {
      const idx = getPageIndexAtPoint(
        photo.x + (photo.width || 360) / 2,
        photo.y + (photo.height || 240) / 2,
        paperW,
        paperH,
        PAGE_GAP,
        GRID_SIZE,
        pageCount,
        includeCoverPage
      );
      if (idx >= 0 && idx < pageCount) buckets[idx].push(photo);
    });

    const padX = 24;
    const topPad = showPageHeader ? PAGE_HEADER_PX + 20 : 24;
    const gap = 24;
    const usableW = paperW - padX * 2;
    const usableH = paperH - footerHeightPx - topPad - 24;
    const updates: Promise<void>[] = [];

    buckets.forEach((pagePhotos, pageIdx) => {
      if (pagePhotos.length === 0) return;
      const cols =
        pagePhotos.length === 1
          ? 1
          : paperOrientation === "landscape"
          ? pagePhotos.length <= 2
            ? 2
            : pagePhotos.length <= 6
            ? 3
            : 4
          : pagePhotos.length <= 4
          ? 2
          : 3;
      const rows = Math.ceil(pagePhotos.length / cols);
      const cellW = Math.max(
        168,
        Math.floor((usableW - gap * (cols - 1)) / cols)
      );
      const maxCellH = Math.floor((usableH - gap * (rows - 1)) / rows);
      const cellH = Math.max(144, Math.min(Math.round(cellW * 0.78), maxCellH));
      const origin = getPageOrigin(
        pageIdx,
        paperW,
        paperH,
        PAGE_GAP,
        GRID_SIZE
      );

      pagePhotos.forEach((photo, idx) => {
        updates.push(
          handleUpdateItemField(photo.id, {
            x: snapVal(origin.x + padX + (idx % cols) * (cellW + gap)),
            y: snapVal(
              origin.y + topPad + Math.floor(idx / cols) * (cellH + gap)
            ),
            width: snapVal(cellW),
            height: snapVal(cellH),
          })
        );
      });
    });

    await Promise.all(updates);
    showToast("Semua foto & halaman PDF sudah rapi sejajar!");
  };

  // Export PDF dengan pilihan resolusi DPI (150 / 240 / 300 / 400 DPI)
  const handleExportPDF = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    showToast(
      `Menyiapkan PDF resolusi ${pdfDpi} DPI (${totalPdfSheets} lembar)...`
    );

    try {
      const framesList = items.filter((i) => i.type === "frame");
      const cardsList = items
        .filter(
          (i) =>
            i.type === "sticky" ||
            i.type === "image" ||
            i.type === "text" ||
            i.type === "symbol" ||
            i.type === "hatch" ||
            i.type === "polygon"
        )
        .sort((a, b) => (a.zIndex || 10) - (b.zIndex || 10));
      const strokesList = items.filter((i) => i.type === "stroke");

      const dpiScale = pdfDpi / 96;
      const targetPixelW = Math.round((paperWMm / 25.4) * pdfDpi);
      const targetPixelH = Math.round((paperHMm / 25.4) * pdfDpi);

      const pctX = (x: number) => ((x / paperW) * 100).toFixed(4) + "%";
      const pctY = (y: number) => ((y / paperH) * 100).toFixed(4) + "%";
      const pctW = (w: number) => ((w / paperW) * 100).toFixed(4) + "%";
      const pctH = (h: number) => ((h / paperH) * 100).toFixed(4) + "%";

      const todayIndo = new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      const customFontCss = customFonts
        .map((f) => {
          const resolvedUrl = f.dataUrl.startsWith("/")
            ? `${window.location.origin}${f.dataUrl}`
            : f.dataUrl;
          return `@font-face{font-family:'${escapeHtml(
            f.name
          )}';src:url('${resolvedUrl}');}`;
        })
        .join("");

      const boardLabelFooter = getBoardDisplayLabel(
        activeBoardId,
        customBoards
      );
      const footerScale = spec.footerPx / 48;
      const strokesHtml = strokesList
        .map(
          (s) =>
            `<path d="${pointsToSmoothSvgPath(
              s.points || []
            )}" fill="none" stroke="${s.color || "#dc2626"}" stroke-width="${
              s.strokeWidth || 3
            }" stroke-linecap="round" stroke-linejoin="round" />`
        )
        .join("");

      const buildOverlaysForOrigin = (origin: Point, pageKey: string) => {
        const pageLeft = origin.x;
        const pageTop = origin.y;
        const pageRight = pageLeft + paperW;
        const pageBottom = pageTop + paperH;

        const pageFramesHtml = framesList
          .filter((f) => {
            const w = f.width || 504;
            const h = f.height || 360;
            return (
              f.x + w > pageLeft &&
              f.x < pageRight &&
              f.y + h > pageTop &&
              f.y < pageBottom
            );
          })
          .map((f) => {
            const w = f.width || 504;
            const h = f.height || 360;
            return `<div style="position:absolute;left:${pctX(
              f.x - pageLeft
            )};top:${pctY(f.y - pageTop)};width:${pctW(w)};height:${pctH(
              h
            )};background:rgba(255,255,255,0.65);border:1px dashed #c4c4c4;box-sizing:border-box;overflow:hidden;z-index:5;"><div style="padding:4px 8px;font-size:10px;font-weight:700;text-transform:uppercase;color:#525252;">${escapeHtml(
              f.title || "Area Zona"
            )}</div></div>`;
          })
          .join("");

        const pageCardsHtml = cardsList
          .filter((c) => {
            const w = c.width || 360;
            const h = c.height || 240;
            return (
              c.x + w > pageLeft &&
              c.x < pageRight &&
              c.y + h > pageTop &&
              c.y < pageBottom
            );
          })
          .map((c, idx) => {
            const relX = c.x - pageLeft;
            const relY = c.y - pageTop;
            const zIdx = 15 + idx;
            const op = typeof c.opacity === "number" ? c.opacity : 1;
            const rot = c.rotation || 0;
            const sx = c.flipX ? -1 : 1;
            const sy = c.flipY ? -1 : 1;
            const tf = `rotate(${rot}deg) scale(${sx}, ${sy})`;

            if (c.type === "polygon") {
              return `<div style="position:absolute;left:${pctX(
                relX
              )};top:${pctY(relY)};width:${pctW(c.width || 240)};height:${pctH(
                c.height || 170
              )};opacity:${op};transform:${tf};z-index:${zIdx};overflow:visible;">${renderPolygonSvgForPdf(
                c,
                `pdfpat_${pageKey}_${idx}`
              )}</div>`;
            }
            if (c.type === "hatch") {
              const col = c.color || "#dc2626";
              const hCss = getHatchCss(c.hatchPattern || "diagonal", col);
              const bgParts: string[] = [];
              if (hCss.backgroundColor)
                bgParts.push(`background-color:${hCss.backgroundColor}`);
              if (hCss.backgroundImage)
                bgParts.push(`background-image:${hCss.backgroundImage}`);
              if (hCss.backgroundSize)
                bgParts.push(`background-size:${hCss.backgroundSize}`);
              const badge = c.content
                ? `<div style="background:rgba(255,255,255,0.88);color:${escapeHtml(
                    col
                  )};border:1px solid ${escapeHtml(
                    col
                  )};padding:2px 8px;font-size:10px;font-weight:700;text-transform:uppercase;">${escapeHtml(
                    c.content
                  )}</div>`
                : "";
              return `<div style="position:absolute;left:${pctX(
                relX
              )};top:${pctY(relY)};width:${pctW(c.width || 240)};height:${pctH(
                c.height || 168
              )};opacity:${op};transform:${tf};border:${
                c.strokeWidth || 2
              }px solid ${escapeHtml(col)};${bgParts.join(
                ";"
              )};display:flex;align-items:center;justify-content:center;box-sizing:border-box;z-index:${zIdx};">${badge}</div>`;
            }
            if (c.type === "symbol") {
              const def = getSymbolDef(c.symbolId);
              return `<div style="position:absolute;left:${pctX(
                relX
              )};top:${pctY(relY)};width:${pctW(
                c.width || def.defaultW
              )};height:${pctH(
                c.height || def.defaultH
              )};opacity:${op};display:flex;align-items:center;justify-content:center;transform:${tf};z-index:${zIdx};">${renderSymbolSvgString(
                def.id,
                c.content !== undefined ? c.content : def.defaultText,
                c.text2 !== undefined ? c.text2 : def.defaultText2 || "",
                c.text3 !== undefined ? c.text3 : def.defaultText3 || "",
                c.color || "#171717",
                c.strokeWidth || 2
              )}</div>`;
            }
            if (c.type === "image") {
              const w = c.width || 360;
              const h = c.height || 240;
              const crop = c.crop;
              let imgInner = `<img src="${escapeHtml(
                c.content || ""
              )}" style="width:100%;height:100%;object-fit:contain;display:block;image-rendering:high-quality;" />`;
              if (crop && crop.w > 0 && crop.h > 0) {
                const { fitW, fitH } = computeFittedCropBox(
                  w,
                  h,
                  crop.aspect || 1
                );
                imgInner = `<div style="position:relative;width:${(
                  (fitW / w) *
                  100
                ).toFixed(3)}%;height:${((fitH / h) * 100).toFixed(
                  3
                )}%;overflow:hidden;"><img src="${escapeHtml(
                  c.content || ""
                )}" style="position:absolute;width:${(
                  (100 / crop.w) *
                  100
                ).toFixed(3)}%;height:${((100 / crop.h) * 100).toFixed(
                  3
                )}%;left:${((-crop.x / crop.w) * 100).toFixed(3)}%;top:${(
                  (-crop.y / crop.h) *
                  100
                ).toFixed(
                  3
                )}%;max-width:none;max-height:none;display:block;image-rendering:high-quality;" /></div>`;
              }
              return `<div style="position:absolute;left:${pctX(
                relX
              )};top:${pctY(relY)};width:${pctW(w)};height:${pctH(
                h
              )};opacity:${op};transform:${tf};display:flex;align-items:center;justify-content:center;overflow:hidden;z-index:${zIdx};">${imgInner}</div>`;
            }
            if (c.type === "sticky") {
              const pal =
                STICKY_COLORS.find((p) => p.id === c.color) || STICKY_COLORS[0];
              return `<div style="position:absolute;left:${pctX(
                relX
              )};top:${pctY(relY)};width:${pctW(c.width || 216)};height:${pctH(
                c.height || 168
              )};opacity:${op};transform:rotate(${rot}deg);background:${
                pal.bg
              };border:1.5px solid ${
                pal.border
              };box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;z-index:${zIdx};"><div style="padding:4px 8px;border-bottom:1px solid rgba(0,0,0,0.1);font-size:9px;font-weight:600;">${escapeHtml(
                c.authorName || "Tim"
              )}</div><div style="padding:7px 9px;font-size:11px;white-space:pre-wrap;">${escapeHtml(
                c.content || ""
              )}</div></div>`;
            }

            const tw = c.width || 280;
            const fFam = escapeHtml(c.fontFamily || "Inter, Arial, sans-serif");
            const fWeight = c.fontWeight || "bold";
            const fStyle = c.fontStyle || "normal";
            const tDec = getTextDecorationValue(c);
            const tAlign = c.textAlign || "left";
            return `<div style="position:absolute;left:${pctX(relX)};top:${pctY(
              relY
            )};width:${pctW(
              tw
            )};opacity:${op};transform:rotate(${rot}deg);padding:4px 8px;font-family:${fFam};font-size:${
              c.fontSize || 20
            }px;font-weight:${fWeight};font-style:${fStyle};text-decoration:${tDec};text-align:${tAlign};line-height:1.35;color:${escapeHtml(
              c.color || "#171717"
            )};white-space:pre-wrap;word-break:break-word;z-index:${zIdx};">${escapeHtml(
              c.content || ""
            )}</div>`;
          })
          .join("");

        return `${pageFramesHtml}${pageCardsHtml}<svg viewBox="${pageLeft} ${pageTop} ${paperW} ${paperH}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:900;">${strokesHtml}</svg>`;
      };

      const sheetsHtml: string[] = [];
      if (includeCoverPage) {
        const padMm = Math.round(Math.min(paperWMm, paperHMm) * 0.11);
        const logoMm = Math.max(12, Math.round(14 * coverScale));
        const coverOrigin = getPageOrigin(
          -1,
          paperW,
          paperH,
          PAGE_GAP,
          GRID_SIZE
        );
        sheetsHtml.push(`
          <div class="sheet" style="background:${safeCoverBg};color:${coverTextMain};page-break-after:always;break-after:page;">
            <div style="position:absolute;inset:0;padding:${padMm}mm;display:flex;flex-direction:column;justify-content:space-between;z-index:2;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <div style="font-size:${Math.max(
                  8,
                  Math.round(8.5 * coverScale)
                )}pt;letter-spacing:3px;text-transform:uppercase;color:${coverTextMuted};">${escapeHtml(
          customFooterStudio
        )} — ARCHITECTURE &amp; INTERIOR</div>
                <div style="font-size:${Math.max(
                  8,
                  Math.round(8.5 * coverScale)
                )}pt;letter-spacing:2px;text-transform:uppercase;color:${coverTextMuted};">${escapeHtml(
          project.category || ""
        )}</div>
              </div>
              <div style="margin:auto 0;max-width:85%;">
                <div style="font-size:${Math.max(
                  10,
                  Math.round(11 * coverScale)
                )}pt;letter-spacing:0.28em;text-transform:uppercase;color:${coverTextMuted};margin-bottom:${Math.round(
          5 * coverScale
        )}mm;">${escapeHtml(displayCoverSubtitle)}</div>
                <div style="font-size:${Math.max(
                  28,
                  Math.round(38 * coverScale)
                )}pt;line-height:1.08;letter-spacing:0.06em;text-transform:uppercase;font-weight:700;color:${coverTextMain};">${escapeHtml(
          displayCoverTitle
        )}</div>
                <div style="width:${Math.round(
                  28 * coverScale
                )}mm;height:1.5px;background:${coverTextMain};margin:${Math.round(
          8 * coverScale
        )}mm 0 ${Math.round(5 * coverScale)}mm 0;"></div>
                <div style="font-size:${Math.max(
                  11,
                  Math.round(12 * coverScale)
                )}pt;letter-spacing:0.24em;color:${coverTextMuted};">${escapeHtml(
          displayCoverDate
        )}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid ${coverLineColor};padding-top:${Math.round(
          5 * coverScale
        )}mm;">
                <div style="font-size:${Math.max(
                  7.5,
                  Math.round(8 * coverScale)
                )}pt;letter-spacing:1.5px;text-transform:uppercase;color:${coverTextMuted};">PEKANBARU, RIAU — INDONESIA</div>
                <img src="${STUDIO_LOGO_URL}" style="height:${logoMm}mm;width:auto;object-fit:contain;background:transparent;" />
              </div>
            </div>
            ${buildOverlaysForOrigin(coverOrigin, "cover")}
          </div>
        `);
      }

      for (let p = 0; p < pageCount; p++) {
        const origin = getPageOrigin(p, paperW, paperH, PAGE_GAP, GRID_SIZE);
        const roomTitle = (pageTitles[p] || "").trim();
        const headerHtml =
          showPageHeader && roomTitle
            ? `<div style="position:absolute;left:0;right:0;top:0;height:${pctH(
                PAGE_HEADER_PX
              )};background:#ffffff;border-bottom:1.2px solid #d4d4d4;padding:0 ${Math.round(
                18 * footerScale
              )}px;display:flex;align-items:center;justify-content:space-between;z-index:950;"><div style="font-size:${Math.round(
                11 * footerScale
              )}px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#171717;">${escapeHtml(
                roomTitle
              )}</div><div style="font-size:${Math.round(
                9 * footerScale
              )}px;letter-spacing:1.5px;text-transform:uppercase;color:#737373;">${escapeHtml(
                boardLabelFooter
              )}</div></div>`
            : "";

        const footerHtml = includeStudioFooter
          ? `<div style="position:absolute;left:0;right:0;bottom:0;height:${pctH(
              footerHeightPx
            )};background:#ffffff;border-top:1.5px solid #171717;padding:0 ${Math.round(
              18 * footerScale
            )}px;display:flex;align-items:center;justify-content:space-between;z-index:950;"><div style="display:flex;align-items:center;gap:${Math.round(
              10 * footerScale
            )}px;"><img src="${STUDIO_LOGO_URL}" style="height:${Math.round(
              26 * footerScale
            )}px;width:auto;object-fit:contain;background:transparent;" /><div><div style="font-size:${Math.round(
              10 * footerScale
            )}px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#171717;">${escapeHtml(
              customFooterStudio
            )}</div><div style="font-size:${Math.round(
              8 * footerScale
            )}px;letter-spacing:1.2px;text-transform:uppercase;color:#737373;">${escapeHtml(
              customFooterSub
            )}</div></div></div><div style="text-align:center;"><div style="font-size:${Math.round(
              12 * footerScale
            )}px;font-weight:700;color:#171717;">${escapeHtml(
              project.name
            )} — ${escapeHtml(
              roomTitle || boardLabelFooter
            )}</div><div style="font-size:${Math.round(
              9 * footerScale
            )}px;color:#525252;">${escapeHtml(
              project.category || ""
            )} • ${escapeHtml(project.status || "-")} (${
              project.progress || 0
            }%)</div></div><div style="text-align:right;font-size:${Math.round(
              9 * footerScale
            )}px;color:#525252;"><div><strong>${
              spec.label
            }</strong> (${paperOrientation.toUpperCase()}) • <strong>Hal. ${
              p + 1
            } / ${pageCount}</strong></div><div>${todayIndo}</div></div></div>`
          : "";

        const pageBreakStyle =
          p < pageCount - 1
            ? "page-break-after:always;break-after:page;"
            : "page-break-after:auto;break-after:auto;";
        sheetsHtml.push(
          `<div class="sheet" style="${pageBreakStyle}">${buildOverlaysForOrigin(
            origin,
            `p${p}`
          )}${headerHtml}${footerHtml}</div>`
        );
      }

      const scaledPageWMm = Number((paperWMm * dpiScale).toFixed(2));
      const scaledPageHMm = Number((paperHMm * dpiScale).toFixed(2));

      const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8" /><title>${escapeHtml(
        boardLabelFooter
      )}_${escapeHtml(
        project.name
      )}_${pdfDpi}DPI</title><style>${customFontCss}@page{size:${scaledPageWMm}mm ${scaledPageHMm}mm;margin:0;}*{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;box-sizing:border-box;}html,body{margin:0;padding:0;background:#e5e5e5;font-family:Arial,Helvetica,sans-serif;display:flex;flex-direction:column;align-items:center;}img{image-rendering:-webkit-optimize-contrast;image-rendering:high-quality;}.toolbar-no-print{width:100%;background:#171717;color:#fff;padding:10px 20px;display:flex;justify-content:space-between;align-items:center;font-size:12px;position:sticky;top:0;z-index:100;}.toolbar-no-print button{background:#fff;color:#171717;border:none;padding:7px 14px;font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer;}.sheet{position:relative;width:${paperWMm}mm;height:${paperHMm}mm;background:#fff;overflow:hidden;margin:16px auto;box-shadow:0 8px 30px rgba(0,0,0,0.2);transform-origin:top left;}@media print{html,body{background:#fff;display:block;}.toolbar-no-print{display:none!important;}.sheet{margin:0;box-shadow:none;transform:scale(${dpiScale.toFixed(
        4
      )});page-break-inside:avoid;break-inside:avoid;}}</style></head><body><div class="toolbar-no-print"><div><strong>Pratinjau PDF (${escapeHtml(
        boardLabelFooter
      )}) — ${pdfDpi} DPI (${targetPixelW} × ${targetPixelH} px)</strong> • Aktifkan <em>Background graphics</em> saat Simpan PDF.</div><button onclick="window.print()">Cetak / Simpan PDF (${pdfDpi} DPI)</button></div>${sheetsHtml.join(
        ""
      )}<script>window.addEventListener('load',function(){var imgs=Array.prototype.slice.call(document.images);Promise.all(imgs.map(function(img){return img.complete?Promise.resolve():new Promise(function(r){img.onload=r;img.onerror=r;});})).then(function(){setTimeout(function(){window.print();},500);});});</script></body></html>`;

      const win = window.open("", "_blank");
      if (!win) {
        alert("Izinkan pop-up browser agar pratinjau Export PDF bisa terbuka.");
        return;
      }
      win.document.open();
      win.document.write(html);
      win.document.close();
    } finally {
      setExportingPdf(false);
    }
  };

  // Tambah Item Baru
  const addNewBoardItem = async (payload: any, toastText?: string) => {
    const full = {
      ...payload,
      projectId: project.id,
      boardId: activeBoardId,
      authorName: senderName,
      authorEmail: (currentUser?.email || "").toLowerCase(),
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, "project_whiteboards"), full);
    pushUndo({ kind: "add", items: [{ ...full, id: ref.id }] });
    setTool("select");
    setSelectedId(ref.id);
    setSelectedIds([ref.id]);
    if (toastText) showToast(toastText);
  };

  const handleAddSticky = async (colorId = "yellow") => {
    const pos = getViewportCenterWorld();
    await addNewBoardItem({
      type: "sticky",
      x: snapVal(pos.x),
      y: snapVal(pos.y),
      width: 216,
      height: 168,
      rotation: 0,
      opacity: 1,
      zIndex: getNextTopZIndex(),
      color: colorId,
      content: "",
      locked: false,
    });
  };

  const handleAddText = async (preset?: {
    label?: string;
    fontSize?: number;
    fontWeight?: "normal" | "bold";
    fontStyle?: "normal" | "italic";
    fontFamily?: string;
    width?: number;
    height?: number;
  }) => {
    const pos = getViewportCenterWorld();
    setShowInspector(true);
    await addNewBoardItem({
      type: "text",
      x: snapVal(pos.x),
      y: snapVal(pos.y),
      width: preset?.width || 312,
      height: preset?.height || 72,
      rotation: 0,
      opacity: 1,
      fontSize: preset?.fontSize || 20,
      fontFamily: preset?.fontFamily || "Inter, Arial, sans-serif",
      fontWeight: preset?.fontWeight || "bold",
      fontStyle: preset?.fontStyle || "normal",
      textUnderline: false,
      textStrike: false,
      textAlign: "left",
      color: "#171717",
      zIndex: getNextTopZIndex(),
      content: preset?.label || "Judul / Catatan",
      locked: false,
    });
  };

  const handleAddHatchZone = async () => {
    const pos = getViewportCenterWorld();
    setShowInspector(true);
    await addNewBoardItem(
      {
        type: "hatch",
        hatchPattern: "diagonal",
        x: snapVal(pos.x),
        y: snapVal(pos.y),
        width: 240,
        height: 168,
        rotation: 0,
        opacity: 0.85,
        strokeWidth: 2,
        zIndex: getNextTopZIndex(),
        color: "#dc2626",
        content: "ZONA TAPAK",
        locked: false,
      },
      "Zona Arsir ditambahkan!"
    );
  };

  const handleInsertSiteMap = async (dataUrl: string, title: string) => {
    const pos = getViewportCenterWorld();
    await addNewBoardItem(
      {
        type: "image",
        x: snapVal(pos.x - 160),
        y: snapVal(pos.y - 100),
        width: 672,
        height: 448,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        content: dataUrl,
        title,
        crop: null,
        locked: true,
      },
      "Citra peta ditempel & terkunci (Lock) di layer terbawah!"
    );
  };

  const handleAddSitePolygon = async () => {
    const pos = getViewportCenterWorld();
    setShowInspector(true);
    await addNewBoardItem(
      {
        type: "polygon",
        hatchPattern: "diagonal",
        x: snapVal(pos.x),
        y: snapVal(pos.y),
        width: 240,
        height: 170,
        points: [
          { x: 36, y: 0 },
          { x: 240, y: 24 },
          { x: 216, y: 170 },
          { x: 0, y: 146 },
        ],
        rotation: 0,
        opacity: 0.9,
        strokeWidth: 2.5,
        zIndex: getNextTopZIndex(),
        color: "#dc2626",
        content: "BATAS SITE",
        locked: false,
      },
      "Poligon Site ditempel — tarik bulatan putih untuk ubah bentuk tapak!"
    );
  };

  const handleAddFrame = async () => {
    const pos = getViewportCenterWorld();
    await addNewBoardItem({
      type: "frame",
      x: snapVal(pos.x - 96),
      y: snapVal(pos.y - 72),
      width: 504,
      height: 360,
      zIndex: 5,
      title: "Area Zona",
      locked: false,
    });
  };

  const handleInsertArchSymbol = async (
    symId: ArchSymbolId,
    text1: string,
    text2: string,
    text3: string,
    color: string
  ) => {
    const def = getSymbolDef(symId);
    const pos = getViewportCenterWorld();
    setShowSymbolModal(false);
    setShowInspector(true);
    await addNewBoardItem(
      {
        type: "symbol",
        symbolId: symId,
        x: snapVal(pos.x),
        y: snapVal(pos.y),
        width: def.defaultW,
        height: def.defaultH,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        strokeWidth: 2,
        zIndex: getNextTopZIndex(),
        content: text1,
        text2,
        text3,
        color: color || "#171717",
        locked: false,
      },
      `Simbol "${def.label}" ditempel!`
    );
  };

  const handleAddImageByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrlInput.trim()) return;
    await saveImageToBoard(
      convertDriveLink(imageUrlInput),
      imageCaptionInput.trim() ||
        getBoardDisplayLabel(activeBoardId, customBoards),
      getViewportCenterWorld()
    );
    setImageUrlInput("");
    setImageCaptionInput("");
    setShowImageModal(false);
    showToast("Foto berhasil ditambahkan!");
  };

  const handleClearAllStrokes = async () => {
    const strokesToDel = items.filter((i) => i.type === "stroke");
    if (strokesToDel.length === 0) return;
    if (
      !window.confirm(
        `Hapus semua ${strokesToDel.length} coretan pena di papan ini?`
      )
    )
      return;
    await Promise.all(
      strokesToDel.map((s) => deleteDoc(doc(db, "project_whiteboards", s.id)))
    );
  };

  const handleSaveCrop = async (
    crop: ImageCrop | null,
    nextWidth?: number,
    nextHeight?: number
  ) => {
    if (!cropTargetItem) return;
    const patch: Partial<BoardItem> = { crop };
    if (typeof nextWidth === "number") patch.width = snapVal(nextWidth);
    if (typeof nextHeight === "number") patch.height = snapVal(nextHeight);
    await handleUpdateItemField(cropTargetItem.id, patch);
    setCropTargetItem(null);
    showToast(crop ? "Foto berhasil di-crop!" : "Crop dikembalikan penuh.");
  };

  // =========================================================================
  // POINTER & MULTI-TOUCH HANDLERS
  // =========================================================================
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "pen") {
      e.preventDefault();
      if (tool === "eraser") return;
      setActiveStroke([screenToWorld(e.clientX, e.clientY)]);
      return;
    }

    if (e.pointerType === "touch") {
      const mt = multiTouchRef.current;
      mt.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const count = mt.activeTouches.size;
      if (count === 1) {
        mt.maxTouchCount = 1;
        mt.gestureStartTime = Date.now();
        mt.movedSignificantly = false;
        isPinchingRef.current = false;
        setIsPanning(true);
        panStartRef.current = {
          clientX: e.clientX,
          clientY: e.clientY,
          origX: pan.x,
          origY: pan.y,
        };
      } else {
        mt.maxTouchCount = Math.max(mt.maxTouchCount, count);
        setIsPanning(false);
        panStartRef.current = null;
        if (count === 2) {
          isPinchingRef.current = true;
          const pts = Array.from(mt.activeTouches.values());
          mt.initialPinchDist = getTouchDistance(pts[0], pts[1]);
          mt.initialMidpoint = getTouchMidpoint(pts[0], pts[1]);
          mt.initialPan = { ...pan };
          mt.initialZoom = zoom;
        }
      }
      return;
    }

    if (tool === "pan" || spacePressed || e.button === 1) {
      e.preventDefault();
      setIsPanning(true);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      return;
    }
    if (tool === "pen") {
      e.preventDefault();
      setActiveStroke([screenToWorld(e.clientX, e.clientY)]);
      return;
    }
    if (tool === "select") {
      setSelectedId(null);
      setSelectedIds([]);
      setIsPanning(true);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") {
      const mt = multiTouchRef.current;
      if (mt.activeTouches.has(e.pointerId)) {
        const prevPt = mt.activeTouches.get(e.pointerId)!;
        if (
          Math.abs(e.clientX - prevPt.x) > 8 ||
          Math.abs(e.clientY - prevPt.y) > 8
        ) {
          mt.movedSignificantly = true;
        }
        mt.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (
        mt.activeTouches.size >= 2 &&
        isPinchingRef.current &&
        viewportRef.current
      ) {
        const pts = Array.from(mt.activeTouches.values());
        const curDist = getTouchDistance(pts[0], pts[1]);
        const curMid = getTouchMidpoint(pts[0], pts[1]);
        const rect = viewportRef.current.getBoundingClientRect();
        const tf = computePinchZoomTransform(
          mt,
          curMid,
          curDist,
          rect.left,
          rect.top
        );
        setZoom(tf.zoom);
        setPan(tf.pan);
        return;
      }
    }

    if (isPanning && panStartRef.current) {
      setPan({
        x:
          panStartRef.current.origX + (e.clientX - panStartRef.current.clientX),
        y:
          panStartRef.current.origY + (e.clientY - panStartRef.current.clientY),
      });
      return;
    }

    if (activeStroke && (tool === "pen" || e.pointerType === "pen")) {
      const pt = screenToWorld(e.clientX, e.clientY);
      if (panZoomRef.current.straightLineMode) {
        const snapped = snapStraightLinePoint(activeStroke[0], pt, 15);
        setActiveStroke([activeStroke[0], snapped]);
      } else {
        const last = activeStroke[activeStroke.length - 1];
        const dx = pt.x - last.x;
        const dy = pt.y - last.y;
        if (Math.sqrt(dx * dx + dy * dy) > 2.2) {
          setActiveStroke([...activeStroke, pt]);
        }
      }
      return;
    }

    if (vertexDragState) {
      const dx = (e.clientX - vertexDragState.startClientX) / zoom;
      const dy = (e.clientY - vertexDragState.startClientY) / zoom;
      const nextPts = vertexDragState.origPoints.map((p, i) =>
        i === vertexDragState.vertexIdx
          ? { x: Math.round(p.x + dx), y: Math.round(p.y + dy) }
          : p
      );
      setLocalOverrides((prev) => ({
        ...prev,
        [vertexDragState.id]: { ...prev[vertexDragState.id], points: nextPts },
      }));
      return;
    }

    if (dragState) {
      const rawDx = (e.clientX - dragState.startClientX) / zoom;
      const rawDy = (e.clientY - dragState.startClientY) / zoom;
      let leadX = snapVal(dragState.leadOrigX + rawDx);
      let leadY = snapVal(dragState.leadOrigY + rawDy);

      if (panZoomRef.current.smartAlignEnabled) {
        const movingIds = dragState.movingOrigins.map((m) => m.id);
        const aligned = computeSmartAlignment(
          movingIds,
          leadX,
          leadY,
          dragState.leadW,
          dragState.leadH,
          items
        );
        leadX = aligned.x;
        leadY = aligned.y;
        setActiveGuides(aligned.guides);
      } else {
        setActiveGuides([]);
      }

      const finalDx = leadX - dragState.leadOrigX;
      const finalDy = leadY - dragState.leadOrigY;
      setLocalOverrides((prev) => {
        const next = { ...prev };
        dragState.movingOrigins.forEach((m) => {
          next[m.id] = { ...next[m.id], x: m.x + finalDx, y: m.y + finalDy };
        });
        return next;
      });
      return;
    }

    if (resizeState) {
      const dx = (e.clientX - resizeState.startClientX) / zoom;
      const dy = (e.clientY - resizeState.startClientY) / zoom;
      setLocalOverrides((prev) => ({
        ...prev,
        [resizeState.id]: {
          ...prev[resizeState.id],
          width: Math.max(36, snapVal(resizeState.origW + dx)),
          height: Math.max(36, snapVal(resizeState.origH + dy)),
        },
      }));
    }
  };

  const handleCanvasPointerUp = async (
    e?: React.PointerEvent<HTMLDivElement>
  ) => {
    setActiveGuides([]);

    if (e && e.pointerType === "touch") {
      const mt = multiTouchRef.current;
      mt.activeTouches.delete(e.pointerId);
      if (mt.activeTouches.size === 0) {
        const elapsed = Date.now() - mt.gestureStartTime;
        const maxT = mt.maxTouchCount;
        const moved = mt.movedSignificantly;
        isPinchingRef.current = false;
        mt.maxTouchCount = 0;

        if (!moved && elapsed < 280) {
          if (maxT === 2) void handleUndo();
          else if (maxT === 3) void handleRedo();
        }
      }
    }

    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
    }

    if (activeStroke) {
      const strokeToSave = activeStroke;
      setActiveStroke(null);
      if (strokeToSave.length > 1) {
        const payload: any = {
          projectId: project.id,
          boardId: activeBoardId,
          type: "stroke",
          x: 0,
          y: 0,
          color: penColor,
          strokeWidth: penWidth,
          points: strokeToSave.map((p) => ({
            x: Math.round(p.x * 10) / 10,
            y: Math.round(p.y * 10) / 10,
          })),
          authorName: senderName,
          authorEmail: (currentUser?.email || "").toLowerCase(),
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
        };
        try {
          const ref = await addDoc(
            collection(db, "project_whiteboards"),
            payload
          );
          pushUndo({ kind: "add", items: [{ ...payload, id: ref.id }] });
        } catch (err) {
          console.error("Gagal menyimpan coretan:", err);
        }
      }
    }

    if (vertexDragState) {
      const { id, origX, origY } = vertexDragState;
      const ov = localOverrides[id];
      setVertexDragState(null);
      if (ov && Array.isArray(ov.points) && ov.points.length >= 3) {
        await handleUpdateItemField(
          id,
          normalizePolygonBox(origX, origY, ov.points)
        );
      }
      setLocalOverrides((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }

    if (dragState) {
      const origins = dragState.movingOrigins;
      const afterPositions: { id: string; x: number; y: number }[] = [];
      setDragState(null);
      const promises: Promise<void>[] = [];
      origins.forEach((m) => {
        const ov = localOverrides[m.id];
        if (ov && typeof ov.x === "number" && typeof ov.y === "number") {
          afterPositions.push({ id: m.id, x: ov.x, y: ov.y });
          promises.push(handleUpdateItemField(m.id, { x: ov.x, y: ov.y }));
        }
      });
      if (afterPositions.length > 0) {
        pushUndo({
          kind: "batch_move",
          items: [],
          beforePositions: origins,
          afterPositions,
        });
        await Promise.all(promises);
      }
      setLocalOverrides((prev) => {
        const next = { ...prev };
        origins.forEach((m) => delete next[m.id]);
        return next;
      });
    }

    if (resizeState) {
      const id = resizeState.id;
      const ov = localOverrides[id];
      setResizeState(null);
      if (ov && typeof ov.width === "number" && typeof ov.height === "number") {
        await handleUpdateItemField(id, { width: ov.width, height: ov.height });
      }
      setLocalOverrides((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoom((prev) =>
        Math.min(2.5, Math.max(0.1, Number((prev * factor).toFixed(2))))
      );
    }
  };

  const startMultiItemDrag = (
    e: React.PointerEvent,
    item: BoardItem,
    w: number,
    h: number
  ) => {
    if (isDrawingOrPanningMode || spacePressed || e.pointerType === "pen")
      return;
    e.stopPropagation();

    let nextSelectedIds = selectedIds;
    if (e.shiftKey) {
      handleSelectItem(item, true);
      return;
    }
    if (selectedIds.indexOf(item.id) === -1) {
      const grp = expandGroupSelection(item, items);
      setSelectedIds(grp);
      setSelectedId(item.id);
      nextSelectedIds = grp;
    } else {
      setSelectedId(item.id);
    }

    if (item.locked) return;
    const movingOrigins = items
      .filter((it) => nextSelectedIds.indexOf(it.id) !== -1 && !it.locked)
      .map((it) => ({ id: it.id, x: it.x, y: it.y }));

    if (movingOrigins.length === 0) return;
    setDragState({
      leadId: item.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      leadOrigX: item.x,
      leadOrigY: item.y,
      leadW: w,
      leadH: h,
      movingOrigins,
    });
  };

  const frames = items.filter((i) => i.type === "frame");
  const cards = items
    .filter(
      (i) =>
        i.type === "sticky" ||
        i.type === "image" ||
        i.type === "text" ||
        i.type === "symbol" ||
        i.type === "hatch" ||
        i.type === "polygon"
    )
    .sort((a, b) => (a.zIndex || 10) - (b.zIndex || 10));
  const strokes = items.filter((i) => i.type === "stroke");
  const isDrawingOrPanningMode = tool === "pen" || tool === "pan";

  const pageIndices: number[] = [];
  for (let i = 0; i < pageCount; i++) pageIndices.push(i);
  const totalPdfSheets = pageCount + (includeCoverPage ? 1 : 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-100 flex flex-col font-sans select-none"
      onDragOver={handleExternalDragOver}
      onDragLeave={handleExternalDragLeave}
      onDrop={handleExternalDrop}
    >
      {/* Hidden File Inputs: Gambar, PDF Resolusi Tinggi, dan Custom Font (hingga 10 MB) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) void handleImageFiles(files);
          e.target.value = "";
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files && e.target.files[0];
          if (file) void handlePdfUpload(file);
          e.target.value = "";
        }}
      />
      <input
        ref={fontInputRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files && e.target.files[0];
          if (file) void handleUploadCustomFont(file);
          e.target.value = "";
        }}
      />

      {/* HEADER ATAS */}
      <div className="bg-white border-b border-neutral-200 px-3 md:px-5 py-2 flex flex-wrap justify-between items-center gap-2 z-30 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                Whiteboard Pro
              </span>
              <span className="text-[10px] px-1.5 py-0.5 bg-neutral-100 border border-neutral-200 text-neutral-600 hidden sm:inline">
                {project.status} ({project.progress}%)
              </span>
            </div>
            <h3 className="text-sm font-semibold text-neutral-900 leading-tight">
              {project.name}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center border border-neutral-300 bg-white">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={() => void handleUndo()}
              title="Undo (Ctrl+Z / Ketuk 2 jari iPad)"
              className="p-1.5 hover:bg-neutral-100 text-neutral-700 cursor-pointer disabled:opacity-30"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={() => void handleRedo()}
              title="Redo (Ctrl+Y / Ketuk 3 jari iPad)"
              className="p-1.5 border-l border-neutral-200 hover:bg-neutral-100 text-neutral-700 cursor-pointer disabled:opacity-30"
            >
              <Redo2 size={14} />
            </button>
          </div>

          <select
            value={imageQuality}
            onChange={(e) =>
              setImageQuality(e.target.value as ImageQualityMode)
            }
            className="px-2 py-1.5 text-[11px] border border-neutral-300 bg-neutral-50 text-neutral-800 font-medium cursor-pointer"
          >
            <option value="hd">Foto: HD</option>
            <option value="original">Foto: Original</option>
            <option value="standard">Foto: Standar</option>
          </select>

          <button
            type="button"
            onClick={() => setSmartAlignEnabled(!smartAlignEnabled)}
            className={`px-2 py-1.5 text-[10px] uppercase tracking-wider border cursor-pointer ${
              smartAlignEnabled
                ? "bg-sky-700 text-white border-sky-700 font-semibold"
                : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
            }`}
          >
            Rata
          </button>

          <div className="flex items-center border border-neutral-300 bg-white">
            <button
              type="button"
              onClick={handleToggleCover}
              className={`px-2 py-1.5 text-[10px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer ${
                includeCoverPage
                  ? "bg-neutral-900 text-white font-semibold"
                  : "bg-white text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              <FileText size={12} /> Cover
            </button>
            <button
              type="button"
              onClick={() => setShowCoverModal(true)}
              className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-neutral-700 hover:bg-neutral-100 border-l border-neutral-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <span
                style={{ backgroundColor: safeCoverBg }}
                className="w-3 h-3 rounded-full border border-neutral-400 shrink-0"
              />
              <Edit2 size={11} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSnapToGrid(!snapToGrid)}
            className={`px-2 py-1.5 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer ${
              snapToGrid
                ? "bg-neutral-900 text-white border-neutral-900"
                : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
            }`}
          >
            <Grid size={12} />
          </button>

          <button
            type="button"
            onClick={handleAutoArrangePhotosGrid}
            title="Rapikan foto & PDF ke grid"
            className="px-2 py-1.5 text-[10px] uppercase tracking-wider border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <LayoutGrid size={12} />
          </button>

          <select
            value={paperSize}
            onChange={(e) =>
              handleChangePaperSize(e.target.value as PaperSizeId)
            }
            className="px-2 py-1.5 text-[11px] border border-neutral-300 bg-neutral-50 text-neutral-800 cursor-pointer"
          >
            <option value="a4">A4</option>
            <option value="a3">A3</option>
            <option value="a2">A2</option>
            <option value="a1">A1</option>
            <option value="f4">F4</option>
            <option value="slide">16:9</option>
          </select>

          <select
            value={paperOrientation}
            onChange={(e) =>
              handleChangeOrientation(e.target.value as PaperOrientation)
            }
            className="px-2 py-1.5 text-[11px] border border-neutral-300 bg-neutral-50 text-neutral-800 cursor-pointer"
          >
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
          </select>

          <div className="flex items-center border border-neutral-300 bg-white">
            <button
              type="button"
              onClick={handleRemoveLastPage}
              disabled={pageCount <= 1}
              className="px-1.5 py-1.5 hover:bg-neutral-100 text-neutral-700 cursor-pointer disabled:opacity-30"
            >
              <Minus size={12} />
            </button>
            <span className="px-2 text-[11px] font-semibold text-neutral-800 whitespace-nowrap">
              {pageCount} Lbr
            </span>
            <button
              type="button"
              onClick={handleAddPage}
              className="px-1.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white cursor-pointer"
            >
              <Plus size={12} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPrintArea(!showPrintArea)}
            className={`px-2 py-1.5 text-[10px] border cursor-pointer ${
              showPrintArea
                ? "bg-rose-50 text-rose-700 border-rose-300"
                : "bg-white text-neutral-500 border-neutral-300"
            }`}
          >
            {showPrintArea ? <Eye size={13} /> : <EyeOff size={13} />}
          </button>

          <button
            type="button"
            onClick={() => setShowInspector(!showInspector)}
            className={`px-2.5 py-1.5 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer ${
              showInspector
                ? "bg-neutral-900 text-white border-neutral-900 font-semibold"
                : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
            }`}
          >
            <Sliders size={12} /> Properti
          </button>

          <div className="flex items-center border border-rose-600 bg-white">
            <select
              value={pdfDpi}
              onChange={(e) => setPdfDpi(Number(e.target.value) as PdfDpiMode)}
              title="Pilih Resolusi Cetak PDF (DPI)"
              className="px-2 py-1.5 text-[10px] font-semibold bg-rose-50 text-rose-800 border-r border-rose-200 cursor-pointer focus:outline-none"
            >
              <option value={150}>150 DPI</option>
              <option value={240}>240 DPI</option>
              <option value={300}>300 DPI (HD)</option>
              <option value={400}>400 DPI (Ultra)</option>
            </select>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleExportPDF()}
              className="px-3 py-1.5 text-[10px] uppercase tracking-wider bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer size={13} />{" "}
              {exportingPdf ? "Memproses..." : `PDF (${totalPdfSheets})`}
            </button>
          </div>

          <div className="flex items-center border border-neutral-200 bg-neutral-50">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.1, Number((z - 0.1).toFixed(2))))
              }
              className="p-1.5 hover:bg-neutral-200 text-neutral-700 cursor-pointer"
            >
              <ZoomOut size={14} />
            </button>
            <span className="px-1.5 text-[11px] font-mono text-neutral-700 min-w-[38px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(2.5, Number((z + 0.1).toFixed(2))))
              }
              className="p-1.5 hover:bg-neutral-200 text-neutral-700 cursor-pointer"
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              onClick={() => focusPage(activePageIndex)}
              title="Paskan Lembar Aktif"
              className="p-1.5 border-l border-neutral-200 hover:bg-neutral-200 text-neutral-700 cursor-pointer"
            >
              <Maximize2 size={13} />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="bg-neutral-900 hover:bg-neutral-800 text-white px-3 py-1.5 text-[11px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
          >
            <X size={14} /> Tutup
          </button>
        </div>
      </div>

      {/* BAR SWITCHER MULTI-WHITEBOARD */}
      <div className="bg-neutral-50 border-b border-neutral-200 px-3 md:px-5 py-2 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold inline-flex items-center gap-1">
            <Layers size={12} /> Papan:
          </span>

          <button
            type="button"
            onClick={() => handleSwitchBoard("site_analysis")}
            className={`px-2.5 py-1 text-[11px] uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
              activeBoardId === "site_analysis"
                ? "bg-emerald-700 text-white border-emerald-700 font-semibold"
                : "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100"
            }`}
          >
            <span>00. Site Analysis</span>
            <span className="text-[10px] px-1 bg-black/15 rounded-sm">
              {siteAnalysisCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchBoard("moodboard")}
            className={`px-2.5 py-1 text-[11px] uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
              activeBoardId === "moodboard"
                ? "bg-neutral-900 text-white border-neutral-900 font-semibold"
                : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
            }`}
          >
            <span>01. Mood Images</span>
            <span className="text-[10px] px-1 bg-black/10 rounded-sm">
              {moodboardCount}
            </span>
          </button>

          {schematicUnlocked ? (
            <>
              <div className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => handleSwitchBoard("render_3d")}
                  className={`px-2.5 py-1 text-[11px] uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
                    activeBoardId === "render_3d"
                      ? "bg-blue-700 text-white border-blue-700 font-semibold"
                      : "bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100"
                  }`}
                >
                  <span>02. 3D Concept</span>
                  <span className="text-[10px] px-1 bg-black/15 rounded-sm">
                    {render3dCount}
                  </span>
                </button>
                <button
                  type="button"
                  title="Duplikat tab 02. 3D Concept (dengan isi atau judul saja)"
                  onClick={() =>
                    openDuplicateBoardModal("render_3d", "02. 3D Concept")
                  }
                  className="px-1.5 py-1 text-[10px] border border-l-0 border-blue-300 bg-blue-50 hover:bg-blue-200 text-blue-800 cursor-pointer inline-flex items-center"
                >
                  <Copy size={11} />
                </button>
              </div>

              {customBoards.map((rb) => {
                const cnt = allProjectItems.filter(
                  (i) => i.boardId === rb.id
                ).length;
                const active = activeBoardId === rb.id;
                return (
                  <div key={rb.id} className="inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => handleSwitchBoard(rb.id)}
                      className={`px-2.5 py-1 text-[11px] uppercase tracking-wider border cursor-pointer inline-flex items-center gap-1.5 ${
                        active
                          ? "bg-violet-700 text-white border-violet-700 font-semibold"
                          : "bg-violet-50 text-violet-900 border-violet-200 hover:bg-violet-100"
                      }`}
                    >
                      <span>{rb.label}</span>
                      <span className="text-[10px] px-1 bg-black/15 rounded-sm">
                        {cnt}
                      </span>
                    </button>
                    <button
                      type="button"
                      title={`Duplikat tab ${rb.label}`}
                      onClick={() => openDuplicateBoardModal(rb.id, rb.label)}
                      className="px-1.5 py-1 text-[10px] border border-l-0 border-violet-200 bg-violet-50 hover:bg-violet-200 text-violet-800 cursor-pointer inline-flex items-center"
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      type="button"
                      title={`Hapus papan ${rb.label}`}
                      onClick={() =>
                        void handleDeleteRoomBoard(rb.id, rb.label)
                      }
                      className="px-1 py-1 text-[10px] border border-l-0 border-violet-200 bg-white hover:bg-rose-50 text-neutral-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => void handleAddRoomBoard()}
                className="px-2.5 py-1 text-[10px] uppercase tracking-wider border border-dashed border-blue-400 bg-white hover:bg-blue-50 text-blue-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus size={11} /> Papan Ruangan
              </button>
            </>
          ) : (
            <span className="px-2.5 py-1 text-[10px] uppercase tracking-wider border border-dashed border-neutral-300 bg-neutral-100 text-neutral-400 inline-flex items-center gap-1">
              <Lock size={11} /> 02. 3D Concept (Aktif di Fase Schematic)
            </span>
          )}
        </div>

        <span className="text-[10px] text-neutral-500 hidden xl:inline">
          <strong>Tarik / Upload PDF</strong> resolusi tinggi •{" "}
          <strong>Shift+Klik</strong> Multi-Select • <strong>Ctrl+G</strong>{" "}
          Group • <strong>Ctrl+C/V</strong> Copy-Paste
        </span>
      </div>

      {/* AREA KANVAS + PANEL INSPEKTOR KANAN */}
      <div className="relative flex-1 flex overflow-hidden">
        <div className="relative flex-1 overflow-hidden">
          {isDraggingExternal && (
            <div className="absolute inset-0 z-40 bg-neutral-900/40 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
              <div className="bg-white border-2 border-dashed border-neutral-900 px-10 py-8 text-center shadow-2xl">
                <Upload size={32} className="mx-auto text-neutral-900 mb-3" />
                <p className="text-sm font-semibold text-neutral-900 uppercase tracking-wider">
                  Lepaskan File PDF / Foto / Peta di Sini
                </p>
              </div>
            </div>
          )}

          {toastMsg && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 bg-neutral-900 text-white px-4 py-2 text-xs shadow-lg">
              {toastMsg}
            </div>
          )}

          {/* TOOLBAR KIRI */}
          <div className="absolute left-3 md:left-4 top-4 z-30 bg-white border border-neutral-200 shadow-lg p-1.5 flex flex-col gap-1 max-h-[82vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setTool("select")}
              title="Pilih & Geser (Shift+Klik untuk Multi-Select)"
              className={`p-2.5 cursor-pointer flex items-center justify-center ${
                tool === "select"
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-700 hover:bg-neutral-100"
              }`}
            >
              <MousePointer size={17} />
            </button>
            <button
              type="button"
              onClick={() => setTool("pan")}
              title="Geser Kanvas (atau tahan Spasi)"
              className={`p-2.5 cursor-pointer flex items-center justify-center ${
                tool === "pan"
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-700 hover:bg-neutral-100"
              }`}
            >
              <Move size={17} />
            </button>
            <div className="h-px bg-neutral-200 my-1" />
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              title="Upload PDF Kualitas Tinggi (Denah / DED / Presentasi)"
              className="p-2.5 text-rose-700 bg-rose-50 hover:bg-rose-100 cursor-pointer flex items-center justify-center"
            >
              <FileUp size={17} />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload Foto HD dari PC / iPad"
              className="p-2.5 text-neutral-700 hover:bg-emerald-100 cursor-pointer flex items-center justify-center"
            >
              <Upload size={17} />
            </button>
            <button
              type="button"
              onClick={() => setShowImageModal(true)}
              title="Tempel Foto lewat Link Drive / URL"
              className="p-2.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer flex items-center justify-center"
            >
              <ImageIcon size={17} />
            </button>
            <div className="h-px bg-neutral-200 my-1" />
            <button
              type="button"
              onClick={() => setShowSiteMapModal(true)}
              title="Ambil Citra Google Maps / Satelit HD"
              className="p-2.5 text-sky-700 bg-sky-50 hover:bg-sky-100 cursor-pointer flex items-center justify-center"
            >
              <MapIcon size={17} />
            </button>
            <button
              type="button"
              onClick={() => void handleAddSitePolygon()}
              title="Poligon Batas Site Bebas"
              className="p-2.5 text-rose-700 bg-rose-50 hover:bg-rose-100 cursor-pointer flex items-center justify-center"
            >
              <Hexagon size={17} />
            </button>
            <button
              type="button"
              onClick={() => void handleAddHatchZone()}
              title="Zona Arsir Kotak (Hatch)"
              className="p-2.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer flex items-center justify-center"
            >
              <Hash size={17} />
            </button>
            <button
              type="button"
              onClick={() => setShowSymbolModal(true)}
              title="Scrapbook Simbol Analisa Site & Gambar Kerja"
              className="p-2.5 text-blue-700 bg-blue-50 hover:bg-blue-100 cursor-pointer flex items-center justify-center"
            >
              <Compass size={17} />
            </button>
            <div className="h-px bg-neutral-200 my-1" />
            <button
              type="button"
              onClick={() => void handleAddSticky("yellow")}
              title="Sticky Note"
              className="p-2.5 text-neutral-700 hover:bg-amber-100 cursor-pointer flex items-center justify-center"
            >
              <StickyNote size={17} />
            </button>
            <button
              type="button"
              onClick={() => void handleAddText()}
              title="Tambah Teks (Atur Font, Ukuran, Bold/Italic/Underline/Coret & Rata)"
              className="p-2.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer flex items-center justify-center"
            >
              <Type size={17} />
            </button>
            <button
              type="button"
              onClick={() => void handleAddFrame()}
              title="Frame / Zona"
              className="p-2.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer flex items-center justify-center"
            >
              <Square size={17} />
            </button>
            <div className="h-px bg-neutral-200 my-1" />
            <button
              type="button"
              onClick={() => setTool("pen")}
              title="Pena Sketsa / Apple Pencil"
              className={`p-2.5 cursor-pointer flex items-center justify-center ${
                tool === "pen"
                  ? "bg-rose-600 text-white"
                  : "text-neutral-700 hover:bg-neutral-100"
              }`}
            >
              <Pencil size={17} />
            </button>
            <button
              type="button"
              onClick={() => setTool("eraser")}
              title="Hapus Coretan"
              className={`p-2.5 cursor-pointer flex items-center justify-center ${
                tool === "eraser"
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-700 hover:bg-neutral-100"
              }`}
            >
              <Eraser size={17} />
            </button>
          </div>

          {/* SUB-TOOLBAR PENA */}
          {(tool === "pen" || tool === "eraser") && (
            <div className="absolute left-16 md:left-20 top-4 z-30 bg-white border border-neutral-200 shadow-lg px-3 py-2 flex flex-wrap items-center gap-3">
              {tool === "pen" ? (
                <>
                  <div className="flex items-center gap-1.5">
                    {PEN_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setPenColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                          penColor === c.hex
                            ? "border-neutral-900 scale-110"
                            : "border-white"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="h-4 w-px bg-neutral-200" />
                  <div className="flex items-center gap-1">
                    {[2, 4, 7].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setPenWidth(w)}
                        className={`px-2 py-0.5 text-[10px] border cursor-pointer ${
                          penWidth === w
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-600 border-neutral-300"
                        }`}
                      >
                        {w}px
                      </button>
                    ))}
                  </div>
                  <div className="h-4 w-px bg-neutral-200" />
                  <button
                    type="button"
                    onClick={() => setStraightLineMode(!straightLineMode)}
                    className={`px-2.5 py-1 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer ${
                      straightLineMode
                        ? "bg-blue-700 text-white border-blue-700 font-semibold"
                        : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                    }`}
                  >
                    <Slash size={11} /> Garis Lurus
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-neutral-600">
                    Klik garis coretan untuk menghapus
                  </span>
                  {isPrincipal && strokes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleClearAllStrokes()}
                      className="text-[10px] uppercase tracking-wider px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer"
                    >
                      Hapus Semua ({strokes.length})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* BAR BAWAH */}
          <div className="absolute bottom-3 left-3 md:left-4 right-3 z-30 flex flex-wrap justify-between items-center gap-2 pointer-events-none">
            <div className="bg-white/95 backdrop-blur border border-neutral-200 px-2 py-1 flex items-center gap-1 pointer-events-auto shadow-sm overflow-x-auto max-w-full">
              <span className="text-[10px] uppercase tracking-wider text-neutral-400 px-1.5 whitespace-nowrap">
                Seret Hal:
              </span>
              {includeCoverPage && (
                <button
                  type="button"
                  onClick={() => focusPage(-1)}
                  className={`px-2.5 py-1 text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1 shrink-0 ${
                    activePageIndex === -1
                      ? "bg-neutral-900 text-white font-semibold"
                      : "bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
                  }`}
                >
                  <FileText size={10} /> Cover
                </button>
              )}
              {pageIndices.map((idx) => (
                <button
                  key={idx}
                  type="button"
                  draggable
                  onDragStart={() => setDraggedPageIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggedPageIdx !== null && draggedPageIdx !== idx) {
                      void handleReorderPages(draggedPageIdx, idx);
                    }
                    setDraggedPageIdx(null);
                  }}
                  onDragEnd={() => setDraggedPageIdx(null)}
                  onClick={() => focusPage(idx)}
                  title="Klik untuk fokus • Seret ke halaman lain untuk pindah urutan"
                  className={`px-2.5 py-1 text-[10px] uppercase tracking-wider cursor-grab active:cursor-grabbing shrink-0 ${
                    draggedPageIdx === idx
                      ? "opacity-40 border border-dashed border-neutral-900"
                      : activePageIndex === idx
                      ? "bg-neutral-900 text-white font-semibold"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                >
                  {pageTitles[idx]
                    ? `${idx + 1}. ${pageTitles[idx].slice(0, 10)}`
                    : `Hal ${idx + 1}`}
                </button>
              ))}
              <button
                type="button"
                onClick={handleAddPage}
                className="px-2 py-1 text-[10px] uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer inline-flex items-center gap-0.5 ml-0.5 shrink-0"
              >
                <Plus size={11} /> Tambah
              </button>
            </div>

            {showPrintArea && (
              <div className="flex items-center gap-2 pointer-events-auto">
                <label className="bg-white/95 backdrop-blur border border-neutral-200 px-2.5 py-1.5 text-[11px] text-neutral-700 flex items-center gap-1.5 cursor-pointer shadow-sm">
                  <input
                    type="checkbox"
                    checked={showPageHeader}
                    onChange={(e) => {
                      setShowPageHeader(e.target.checked);
                      void saveBoardSettings({
                        showPageHeader: e.target.checked,
                      });
                    }}
                    className="accent-neutral-900 cursor-pointer"
                  />
                  Header Ruangan
                </label>
                <label className="bg-white/95 backdrop-blur border border-neutral-200 px-2.5 py-1.5 text-[11px] text-neutral-700 flex items-center gap-1.5 cursor-pointer shadow-sm">
                  <input
                    type="checkbox"
                    checked={includeStudioFooter}
                    onChange={(e) => setIncludeStudioFooter(e.target.checked)}
                    className="accent-neutral-900 cursor-pointer"
                  />
                  Kop Bawah
                </label>
              </div>
            )}
          </div>

          {loadingBoard && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60 text-xs text-neutral-500">
              Memuat papan whiteboard...
            </div>
          )}

          {/* VIEWPORT KANVAS */}
          <div
            ref={viewportRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onWheel={handleWheel}
            className={`w-full h-full touch-none relative overflow-hidden ${
              tool === "pen"
                ? "cursor-crosshair"
                : tool === "pan" || spacePressed || isPanning
                ? "cursor-grabbing"
                : "cursor-default"
            }`}
            style={{
              backgroundColor: "#efefee",
              backgroundImage: snapToGrid
                ? `linear-gradient(to right, rgba(0,0,0,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.04) 1px, transparent 1px)`
                : "radial-gradient(#cccccc 1.25px, transparent 1.25px)",
              backgroundSize: `${GRID_SIZE * zoom}px ${GRID_SIZE * zoom}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px`,
            }}
          >
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: "0 0",
              }}
              className="absolute top-0 left-0 w-0 h-0"
            >
              {/* LEMBAR COVER */}
              {showPrintArea &&
                includeCoverPage &&
                (() => {
                  const coverOrigin = getPageOrigin(
                    -1,
                    paperW,
                    paperH,
                    PAGE_GAP,
                    GRID_SIZE
                  );
                  return (
                    <div
                      style={{
                        left: coverOrigin.x,
                        top: coverOrigin.y,
                        width: paperW,
                        height: paperH,
                        backgroundColor: safeCoverBg,
                        color: coverTextMain,
                        pointerEvents: "none",
                      }}
                      className="absolute border-2 border-dashed border-neutral-900 shadow-md z-0"
                    >
                      <div
                        style={{
                          top: -Math.round(
                            28 * Math.min(1.6, spec.footerPx / 48)
                          ),
                        }}
                        className="absolute left-0 whitespace-nowrap"
                      >
                        <span
                          style={{
                            fontSize: `${Math.round(
                              10 * Math.min(1.6, spec.footerPx / 48)
                            )}px`,
                          }}
                          className="bg-neutral-900 text-white font-semibold uppercase tracking-[0.16em] px-2.5 py-1"
                        >
                          COVER{" "}
                          {getBoardDisplayLabel(
                            activeBoardId,
                            customBoards
                          ).toUpperCase()}{" "}
                          — {spec.label} ({paperWMm} × {paperHMm} mm)
                        </span>
                      </div>
                      <div
                        style={{
                          padding: `${Math.round(
                            Math.min(paperW, paperH) * 0.11
                          )}px`,
                        }}
                        className="w-full h-full flex flex-col justify-between"
                      >
                        <div className="flex justify-between items-center">
                          <span
                            style={{
                              fontSize: `${Math.max(
                                10,
                                Math.round(11 * coverScale)
                              )}px`,
                              color: coverTextMuted,
                            }}
                            className="uppercase tracking-[0.26em] font-medium"
                          >
                            {customFooterStudio} — ARCHITECTURE &amp; INTERIOR
                          </span>
                          <span
                            style={{
                              fontSize: `${Math.max(
                                10,
                                Math.round(11 * coverScale)
                              )}px`,
                              color: coverTextMuted,
                            }}
                            className="uppercase tracking-[0.2em]"
                          >
                            {project.category || ""}
                          </span>
                        </div>
                        <div className="my-auto max-w-[85%]">
                          <p
                            style={{
                              fontSize: `${Math.max(
                                13,
                                Math.round(15 * coverScale)
                              )}px`,
                              color: coverTextMuted,
                              marginBottom: `${Math.round(18 * coverScale)}px`,
                            }}
                            className="uppercase tracking-[0.28em] font-medium"
                          >
                            {displayCoverSubtitle}
                          </p>
                          <h1
                            style={{
                              fontSize: `${Math.max(
                                38,
                                Math.round(52 * coverScale)
                              )}px`,
                              lineHeight: 1.08,
                              color: coverTextMain,
                            }}
                            className="uppercase tracking-[0.06em] font-bold break-words"
                          >
                            {displayCoverTitle}
                          </h1>
                          <div
                            style={{
                              width: `${Math.round(108 * coverScale)}px`,
                              height: "2px",
                              backgroundColor: coverTextMain,
                              marginTop: `${Math.round(28 * coverScale)}px`,
                              marginBottom: `${Math.round(18 * coverScale)}px`,
                            }}
                          />
                          <p
                            style={{
                              fontSize: `${Math.max(
                                14,
                                Math.round(16 * coverScale)
                              )}px`,
                              color: coverTextMuted,
                            }}
                            className="tracking-[0.24em] font-medium"
                          >
                            {displayCoverDate}
                          </p>
                        </div>
                        <div
                          style={{
                            borderTop: `1px solid ${coverLineColor}`,
                            paddingTop: `${Math.round(18 * coverScale)}px`,
                          }}
                          className="flex justify-between items-end"
                        >
                          <span
                            style={{
                              fontSize: `${Math.max(
                                9,
                                Math.round(10 * coverScale)
                              )}px`,
                              color: coverTextMuted,
                            }}
                            className="uppercase tracking-[0.2em]"
                          >
                            PEKANBARU, RIAU — INDONESIA
                          </span>
                          <img
                            src={STUDIO_LOGO_URL}
                            alt="Logo"
                            style={{
                              height: `${Math.max(
                                44,
                                Math.round(54 * coverScale)
                              )}px`,
                              width: "auto",
                            }}
                            className="object-contain bg-transparent"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* LEMBAR KERJA 1..N */}
              {showPrintArea &&
                pageIndices.map((pIdx) => {
                  const origin = getPageOrigin(
                    pIdx,
                    paperW,
                    paperH,
                    PAGE_GAP,
                    GRID_SIZE
                  );
                  const footerScale = spec.footerPx / 48;
                  return (
                    <div
                      key={pIdx}
                      style={{
                        left: origin.x,
                        top: origin.y,
                        width: paperW,
                        height: paperH,
                        pointerEvents: "none",
                      }}
                      className="absolute bg-white/92 border-2 border-dashed border-rose-500 shadow-sm z-0"
                    >
                      <div
                        style={{
                          top: -Math.round(30 * Math.min(1.6, footerScale)),
                          pointerEvents: "auto",
                        }}
                        className="absolute left-0 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <span
                          style={{
                            fontSize: `${Math.round(
                              10 * Math.min(1.6, footerScale)
                            )}px`,
                          }}
                          className="bg-rose-600 text-white font-semibold uppercase tracking-[0.16em] px-2.5 py-1"
                        >
                          Lembar {pIdx + 1} / {pageCount} — {spec.label} (
                          {paperWMm} × {paperHMm} mm)
                        </span>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => void handleDuplicatePage(pIdx, true)}
                          title="Duplikat lembar ini beserta seluruh gambar & teks di dalamnya"
                          style={{
                            fontSize: `${Math.round(
                              9.5 * Math.min(1.6, footerScale)
                            )}px`,
                          }}
                          className="bg-neutral-900 hover:bg-neutral-700 text-white font-semibold uppercase tracking-wider px-2 py-1 inline-flex items-center gap-1 cursor-pointer shadow-sm"
                        >
                          <Copy size={11} /> Duplikat + Isi
                        </button>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => void handleDuplicatePage(pIdx, false)}
                          title="Duplikat lembar kosong dengan judul ruangan yang sama (untuk gambar render revisi)"
                          style={{
                            fontSize: `${Math.round(
                              9.5 * Math.min(1.6, footerScale)
                            )}px`,
                          }}
                          className="bg-white hover:bg-neutral-100 text-neutral-900 border border-neutral-400 font-semibold uppercase tracking-wider px-2 py-1 inline-flex items-center gap-1 cursor-pointer shadow-sm"
                        >
                          <Plus size={11} /> Duplikat Judul Saja
                        </button>
                      </div>

                      {showPageHeader && (
                        <div
                          style={{
                            height: PAGE_HEADER_PX,
                            pointerEvents: "auto",
                          }}
                          className="absolute left-0 right-0 top-0 bg-white/95 border-b border-neutral-300 px-4 flex items-center justify-between gap-2 z-[6]"
                        >
                          <input
                            type="text"
                            value={pageTitles[pIdx] || ""}
                            placeholder={`HAL ${
                              pIdx + 1
                            } — KETIK NAMA RUANGAN (MISAL: FOYER / LIVING ROOM)`}
                            onPointerDown={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setPageTitles((prev) => ({
                                ...prev,
                                [pIdx]: e.target.value,
                              }))
                            }
                            onBlur={() =>
                              void saveBoardSettings({ pageTitles })
                            }
                            className="w-full text-xs font-bold uppercase tracking-[0.18em] text-neutral-900 bg-transparent focus:outline-none select-text"
                          />
                          <span className="text-[10px] uppercase tracking-[0.16em] text-neutral-400 shrink-0">
                            {getBoardDisplayLabel(activeBoardId, customBoards)}
                          </span>
                        </div>
                      )}

                      {includeStudioFooter && (
                        <div
                          style={{
                            height: footerHeightPx,
                            paddingLeft: Math.round(18 * footerScale),
                            paddingRight: Math.round(18 * footerScale),
                            pointerEvents: "auto",
                          }}
                          className="absolute left-0 right-0 bottom-0 bg-white border-t border-neutral-900 flex items-center justify-between gap-3 z-[6]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={STUDIO_LOGO_URL}
                              alt="Logo"
                              style={{
                                height: Math.round(26 * footerScale),
                                width: "auto",
                              }}
                              className="object-contain bg-transparent shrink-0"
                            />
                            <div className="min-w-0">
                              <input
                                type="text"
                                value={customFooterStudio}
                                onPointerDown={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  setCustomFooterStudio(e.target.value)
                                }
                                onBlur={() =>
                                  void saveBoardSettings({ customFooterStudio })
                                }
                                style={{
                                  fontSize: `${Math.round(10 * footerScale)}px`,
                                }}
                                className="font-bold tracking-[0.2em] uppercase text-neutral-900 bg-transparent focus:outline-none block w-44 select-text"
                              />
                              <input
                                type="text"
                                value={customFooterSub}
                                onPointerDown={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  setCustomFooterSub(e.target.value)
                                }
                                onBlur={() =>
                                  void saveBoardSettings({ customFooterSub })
                                }
                                style={{
                                  fontSize: `${Math.round(8 * footerScale)}px`,
                                }}
                                className="uppercase tracking-[0.14em] text-neutral-400 bg-transparent focus:outline-none block w-52 select-text"
                              />
                            </div>
                          </div>
                          <div className="text-center">
                            <p
                              style={{
                                fontSize: `${Math.round(12 * footerScale)}px`,
                              }}
                              className="font-semibold text-neutral-900"
                            >
                              {project.name} —{" "}
                              {pageTitles[pIdx] ||
                                getBoardDisplayLabel(
                                  activeBoardId,
                                  customBoards
                                )}
                            </p>
                            <p
                              style={{
                                fontSize: `${Math.round(9 * footerScale)}px`,
                              }}
                              className="text-neutral-500"
                            >
                              {project.category} • {project.status} (
                              {project.progress}%)
                            </p>
                          </div>
                          <div
                            style={{
                              fontSize: `${Math.round(9 * footerScale)}px`,
                            }}
                            className="text-right text-neutral-500 shrink-0"
                          >
                            <p className="font-semibold text-neutral-800">
                              {spec.label} • Hal. {pIdx + 1}/{pageCount}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

              {/* LAYER 1: FRAMES */}
              {frames.map((raw) => {
                const item = getMergedItem(raw);
                const isSelected = selectedIds.indexOf(item.id) !== -1;
                const isLocked = !!item.locked;
                const w = item.width || 504;
                const h = item.height || 360;
                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => startMultiItemDrag(e, item, w, h)}
                    style={{
                      left: item.x,
                      top: item.y,
                      width: w,
                      height: h,
                      zIndex: 5,
                      pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                    }}
                    className={`absolute bg-white/60 border-2 ${
                      isSelected
                        ? "border-neutral-900"
                        : "border-dashed border-neutral-300"
                    }`}
                  >
                    <div className="flex justify-between items-center px-3 py-1 border-b border-neutral-200/80 bg-neutral-50/70">
                      <input
                        type="text"
                        defaultValue={item.title || "Area Zona"}
                        onPointerDown={(e) => e.stopPropagation()}
                        onBlur={(e) =>
                          handleUpdateItemField(item.id, {
                            title: e.target.value,
                          })
                        }
                        className="text-xs font-semibold uppercase tracking-wider text-neutral-700 bg-transparent focus:outline-none w-full"
                      />
                      {isLocked && (
                        <Lock size={12} className="text-amber-700 shrink-0" />
                      )}
                    </div>
                    {isSelected && !isLocked && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setResizeState({
                            id: item.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origW: w,
                            origH: h,
                          });
                        }}
                        className="absolute right-0 bottom-0 w-4 h-4 bg-neutral-900 cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              })}

              {/* LAYER 2: POLIGON, HATCH, SIMBOL, FOTO/PDF, STICKY, RICH TEXT */}
              {cards.map((raw, idx) => {
                const item = getMergedItem(raw);
                const isSelected = selectedIds.indexOf(item.id) !== -1;
                const isLocked = !!item.locked;
                const zIdx = 15 + idx;
                const op = typeof item.opacity === "number" ? item.opacity : 1;
                const rot = item.rotation || 0;
                const sx = item.flipX ? -1 : 1;
                const sy = item.flipY ? -1 : 1;

                if (item.type === "polygon") {
                  const pts = getPolygonPoints(item);
                  const pw = Math.max(24, item.width || 240);
                  const ph = Math.max(24, item.height || 170);
                  const col = item.color || "#dc2626";
                  const pat = item.hatchPattern || "diagonal";
                  const patId = `poly-pat-${item.id}`;
                  const pointsStr = pts.map((p) => `${p.x},${p.y}`).join(" ");
                  const center = getPolygonCentroid(pts);
                  return (
                    <div
                      key={item.id}
                      style={{
                        left: item.x,
                        top: item.y,
                        width: pw,
                        height: ph,
                        opacity: op,
                        transform: `rotate(${rot}deg) scale(${sx}, ${sy})`,
                        zIndex: isSelected ? 800 : zIdx,
                        pointerEvents: "none",
                      }}
                      className="absolute overflow-visible"
                    >
                      <svg
                        width={pw}
                        height={ph}
                        style={{ overflow: "visible" }}
                      >
                        <defs>
                          {pat === "diagonal" && (
                            <pattern
                              id={patId}
                              width="10"
                              height="10"
                              patternUnits="userSpaceOnUse"
                              patternTransform="rotate(45)"
                            >
                              <line
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="10"
                                stroke={col}
                                strokeOpacity="0.55"
                                strokeWidth="2"
                              />
                            </pattern>
                          )}
                          {pat === "cross" && (
                            <pattern
                              id={patId}
                              width="10"
                              height="10"
                              patternUnits="userSpaceOnUse"
                              patternTransform="rotate(45)"
                            >
                              <line
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="10"
                                stroke={col}
                                strokeOpacity="0.55"
                                strokeWidth="1.8"
                              />
                              <line
                                x1="0"
                                y1="0"
                                x2="10"
                                y2="0"
                                stroke={col}
                                strokeOpacity="0.55"
                                strokeWidth="1.8"
                              />
                            </pattern>
                          )}
                          {pat === "dots" && (
                            <pattern
                              id={patId}
                              width="10"
                              height="10"
                              patternUnits="userSpaceOnUse"
                            >
                              <circle
                                cx="5"
                                cy="5"
                                r="1.6"
                                fill={col}
                                fillOpacity="0.65"
                              />
                            </pattern>
                          )}
                        </defs>
                        {pat !== "solid" && (
                          <polygon
                            points={pointsStr}
                            fill={col}
                            fillOpacity="0.1"
                          />
                        )}
                        <polygon
                          points={pointsStr}
                          fill={pat === "solid" ? col : `url(#${patId})`}
                          fillOpacity={pat === "solid" ? 0.22 : 1}
                          stroke={col}
                          strokeWidth={item.strokeWidth || 2.5}
                          strokeLinejoin="round"
                          style={{
                            pointerEvents: isDrawingOrPanningMode
                              ? "none"
                              : "auto",
                            cursor: isLocked ? "default" : "move",
                          }}
                          onPointerDown={(e) =>
                            startMultiItemDrag(e, item, pw, ph)
                          }
                        />
                        {item.content && (
                          <text
                            x={center.x}
                            y={center.y}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill={col}
                            stroke="#ffffff"
                            strokeWidth="3"
                            paintOrder="stroke"
                          >
                            {item.content}
                          </text>
                        )}
                        {isSelected &&
                          !isLocked &&
                          pts.map((p, edgeIdx) => {
                            const nextP = pts[(edgeIdx + 1) % pts.length];
                            const mx = (p.x + nextP.x) / 2;
                            const my = (p.y + nextP.y) / 2;
                            return (
                              <g
                                key={`m-${edgeIdx}`}
                                style={{
                                  pointerEvents: "auto",
                                  cursor: "pointer",
                                }}
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  void handleAddPolygonVertexAtEdge(
                                    item,
                                    edgeIdx
                                  );
                                }}
                              >
                                <circle
                                  cx={mx}
                                  cy={my}
                                  r={7 / Math.max(0.45, zoom)}
                                  fill="#171717"
                                  stroke="#ffffff"
                                  strokeWidth={1.5 / Math.max(0.45, zoom)}
                                />
                                <text
                                  x={mx}
                                  y={my + 1 / Math.max(0.45, zoom)}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  fontSize={10 / Math.max(0.45, zoom)}
                                  fontWeight="700"
                                  fill="#ffffff"
                                >
                                  +
                                </text>
                              </g>
                            );
                          })}
                        {isSelected &&
                          !isLocked &&
                          pts.map((p, vIdx) => (
                            <circle
                              key={`v-${vIdx}`}
                              cx={p.x}
                              cy={p.y}
                              r={7 / Math.max(0.45, zoom)}
                              fill="#ffffff"
                              stroke="#171717"
                              strokeWidth={2 / Math.max(0.45, zoom)}
                              style={{ pointerEvents: "auto", cursor: "grab" }}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setVertexDragState({
                                  id: item.id,
                                  vertexIdx: vIdx,
                                  startClientX: e.clientX,
                                  startClientY: e.clientY,
                                  origX: item.x,
                                  origY: item.y,
                                  origPoints: pts.map((pt) => ({ ...pt })),
                                });
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                void handleRemovePolygonVertex(item, vIdx);
                              }}
                            />
                          ))}
                      </svg>
                    </div>
                  );
                }

                if (item.type === "hatch") {
                  const hw = item.width || 240;
                  const hh = item.height || 168;
                  const col = item.color || "#dc2626";
                  return (
                    <div
                      key={item.id}
                      onPointerDown={(e) => startMultiItemDrag(e, item, hw, hh)}
                      style={{
                        left: item.x,
                        top: item.y,
                        width: hw,
                        height: hh,
                        opacity: op,
                        transform: `rotate(${rot}deg) scale(${sx}, ${sy})`,
                        zIndex: isSelected ? 800 : zIdx,
                        border: `${item.strokeWidth || 2}px solid ${col}`,
                        ...getHatchCss(item.hatchPattern || "diagonal", col),
                        pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                      }}
                      className={`absolute flex items-center justify-center ${
                        isLocked ? "cursor-default" : "cursor-move"
                      } ${
                        isSelected ? "outline outline-2 outline-blue-600" : ""
                      }`}
                    >
                      {item.content && (
                        <span
                          style={{ color: col, borderColor: col }}
                          className="bg-white/90 border px-2 py-0.5 text-[10px] font-bold uppercase pointer-events-none"
                        >
                          {item.content}
                        </span>
                      )}
                      {isSelected && !isLocked && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setResizeState({
                              id: item.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origW: hw,
                              origH: hh,
                            });
                          }}
                          className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-neutral-900 cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                }

                if (item.type === "symbol") {
                  const def = getSymbolDef(item.symbolId);
                  const symW = item.width || def.defaultW;
                  const symH = item.height || def.defaultH;
                  return (
                    <div
                      key={item.id}
                      onPointerDown={(e) =>
                        startMultiItemDrag(e, item, symW, symH)
                      }
                      style={{
                        left: item.x,
                        top: item.y,
                        width: symW,
                        height: symH,
                        opacity: op,
                        zIndex: isSelected ? 800 : zIdx,
                        pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                      }}
                      className={`absolute bg-transparent flex items-center justify-center ${
                        isLocked ? "cursor-default" : "cursor-move"
                      } ${
                        isSelected
                          ? "outline outline-1.5 outline-dashed outline-blue-600"
                          : ""
                      }`}
                    >
                      <div
                        style={{
                          transform: `rotate(${rot}deg) scale(${sx}, ${sy})`,
                        }}
                        className="w-full h-full flex items-center justify-center"
                      >
                        <ArchSymbolGraphic
                          symId={item.symbolId}
                          text1={item.content}
                          text2={item.text2}
                          text3={item.text3}
                          color={item.color}
                          strokeWidth={item.strokeWidth || 2}
                        />
                      </div>
                      {isSelected && !isLocked && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setResizeState({
                              id: item.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origW: symW,
                              origH: symH,
                            });
                          }}
                          className="absolute right-0 bottom-0 w-3 h-3 bg-blue-600 cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                }

                if (item.type === "sticky") {
                  const pal =
                    STICKY_COLORS.find((c) => c.id === item.color) ||
                    STICKY_COLORS[0];
                  const sw = item.width || 216;
                  const sh = item.height || 168;
                  return (
                    <div
                      key={item.id}
                      onPointerDown={(e) => startMultiItemDrag(e, item, sw, sh)}
                      style={{
                        left: item.x,
                        top: item.y,
                        width: sw,
                        height: sh,
                        opacity: op,
                        transform: `rotate(${rot}deg)`,
                        zIndex: isSelected ? 800 : zIdx,
                        backgroundColor: pal.bg,
                        borderColor: isSelected ? "#2563eb" : pal.border,
                        pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                      }}
                      className="absolute border-2 shadow-md flex flex-col"
                    >
                      <div className="flex justify-between items-center px-2.5 py-1.5 border-b border-black/10">
                        <span className="text-[10px] font-medium text-neutral-700 truncate">
                          {item.authorName || "Tim"}
                        </span>
                        {isLocked && (
                          <Lock size={11} className="text-amber-800 shrink-0" />
                        )}
                      </div>
                      <textarea
                        defaultValue={item.content || ""}
                        placeholder="Tulis catatan..."
                        onPointerDown={(e) => e.stopPropagation()}
                        onBlur={(e) =>
                          handleUpdateItemField(item.id, {
                            content: e.target.value,
                          })
                        }
                        className="flex-1 w-full p-2.5 bg-transparent text-xs text-neutral-900 resize-none focus:outline-none select-text"
                      />
                      {isSelected && !isLocked && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setResizeState({
                              id: item.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origW: sw,
                              origH: sh,
                            });
                          }}
                          className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-neutral-900 cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                }

                if (item.type === "image") {
                  const cardW = item.width || 360;
                  const cardH = item.height || 240;
                  const crop = item.crop;
                  const fitted =
                    crop && crop.w > 0 && crop.h > 0
                      ? computeFittedCropBox(cardW, cardH, crop.aspect || 1)
                      : null;
                  return (
                    <div
                      key={item.id}
                      onPointerDown={(e) =>
                        startMultiItemDrag(e, item, cardW, cardH)
                      }
                      style={{
                        left: item.x,
                        top: item.y,
                        width: cardW,
                        height: cardH,
                        opacity: op,
                        transform: `rotate(${rot}deg) scale(${sx}, ${sy})`,
                        zIndex: isSelected ? 800 : zIdx,
                        pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                      }}
                      className={`absolute bg-transparent flex items-center justify-center ${
                        isLocked ? "cursor-default" : "cursor-move"
                      } ${
                        isSelected
                          ? isLocked
                            ? "outline outline-2 outline-amber-600"
                            : "outline outline-2 outline-blue-600"
                          : ""
                      }`}
                    >
                      {crop && fitted ? (
                        <div
                          style={{
                            position: "relative",
                            width: fitted.fitW,
                            height: fitted.fitH,
                            overflow: "hidden",
                          }}
                        >
                          <img
                            src={item.content}
                            alt={item.title || "Whiteboard"}
                            draggable={false}
                            style={{
                              position: "absolute",
                              width: `${(100 / crop.w) * 100}%`,
                              height: `${(100 / crop.h) * 100}%`,
                              left: `${(-crop.x / crop.w) * 100}%`,
                              top: `${(-crop.y / crop.h) * 100}%`,
                              maxWidth: "none",
                              maxHeight: "none",
                            }}
                            className="pointer-events-none block"
                          />
                        </div>
                      ) : (
                        <img
                          src={item.content}
                          alt={item.title || "Whiteboard"}
                          draggable={false}
                          className="w-full h-full object-contain pointer-events-none block"
                        />
                      )}
                      {isLocked && !isSelected && (
                        <span className="absolute top-1.5 right-1.5 bg-neutral-900/75 text-white p-1 rounded-sm pointer-events-none">
                          <Lock size={10} />
                        </span>
                      )}
                      {isSelected && !isLocked && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setResizeState({
                              id: item.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origW: cardW,
                              origH: cardH,
                            });
                          }}
                          className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-blue-600 cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                }

                // RICH TEXT
                const tw = item.width || 288;
                const th = item.height || 64;
                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => startMultiItemDrag(e, item, tw, th)}
                    style={{
                      left: item.x,
                      top: item.y,
                      width: tw,
                      minHeight: th,
                      opacity: op,
                      transform: `rotate(${rot}deg)`,
                      zIndex: isSelected ? 800 : zIdx,
                      pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                    }}
                    className={`absolute px-2 py-1 border flex flex-col ${
                      isLocked ? "cursor-default" : "cursor-move"
                    } ${
                      isSelected
                        ? "border-blue-600 bg-white/85 shadow-sm"
                        : "border-transparent hover:border-neutral-300"
                    }`}
                  >
                    <textarea
                      value={item.content || ""}
                      rows={Math.max(
                        1,
                        (item.content || "").split("\n").length
                      )}
                      onPointerDown={(e) => {
                        if (!isSelected) {
                          handleSelectItem(item, e.shiftKey);
                        }
                        e.stopPropagation();
                      }}
                      onChange={(e) =>
                        void handleUpdateItemField(item.id, {
                          content: e.target.value,
                        })
                      }
                      style={{
                        fontFamily:
                          item.fontFamily || "Inter, Arial, sans-serif",
                        fontSize: `${item.fontSize || 20}px`,
                        fontWeight: item.fontWeight || "bold",
                        fontStyle: item.fontStyle || "normal",
                        textDecoration: getTextDecorationValue(item),
                        textAlign: item.textAlign || "left",
                        lineHeight: 1.35,
                        color: item.color || "#171717",
                      }}
                      className="w-full h-full bg-transparent resize-none focus:outline-none select-text overflow-hidden"
                    />
                    {isSelected && !isLocked && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setResizeState({
                            id: item.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origW: tw,
                            origH: th,
                          });
                        }}
                        className="absolute right-0 bottom-0 w-3 h-3 bg-blue-600 cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              })}

              {/* GARIS PANDUAN RATA */}
              {activeGuides.map((g, idx) =>
                g.axis === "x" ? (
                  <div
                    key={`gx-${idx}`}
                    style={{
                      left: g.pos,
                      top: -2000,
                      width: 1.5,
                      height: 8000,
                      pointerEvents: "none",
                    }}
                    className="absolute bg-sky-500/85 z-[850]"
                  />
                ) : (
                  <div
                    key={`gy-${idx}`}
                    style={{
                      left: -2000,
                      top: g.pos,
                      width: 12000,
                      height: 1.5,
                      pointerEvents: "none",
                    }}
                    className="absolute bg-sky-500/85 z-[850]"
                  />
                )
              )}

              {/* LAYER 3: CORETAN PENA */}
              <svg
                className="absolute top-0 left-0 overflow-visible z-[900]"
                width="1"
                height="1"
                style={{ pointerEvents: "none" }}
              >
                {strokes.map((s) => (
                  <path
                    key={s.id}
                    d={pointsToSmoothSvgPath(s.points || [])}
                    fill="none"
                    stroke={s.color || "#dc2626"}
                    strokeWidth={s.strokeWidth || 3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      pointerEvents: tool === "eraser" ? "stroke" : "none",
                      cursor: tool === "eraser" ? "pointer" : "default",
                    }}
                    onPointerDown={(e) => {
                      if (tool === "eraser") {
                        e.stopPropagation();
                        void handleDeleteItem(s.id);
                      }
                    }}
                  />
                ))}
                {activeStroke && (
                  <path
                    d={pointsToSmoothSvgPath(activeStroke)}
                    fill="none"
                    stroke={penColor}
                    strokeWidth={penWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            </div>
          </div>
        </div>

        {/* PANEL PROPERTI PRO (KANAN) */}
        {showInspector && (
          <aside className="w-72 bg-white border-l border-neutral-200 flex flex-col shrink-0 z-30 overflow-y-auto">
            <div className="px-4 py-3 border-b border-neutral-200 flex justify-between items-center bg-neutral-50">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-800 flex items-center gap-1.5">
                <Sliders size={13} /> Properti{" "}
                {selectedIds.length > 1
                  ? `(${selectedIds.length} Objek)`
                  : "Objek"}
              </span>
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            {selectedIds.length > 1 ? (
              <div className="p-4 space-y-3 text-xs">
                <p className="font-semibold text-neutral-900">
                  {selectedIds.length} objek terpilih (Multi-Select)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleGroupSelected()}
                    className="py-2 px-2 bg-neutral-900 text-white text-[10px] uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Group size={12} /> Group (Ctrl+G)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUngroupSelected()}
                    className="py-2 px-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-[10px] uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Ungroup size={12} /> Ungroup
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySelected}
                    className="py-2 px-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-[10px] uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Copy size={12} /> Copy (Ctrl+C)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDuplicateSelected()}
                    className="py-2 px-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-[10px] uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Copy size={12} /> Duplikat
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteItemsByIds(selectedIds, true)}
                  className="w-full py-2 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Trash2 size={12} /> Hapus Semua Terpilih
                </button>
              </div>
            ) : !selectedItem ? (
              <div className="p-4 text-xs text-neutral-600 space-y-3">
                <p className="font-semibold text-neutral-900">
                  Tambah Konten & Dokumen
                </p>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="w-full py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white text-[11px] uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileUp size={14} /> Upload PDF Resolusi Tinggi
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2 px-3 bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload size={14} /> Upload Foto HD
                </button>

                <div className="pt-2 border-t border-neutral-200 space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-neutral-400 block">
                    Preset Teks Cepat
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleAddText({
                        label: "JUDUL UTAMA PROYEK",
                        fontSize: 32,
                        fontWeight: "bold",
                        width: 408,
                        height: 60,
                      })
                    }
                    className="w-full text-left px-3 py-2 border border-neutral-200 hover:border-neutral-900 bg-neutral-50 font-bold text-sm text-neutral-900 cursor-pointer"
                  >
                    + Heading Besar (32px Bold)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleAddText({
                        label: "Subjudul / Nama Zona",
                        fontSize: 20,
                        fontWeight: "bold",
                        width: 312,
                        height: 48,
                      })
                    }
                    className="w-full text-left px-3 py-1.5 border border-neutral-200 hover:border-neutral-900 bg-neutral-50 font-semibold text-xs text-neutral-800 cursor-pointer"
                  >
                    + Subjudul (20px)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleAddText({
                        label:
                          "Keterangan konsep desain & spesifikasi material...",
                        fontSize: 14,
                        fontWeight: "normal",
                        width: 336,
                        height: 84,
                      })
                    }
                    className="w-full text-left px-3 py-1.5 border border-neutral-200 hover:border-neutral-900 bg-neutral-50 font-normal text-xs text-neutral-600 cursor-pointer"
                  >
                    + Paragraf Keterangan (14px)
                  </button>
                </div>

                <div className="pt-2 border-t border-neutral-200 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSiteMapModal(true)}
                    className="w-full py-2 px-3 bg-sky-700 hover:bg-sky-800 text-white text-[10px] uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MapIcon size={13} /> Ambil Peta Google Maps
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSymbolModal(true)}
                    className="w-full py-2 px-3 border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-900 text-[10px] uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Compass size={13} /> Scrapbook Simbol
                  </button>
                </div>

                {clipboardItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handlePasteInternalClipboard()}
                    className="w-full py-2 px-3 border border-neutral-900 bg-white hover:bg-neutral-100 text-neutral-900 text-[11px] uppercase tracking-wider font-semibold cursor-pointer"
                  >
                    Tempel Clipboard ({clipboardItems.length})
                  </button>
                )}
              </div>
            ) : (
              <div className="p-4 space-y-4 text-xs">
                <div className="space-y-2 pb-3 border-b border-neutral-200">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-neutral-500">
                      {selectedItem.type === "symbol"
                        ? getSymbolDef(selectedItem.symbolId).label
                        : selectedItem.type === "polygon"
                        ? `Poligon (${
                            getPolygonPoints(selectedItem).length
                          } Titik)`
                        : selectedItem.type}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateItemField(selectedItem.id, {
                          locked: !selectedItem.locked,
                        })
                      }
                      className={`px-2 py-1 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer ${
                        selectedItem.locked
                          ? "bg-amber-500 text-neutral-950 border-amber-500 font-semibold"
                          : "bg-white text-neutral-700 border-neutral-300"
                      }`}
                    >
                      {selectedItem.locked ? (
                        <Lock size={11} />
                      ) : (
                        <Unlock size={11} />
                      )}
                      {selectedItem.locked ? "Terkunci" : "Lock"}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopySelected}
                      className="py-1.5 px-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-[10px] uppercase inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Copy size={11} /> Copy
                    </button>
                    {selectedItem.type === "image" && !selectedItem.locked ? (
                      <button
                        type="button"
                        onClick={() => setCropTargetItem(selectedItem)}
                        className="py-1.5 px-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-[10px] uppercase inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Crop size={11} /> Crop
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!!selectedItem.locked}
                        onClick={() => void handleDeleteItem(selectedItem.id)}
                        className="py-1.5 px-2 border border-rose-200 bg-rose-50 text-rose-700 text-[10px] uppercase inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 size={11} /> Hapus
                      </button>
                    )}
                  </div>
                  {selectedItem.groupId && (
                    <button
                      type="button"
                      onClick={() => void handleUngroupSelected()}
                      className="w-full py-1.5 border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-[10px] uppercase font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Ungroup size={11} /> Pecah Group
                    </button>
                  )}
                </div>

                {/* PANEL TIPOGRAFI LENGKAP UNTUK OBJEK TEKS */}
                {selectedItem.type === "text" && (
                  <div className="space-y-3 pb-3 border-b border-neutral-200">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-neutral-500 block">
                      Tipografi & Gaya Teks
                    </span>

                    <div className="space-y-1.5">
                      <label className="block text-[10px] text-neutral-500">
                        Jenis Huruf (Font)
                      </label>
                      <select
                        value={
                          selectedItem.fontFamily || "Inter, Arial, sans-serif"
                        }
                        onChange={(e) =>
                          void handleUpdateItemField(selectedItem.id, {
                            fontFamily: e.target.value,
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-neutral-300 bg-white text-xs text-neutral-900 cursor-pointer"
                      >
                        {customFonts.length > 0 && (
                          <optgroup label="Font Studio (public/fonts & Upload)">
                            {customFonts.map((cf) => (
                              <option
                                key={cf.name}
                                value={`'${cf.name}', sans-serif`}
                              >
                                {cf.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Font Bawaan">
                          {BUILTIN_FONTS.map((bf) => (
                            <option key={bf.value} value={bf.value}>
                              {bf.label}
                            </option>
                          ))}
                        </optgroup>
                      </select>

                      <button
                        type="button"
                        onClick={() => fontInputRef.current?.click()}
                        className="w-full py-1.5 px-2.5 border border-dashed border-neutral-400 bg-neutral-50 hover:bg-neutral-100 text-neutral-800 text-[10px] uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload size={11} /> Upload Font Lokal (Maks 10 MB)
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const rawUrl = window.prompt(
                            "Tempel link file Google Drive (akses 'Anyone with the link') atau URL file font (.ttf / .otf / .woff2):"
                          );
                          if (!rawUrl || !rawUrl.trim()) return;
                          const finalUrl = convertDriveFontLink(rawUrl);

                          const nameInput = window.prompt(
                            "Beri nama font ini (misal: Helvetica Neue):"
                          );
                          if (!nameInput || !nameInput.trim()) return;
                          const cleanName = nameInput.trim();

                          const entry: CustomFontEntry = {
                            name: cleanName,
                            dataUrl: finalUrl,
                          };
                          await registerCustomFontFace(cleanName, finalUrl);
                          await saveFontToIndexedDB(entry);
                          await setDoc(
                            doc(db, "studio_fonts", cleanName.toLowerCase()),
                            {
                              name: cleanName,
                              dataUrl: finalUrl,
                              updatedAt: serverTimestamp(),
                            }
                          );
                          setCustomFonts((prev) =>
                            mergeFontEntries(prev, [entry])
                          );
                          if (selectedItem && selectedItem.type === "text") {
                            await handleUpdateItemField(selectedItem.id, {
                              fontFamily: `'${cleanName}', sans-serif`,
                            });
                          }
                          showToast(`Font "${cleanName}" tersinkron ke tim!`);
                        }}
                        className="w-full py-1 px-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-600 text-[10px] uppercase tracking-wider cursor-pointer"
                      >
                        + Tambah Font lewat Link GDrive / URL
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] text-neutral-500">
                        Ukuran Font (px)
                      </label>
                      <div className="flex items-center border border-neutral-300">
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateItemField(selectedItem.id, {
                              fontSize: Math.max(
                                8,
                                (selectedItem.fontSize || 20) - 2
                              ),
                            })
                          }
                          className="px-2 py-1 hover:bg-neutral-100 cursor-pointer"
                        >
                          <Minus size={11} />
                        </button>
                        <input
                          type="number"
                          min={8}
                          max={200}
                          value={selectedItem.fontSize || 20}
                          onChange={(e) =>
                            void handleUpdateItemField(selectedItem.id, {
                              fontSize: Math.max(
                                8,
                                Number(e.target.value) || 16
                              ),
                            })
                          }
                          className="w-12 text-center text-xs font-semibold focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateItemField(selectedItem.id, {
                              fontSize: Math.min(
                                200,
                                (selectedItem.fontSize || 20) + 2
                              ),
                            })
                          }
                          className="px-2 py-1 hover:bg-neutral-100 cursor-pointer"
                        >
                          <Plus size={11} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      <button
                        type="button"
                        title="Tebal (Bold)"
                        onClick={() =>
                          void handleUpdateItemField(selectedItem.id, {
                            fontWeight:
                              (selectedItem.fontWeight || "bold") === "bold"
                                ? "normal"
                                : "bold",
                          })
                        }
                        className={`py-1.5 border flex justify-center cursor-pointer ${
                          (selectedItem.fontWeight || "bold") === "bold"
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                        }`}
                      >
                        <Bold size={13} />
                      </button>
                      <button
                        type="button"
                        title="Miring (Italic)"
                        onClick={() =>
                          void handleUpdateItemField(selectedItem.id, {
                            fontStyle:
                              selectedItem.fontStyle === "italic"
                                ? "normal"
                                : "italic",
                          })
                        }
                        className={`py-1.5 border flex justify-center cursor-pointer ${
                          selectedItem.fontStyle === "italic"
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                        }`}
                      >
                        <Italic size={13} />
                      </button>
                      <button
                        type="button"
                        title="Garis Bawah (Underline)"
                        onClick={() =>
                          void handleUpdateItemField(selectedItem.id, {
                            textUnderline: !selectedItem.textUnderline,
                          })
                        }
                        className={`py-1.5 border flex justify-center cursor-pointer ${
                          selectedItem.textUnderline
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                        }`}
                      >
                        <Underline size={13} />
                      </button>
                      <button
                        type="button"
                        title="Coret Tengah (Strikethrough)"
                        onClick={() =>
                          void handleUpdateItemField(selectedItem.id, {
                            textStrike: !selectedItem.textStrike,
                          })
                        }
                        className={`py-1.5 border flex justify-center cursor-pointer ${
                          selectedItem.textStrike
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                        }`}
                      >
                        <Strikethrough size={13} />
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: "left", icon: AlignLeft, title: "Rata Kiri" },
                          {
                            id: "center",
                            icon: AlignCenter,
                            title: "Rata Tengah",
                          },
                          {
                            id: "right",
                            icon: AlignRight,
                            title: "Rata Kanan",
                          },
                          {
                            id: "justify",
                            icon: AlignJustify,
                            title: "Rata Kiri-Kanan",
                          },
                        ] as { id: TextAlignMode; icon: any; title: string }[]
                      ).map((al) => {
                        const IconComp = al.icon;
                        const active =
                          (selectedItem.textAlign || "left") === al.id;
                        return (
                          <button
                            key={al.id}
                            type="button"
                            title={al.title}
                            onClick={() =>
                              void handleUpdateItemField(selectedItem.id, {
                                textAlign: al.id,
                              })
                            }
                            className={`py-1.5 border flex justify-center cursor-pointer ${
                              active
                                ? "bg-neutral-900 text-white border-neutral-900"
                                : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                            }`}
                          >
                            <IconComp size={13} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(selectedItem.type === "hatch" ||
                  selectedItem.type === "polygon") && (
                  <div className="space-y-2 pb-3 border-b border-neutral-200">
                    <input
                      type="text"
                      value={selectedItem.content || ""}
                      onChange={(e) =>
                        void handleUpdateItemField(selectedItem.id, {
                          content: e.target.value,
                        })
                      }
                      placeholder="Label Zona"
                      className="w-full px-2.5 py-1.5 border border-neutral-300 text-xs select-text"
                    />
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          "diagonal",
                          "cross",
                          "dots",
                          "solid",
                        ] as HatchPatternId[]
                      ).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() =>
                            void handleUpdateItemField(selectedItem.id, {
                              hatchPattern: p,
                            })
                          }
                          className={`py-1 text-[10px] uppercase border cursor-pointer ${
                            (selectedItem.hatchPattern || "diagonal") === p
                              ? "bg-neutral-900 text-white border-neutral-900"
                              : "bg-white text-neutral-600 border-neutral-300"
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedItem.type === "symbol" &&
                  (() => {
                    const sDef = getSymbolDef(selectedItem.symbolId);
                    return (
                      <div className="space-y-2 pb-3 border-b border-neutral-200">
                        {sDef.text3Label && (
                          <input
                            type="text"
                            value={selectedItem.text3 || ""}
                            onChange={(e) =>
                              void handleUpdateItemField(selectedItem.id, {
                                text3: e.target.value,
                              })
                            }
                            placeholder={sDef.text3Label}
                            className="w-full px-2.5 py-1.5 border border-neutral-300 text-xs select-text"
                          />
                        )}
                        {sDef.text1Label && (
                          <input
                            type="text"
                            value={selectedItem.content || ""}
                            onChange={(e) =>
                              void handleUpdateItemField(selectedItem.id, {
                                content: e.target.value,
                              })
                            }
                            placeholder={sDef.text1Label}
                            className="w-full px-2.5 py-1.5 border border-neutral-300 text-xs select-text"
                          />
                        )}
                        {sDef.text2Label && (
                          <input
                            type="text"
                            value={selectedItem.text2 || ""}
                            onChange={(e) =>
                              void handleUpdateItemField(selectedItem.id, {
                                text2: e.target.value,
                              })
                            }
                            placeholder={sDef.text2Label}
                            className="w-full px-2.5 py-1.5 border border-neutral-300 text-xs select-text"
                          />
                        )}
                      </div>
                    );
                  })()}

                {(selectedItem.type === "symbol" ||
                  selectedItem.type === "text" ||
                  selectedItem.type === "hatch" ||
                  selectedItem.type === "polygon") && (
                  <div className="space-y-2 pb-3 border-b border-neutral-200">
                    <span className="text-[10px] text-neutral-500 block">
                      Warna
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {QUICK_PRO_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            void handleUpdateItemField(selectedItem.id, {
                              color: hex,
                            })
                          }
                          style={{ backgroundColor: hex }}
                          className="w-5 h-5 rounded-full border border-neutral-400 cursor-pointer"
                        />
                      ))}
                      <input
                        type="color"
                        value={normalizeColorToHex(
                          selectedItem.color || "#171717",
                          "#171717"
                        )}
                        onChange={(e) =>
                          void handleUpdateItemField(selectedItem.id, {
                            color: e.target.value,
                          })
                        }
                        className="w-6 h-6 p-0 border border-neutral-300 cursor-pointer ml-auto"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2 pb-3 border-b border-neutral-200">
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      disabled={!!selectedItem.locked}
                      value={Math.round(selectedItem.x || 0)}
                      onChange={(e) =>
                        void handleUpdateItemField(selectedItem.id, {
                          x: Number(e.target.value) || 0,
                        })
                      }
                      className="px-2 py-1 border border-neutral-300 text-xs"
                      title="X"
                    />
                    <input
                      type="number"
                      disabled={!!selectedItem.locked}
                      value={Math.round(selectedItem.y || 0)}
                      onChange={(e) =>
                        void handleUpdateItemField(selectedItem.id, {
                          y: Number(e.target.value) || 0,
                        })
                      }
                      className="px-2 py-1 border border-neutral-300 text-xs"
                      title="Y"
                    />
                    <input
                      type="number"
                      disabled={!!selectedItem.locked}
                      value={Math.round(selectedItem.width || 0)}
                      onChange={(e) => {
                        const w = Math.max(36, Number(e.target.value) || 36);
                        if (selectedItem.type === "polygon")
                          void handleScalePolygonDimension(
                            selectedItem,
                            w,
                            selectedItem.height || 170
                          );
                        else
                          void handleUpdateItemField(selectedItem.id, {
                            width: w,
                          });
                      }}
                      className="px-2 py-1 border border-neutral-300 text-xs"
                      title="Lebar"
                    />
                    <input
                      type="number"
                      disabled={!!selectedItem.locked}
                      value={Math.round(selectedItem.height || 0)}
                      onChange={(e) => {
                        const h = Math.max(36, Number(e.target.value) || 36);
                        if (selectedItem.type === "polygon")
                          void handleScalePolygonDimension(
                            selectedItem,
                            selectedItem.width || 240,
                            h
                          );
                        else
                          void handleUpdateItemField(selectedItem.id, {
                            height: h,
                          });
                      }}
                      className="px-2 py-1 border border-neutral-300 text-xs"
                      title="Tinggi"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      disabled={!!selectedItem.locked}
                      onClick={() =>
                        void handleUpdateItemField(selectedItem.id, {
                          rotation: ((selectedItem.rotation || 0) + 90) % 360,
                        })
                      }
                      className="py-1 border border-neutral-300 text-[10px] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCw size={11} /> +90°
                    </button>
                    <button
                      type="button"
                      disabled={!!selectedItem.locked}
                      onClick={() =>
                        void handleUpdateItemField(selectedItem.id, {
                          flipX: !selectedItem.flipX,
                        })
                      }
                      className="py-1 border border-neutral-300 text-[10px] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FlipHorizontal size={11} /> H
                    </button>
                    <button
                      type="button"
                      disabled={!!selectedItem.locked}
                      onClick={() =>
                        void handleUpdateItemField(selectedItem.id, {
                          flipY: !selectedItem.flipY,
                        })
                      }
                      className="py-1 border border-neutral-300 text-[10px] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FlipVertical size={11} /> V
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void handleLayerOrder(selectedItem, "front")
                      }
                      className="py-1 border border-neutral-300 flex justify-center cursor-pointer"
                    >
                      <ArrowUpToLine size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLayerOrder(selectedItem, "up")}
                      className="py-1 border border-neutral-300 flex justify-center cursor-pointer"
                    >
                      <ChevronUp size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleLayerOrder(selectedItem, "down")
                      }
                      className="py-1 border border-neutral-300 flex justify-center cursor-pointer"
                    >
                      <ChevronDown size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleLayerOrder(selectedItem, "back")
                      }
                      className="py-1 border border-neutral-300 flex justify-center cursor-pointer"
                    >
                      <ArrowDownToLine size={12} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  <button
                    type="button"
                    disabled={!!selectedItem.locked}
                    onClick={() =>
                      void handleAlignItemToSheet(selectedItem, "left")
                    }
                    className="py-1 border border-neutral-300 cursor-pointer"
                  >
                    Kiri
                  </button>
                  <button
                    type="button"
                    disabled={!!selectedItem.locked}
                    onClick={() =>
                      void handleAlignItemToSheet(selectedItem, "centerX")
                    }
                    className="py-1 border border-neutral-300 cursor-pointer"
                  >
                    Tengah H
                  </button>
                  <button
                    type="button"
                    disabled={!!selectedItem.locked}
                    onClick={() =>
                      void handleAlignItemToSheet(selectedItem, "right")
                    }
                    className="py-1 border border-neutral-300 cursor-pointer"
                  >
                    Kanan
                  </button>
                  <button
                    type="button"
                    disabled={!!selectedItem.locked}
                    onClick={() =>
                      void handleAlignItemToSheet(selectedItem, "top")
                    }
                    className="py-1 border border-neutral-300 cursor-pointer"
                  >
                    Atas
                  </button>
                  <button
                    type="button"
                    disabled={!!selectedItem.locked}
                    onClick={() =>
                      void handleAlignItemToSheet(selectedItem, "centerY")
                    }
                    className="py-1 border border-neutral-300 cursor-pointer"
                  >
                    Tengah V
                  </button>
                  <button
                    type="button"
                    disabled={!!selectedItem.locked}
                    onClick={() =>
                      void handleAlignItemToSheet(selectedItem, "bottom")
                    }
                    className="py-1 border border-neutral-300 cursor-pointer"
                  >
                    Bawah
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* MODALS */}
      {showSiteMapModal && (
        <SiteMapModal
          onInsertMap={handleInsertSiteMap}
          onClose={() => setShowSiteMapModal(false)}
        />
      )}
      {showSymbolModal && (
        <SymbolPickerModal
          initialCategory={
            activeBoardId === "site_analysis" ? "Analisa Site" : "all"
          }
          onInsert={handleInsertArchSymbol}
          onClose={() => setShowSymbolModal(false)}
        />
      )}
      {showCoverModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-md max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <h4 className="text-sm font-semibold uppercase tracking-wider">
                Edit Cover
              </h4>
              <button
                type="button"
                onClick={() => setShowCoverModal(false)}
                className="cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveCoverSettings} className="space-y-3">
              <input
                type="text"
                value={coverSubtitle}
                onChange={(e) => setCoverSubtitle(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs uppercase"
              />
              <div className="flex flex-wrap gap-1">
                {COVER_SUBTITLE_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCoverSubtitle(p)}
                    className="px-2 py-0.5 text-[9px] border border-neutral-200 bg-neutral-50 cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={coverTitle}
                onChange={(e) => setCoverTitle(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-sm font-semibold uppercase"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={coverDate}
                  onChange={(e) => setCoverDate(e.target.value)}
                  className="flex-1 px-3 py-2 border border-neutral-300 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setCoverDate(formatTodayDDMMYYYY())}
                  className="px-3 py-2 text-[10px] border border-neutral-300 cursor-pointer"
                >
                  Hari Ini
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {COVER_BG_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => applyCoverBgColor(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className="w-6 h-6 rounded-full border border-neutral-400 cursor-pointer"
                  />
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={safeCoverBg}
                  onChange={(e) => applyCoverBgColor(e.target.value)}
                  className="w-10 h-9 border border-neutral-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={coverBgInput}
                  onChange={(e) => {
                    setCoverBgInput(e.target.value);
                    const c = normalizeColorToHex(e.target.value, "");
                    if (c) setCoverBgColor(c);
                  }}
                  className="flex-1 px-3 py-2 border border-neutral-300 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => applyCoverBgColor(DEFAULT_COVER_BG)}
                  className="px-2.5 py-2 text-[10px] border border-neutral-300 cursor-pointer"
                >
                  Default
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(["auto", "light", "dark"] as CoverTextMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCoverTextMode(m)}
                    className={`py-1.5 text-xs border cursor-pointer ${
                      coverTextMode === m
                        ? "bg-neutral-900 text-white"
                        : "bg-white"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsStudioDefault}
                  onChange={(e) => setSaveAsStudioDefault(e.target.checked)}
                />
                Jadikan default semua proyek
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCoverModal(false)}
                  className="px-4 py-2 text-xs border border-neutral-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs bg-neutral-900 text-white font-semibold cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showImageModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <h4 className="text-sm font-semibold uppercase">
                Pin Gambar lewat Link
              </h4>
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddImageByUrl} className="space-y-3">
              <input
                type="url"
                required
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Link Google Drive / URL Gambar"
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
              <input
                type="text"
                value={imageCaptionInput}
                onChange={(e) => setImageCaptionInput(e.target.value)}
                placeholder="Keterangan (opsional)"
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImageModal(false)}
                  className="px-4 py-2 text-xs border border-neutral-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs bg-neutral-900 text-white cursor-pointer"
                >
                  Tempel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {duplicateBoardTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <h4 className="text-sm font-semibold uppercase tracking-wider flex items-center gap-2">
                <Copy size={15} /> Duplikat Papan "{duplicateBoardTarget.label}"
              </h4>
              <button
                type="button"
                disabled={duplicatingBoard}
                onClick={() => setDuplicateBoardTarget(null)}
                className="cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-600 mb-1">
                  Nama Tab Papan Baru
                </label>
                <input
                  type="text"
                  value={duplicateBoardName}
                  onChange={(e) => setDuplicateBoardName(e.target.value)}
                  placeholder="Contoh: 02. 3D Concept [R3]"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm font-semibold focus:outline-none focus:border-neutral-900 select-text"
                />
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  disabled={duplicatingBoard}
                  onClick={() => void handleDuplicateBoardTab(true)}
                  className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-xs uppercase tracking-wider font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Copy size={14} />{" "}
                  {duplicatingBoard
                    ? "Menduplikat..."
                    : "Duplikat Papan + Seluruh Isinya"}
                </button>
                <button
                  type="button"
                  disabled={duplicatingBoard}
                  onClick={() => void handleDuplicateBoardTab(false)}
                  className="w-full py-2.5 px-4 border border-neutral-900 bg-white hover:bg-neutral-100 text-neutral-900 text-xs uppercase tracking-wider font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Plus size={14} /> Duplikat Lembar & Judul Saja (Tanpa Gambar)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {cropTargetItem && (
        <CropImageModal
          item={cropTargetItem}
          onSave={handleSaveCrop}
          onClose={() => setCropTargetItem(null)}
        />
      )}
    </div>
  );
}

function CropImageModal({
  item,
  onSave,
  onClose,
}: {
  item: BoardItem;
  onSave: (
    crop: ImageCrop | null,
    nextWidth?: number,
    nextHeight?: number
  ) => Promise<void>;
  onClose: () => void;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({
    w: 1000,
    h: 750,
  });
  const [rect, setRect] = useState(
    item.crop
      ? { x: item.crop.x, y: item.crop.y, w: item.crop.w, h: item.crop.h }
      : { x: 5, y: 5, w: 90, h: 90 }
  );
  const [action, setAction] = useState<{
    mode: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    orig: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!action || !boxRef.current) return;
    const b = boxRef.current.getBoundingClientRect();
    if (!b.width || !b.height) return;
    const dx = ((e.clientX - action.startX) / b.width) * 100;
    const dy = ((e.clientY - action.startY) / b.height) * 100;
    const { x, y, w, h } = action.orig;
    if (action.mode === "move") {
      setRect({
        x: Math.max(0, Math.min(100 - w, x + dx)),
        y: Math.max(0, Math.min(100 - h, y + dy)),
        w,
        h,
      });
      return;
    }
    let nx = x,
      ny = y,
      nw = w,
      nh = h;
    if (action.mode === "se") {
      nw = Math.max(10, Math.min(100 - x, w + dx));
      nh = Math.max(10, Math.min(100 - y, h + dy));
    } else if (action.mode === "sw") {
      nx = Math.max(0, Math.min(x + w - 10, x + dx));
      nw = x + w - nx;
      nh = Math.max(10, Math.min(100 - y, h + dy));
    } else if (action.mode === "ne") {
      nw = Math.max(10, Math.min(100 - x, w + dx));
      ny = Math.max(0, Math.min(y + h - 10, y + dy));
      nh = y + h - ny;
    } else if (action.mode === "nw") {
      nx = Math.max(0, Math.min(x + w - 10, x + dx));
      nw = x + w - nx;
      ny = Math.max(0, Math.min(y + h - 10, y + dy));
      nh = y + h - ny;
    }
    setRect({ x: nx, y: ny, w: nw, h: nh });
  };

  const handleConfirm = async () => {
    setSaving(true);
    try {
      const isFull =
        rect.x <= 0.5 && rect.y <= 0.5 && rect.w >= 99.5 && rect.h >= 99.5;
      const cardW = item.width || 360;
      if (isFull) {
        await onSave(
          null,
          cardW,
          Math.max(
            120,
            Math.min(480, Math.round(cardW / (natSize.w / natSize.h)))
          )
        );
      } else {
        const aspect = (natSize.w * rect.w) / Math.max(1, natSize.h * rect.h);
        await onSave(
          {
            x: Number(rect.x.toFixed(2)),
            y: Number(rect.y.toFixed(2)),
            w: Number(rect.w.toFixed(2)),
            h: Number(rect.h.toFixed(2)),
            aspect: Number(aspect.toFixed(4)),
          },
          cardW,
          Math.max(120, Math.min(480, Math.round(cardW / aspect)))
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 select-none"
      onPointerMove={handlePointerMove}
      onPointerUp={() => setAction(null)}
    >
      <div className="bg-white border border-neutral-200 w-full max-w-2xl flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-neutral-200 flex justify-between items-center bg-neutral-50">
          <h4 className="text-sm font-semibold uppercase flex items-center gap-2">
            <Crop size={16} /> Crop Foto
          </h4>
          <button type="button" onClick={onClose} className="cursor-pointer">
            <X size={20} />
          </button>
        </div>
        <div className="p-6 bg-neutral-900 flex items-center justify-center">
          <div
            ref={boxRef}
            className="relative inline-block overflow-hidden max-w-full"
          >
            <img
              src={item.content}
              alt="Crop"
              draggable={false}
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth)
                  setNatSize({
                    w: e.currentTarget.naturalWidth,
                    h: e.currentTarget.naturalHeight,
                  });
              }}
              className="max-h-[55vh] max-w-full block pointer-events-none"
            />
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setAction({
                  mode: "move",
                  startX: e.clientX,
                  startY: e.clientY,
                  orig: { ...rect },
                });
              }}
              style={{
                left: `${rect.x}%`,
                top: `${rect.y}%`,
                width: `${rect.w}%`,
                height: `${rect.h}%`,
                boxShadow: "0 0 0 9999px rgba(0,0,0,0.58)",
              }}
              className="absolute border-2 border-white cursor-move"
            >
              {(["nw", "ne", "sw", "se"] as const).map((c) => (
                <div
                  key={c}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setAction({
                      mode: c,
                      startX: e.clientX,
                      startY: e.clientY,
                      orig: { ...rect },
                    });
                  }}
                  className={`absolute w-4 h-4 bg-white border-2 border-neutral-900 ${
                    c === "nw"
                      ? "-left-2 -top-2 cursor-nwse-resize"
                      : c === "ne"
                      ? "-right-2 -top-2 cursor-nesw-resize"
                      : c === "sw"
                      ? "-left-2 -bottom-2 cursor-nesw-resize"
                      : "-right-2 -bottom-2 cursor-nwse-resize"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-neutral-200 bg-white flex justify-between">
          <button
            type="button"
            onClick={() => setRect({ x: 0, y: 0, w: 100, h: 100 })}
            className="px-3 py-2 text-xs border border-neutral-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw size={12} /> Reset
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs border border-neutral-300 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirm}
              className="px-5 py-2 text-xs bg-neutral-900 text-white font-semibold cursor-pointer"
            >
              {saving ? "Menyimpan..." : "Terapkan Crop"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
