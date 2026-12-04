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
  Edit2,
  Layers,
  Lock,
  Unlock,
  Compass,
  RotateCw,
  FlipHorizontal,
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
type BoardTabId = "moodboard" | "render_3d";
type ImageQualityMode = "standard" | "hd" | "original";
type ArchSymbolId =
  | "view_arrow"
  | "flow_arrow"
  | "north_arrow"
  | "elevation_tag"
  | "section_cut"
  | "detail_callout"
  | "grid_axis";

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

interface BoardItem {
  id: string;
  projectId: string;
  boardId?: BoardTabId;
  type: "sticky" | "image" | "text" | "frame" | "stroke" | "symbol";
  symbolId?: ArchSymbolId;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  flipX?: boolean;
  content?: string;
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

const GRID_SIZE = 24;
const PAGE_GAP = 96;
const ALIGN_THRESHOLD = 8;
// Default warna Cover: rgb(216, 211, 188) = #d8d3bc
const DEFAULT_COVER_BG = "#d8d3bc";

const STUDIO_LOGO_URL =
  "https://lh3.googleusercontent.com/d/1vvDEhKNalvn0WCR1JI_FBV3C2FjdnQvF";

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

function getDefaultCoverSubtitle(boardId: BoardTabId): string {
  return boardId === "render_3d" ? "3D IMAGE CONCEPT FOR" : "MOOD IMAGES FOR";
}

const COVER_SUBTITLE_PRESETS = [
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
  a4: { label: "A4", shortMm: 210, longMm: 297, shortPx: 794, longPx: 1123, footerPx: 48 },
  a3: { label: "A3", shortMm: 297, longMm: 420, shortPx: 1123, longPx: 1587, footerPx: 56 },
  a2: { label: "A2", shortMm: 420, longMm: 594, shortPx: 1587, longPx: 2245, footerPx: 72 },
  a1: { label: "A1", shortMm: 594, longMm: 841, shortPx: 2245, longPx: 3179, footerPx: 96 },
  f4: { label: "F4", shortMm: 216, longMm: 330, shortPx: 816, longPx: 1247, footerPx: 48 },
  slide: { label: "16:9 Slide", shortMm: 190.5, longMm: 338.7, shortPx: 720, longPx: 1280, footerPx: 48 },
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

const ARCH_SYMBOL_DEFS: {
  id: ArchSymbolId;
  label: string;
  category: string;
  defaultW: number;
  defaultH: number;
  defaultText: string;
}[] = [
  {
    id: "view_arrow",
    label: "Arah Pandang / Kamera",
    category: "Arah",
    defaultW: 120,
    defaultH: 72,
    defaultText: "VIEW 01",
  },
  {
    id: "flow_arrow",
    label: "Panah Sirkulasi / Akses",
    category: "Arah",
    defaultW: 144,
    defaultH: 64,
    defaultText: "AKSES",
  },
  {
    id: "north_arrow",
    label: "Simbol Utara (North)",
    category: "Arah",
    defaultW: 72,
    defaultH: 96,
    defaultText: "U",
  },
  {
    id: "elevation_tag",
    label: "Elevasi / Peil Lantai",
    category: "Elevasi",
    defaultW: 120,
    defaultH: 64,
    defaultText: "±0.00",
  },
  {
    id: "section_cut",
    label: "Simbol Garis Potongan",
    category: "Potongan",
    defaultW: 192,
    defaultH: 72,
    defaultText: "A",
  },
  {
    id: "detail_callout",
    label: "Penanda Detail (Callout)",
    category: "Detail",
    defaultW: 96,
    defaultH: 96,
    defaultText: "D1",
  },
  {
    id: "grid_axis",
    label: "Simbol As / Grid",
    category: "Detail",
    defaultW: 72,
    defaultH: 96,
    defaultText: "1",
  },
];

function getSymbolDef(symId?: string) {
  return (
    ARCH_SYMBOL_DEFS.find((s) => s.id === symId) || ARCH_SYMBOL_DEFS[0]
  );
}

function renderSymbolSvgString(
  symId: ArchSymbolId,
  labelText: string,
  color: string
): string {
  const stroke = escapeHtml(color || "#171717");
  const txt = escapeHtml(labelText || "");

  if (symId === "view_arrow") {
    return `<svg viewBox="0 0 120 72" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <polygon points="14,18 66,36 14,54" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round"/>
      <line x1="66" y1="36" x2="106" y2="36" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>
      <polyline points="98,29 106,36 98,43" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="27" y="40" text-anchor="middle" font-size="11" font-weight="700" font-family="Arial,sans-serif" fill="${stroke}">${txt}</text>
    </svg>`;
  }

  if (symId === "flow_arrow") {
    return `<svg viewBox="0 0 144 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <line x1="12" y1="38" x2="128" y2="38" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
      <polyline points="116,28 128,38 116,48" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="70" y="23" text-anchor="middle" font-size="11" font-weight="700" letter-spacing="1.2" font-family="Arial,sans-serif" fill="${stroke}">${txt}</text>
    </svg>`;
  }

  if (symId === "north_arrow") {
    return `<svg viewBox="0 0 72 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <text x="36" y="18" text-anchor="middle" font-size="14" font-weight="700" font-family="Arial,sans-serif" fill="${stroke}">${txt}</text>
      <polygon points="36,24 22,76 36,64" fill="${stroke}"/>
      <polygon points="36,24 50,76 36,64" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="36" cy="78" r="3" fill="${stroke}"/>
    </svg>`;
  }

  if (symId === "elevation_tag") {
    return `<svg viewBox="0 0 120 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <line x1="10" y1="42" x2="110" y2="42" stroke="${stroke}" stroke-width="2.2"/>
      <polygon points="28,42 16,24 40,24" fill="${stroke}"/>
      <text x="74" y="34" text-anchor="middle" font-size="13" font-weight="700" font-family="Arial,sans-serif" fill="${stroke}">${txt}</text>
    </svg>`;
  }

  if (symId === "section_cut") {
    return `<svg viewBox="0 0 192 72" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <circle cx="32" cy="36" r="16" fill="none" stroke="${stroke}" stroke-width="2.2"/>
      <text x="32" y="41" text-anchor="middle" font-size="13" font-weight="700" font-family="Arial,sans-serif" fill="${stroke}">${txt}</text>
      <line x1="48" y1="36" x2="164" y2="36" stroke="${stroke}" stroke-width="2.2" stroke-dasharray="10,5,3,5"/>
      <polygon points="56,36 46,28 46,44" fill="${stroke}"/>
      <circle cx="164" cy="36" r="5" fill="${stroke}"/>
    </svg>`;
  }

  if (symId === "detail_callout") {
    return `<svg viewBox="0 0 96 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <circle cx="48" cy="48" r="32" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-dasharray="6,4"/>
      <circle cx="48" cy="48" r="20" fill="none" stroke="${stroke}" stroke-width="1.8"/>
      <text x="48" y="53" text-anchor="middle" font-size="13" font-weight="700" font-family="Arial,sans-serif" fill="${stroke}">${txt}</text>
    </svg>`;
  }

  return `<svg viewBox="0 0 72 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <circle cx="36" cy="24" r="15" fill="none" stroke="${stroke}" stroke-width="2.2"/>
    <text x="36" y="29" text-anchor="middle" font-size="12" font-weight="700" font-family="Arial,sans-serif" fill="${stroke}">${txt}</text>
    <line x1="36" y1="39" x2="36" y2="88" stroke="${stroke}" stroke-width="1.8" stroke-dasharray="8,4,2,4"/>
  </svg>`;
}

function ArchSymbolGraphic({
  symId,
  labelText,
  color,
  flipX,
}: {
  symId?: ArchSymbolId;
  labelText?: string;
  color?: string;
  flipX?: boolean;
}) {
  const def = getSymbolDef(symId);
  const stroke = color || "#171717";
  const txt = labelText || def.defaultText;

  return (
    <div
      style={{
        transform: flipX ? "scaleX(-1)" : undefined,
      }}
      className="w-full h-full flex items-center justify-center pointer-events-none"
    >
      {def.id === "view_arrow" && (
        <svg viewBox="0 0 120 72" className="w-full h-full">
          <polygon
            points="14,18 66,36 14,54"
            fill="none"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <line
            x1="66"
            y1="36"
            x2="106"
            y2="36"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <polyline
            points="98,29 106,36 98,43"
            fill="none"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="27"
            y="40"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={stroke}
          >
            {txt}
          </text>
        </svg>
      )}

      {def.id === "flow_arrow" && (
        <svg viewBox="0 0 144 64" className="w-full h-full">
          <line
            x1="12"
            y1="38"
            x2="128"
            y2="38"
            stroke={stroke}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <polyline
            points="116,28 128,38 116,48"
            fill="none"
            stroke={stroke}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="70"
            y="23"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            letterSpacing="1.2"
            fill={stroke}
          >
            {txt}
          </text>
        </svg>
      )}

      {def.id === "north_arrow" && (
        <svg viewBox="0 0 72 96" className="w-full h-full">
          <text
            x="36"
            y="18"
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill={stroke}
          >
            {txt}
          </text>
          <polygon points="36,24 22,76 36,64" fill={stroke} />
          <polygon
            points="36,24 50,76 36,64"
            fill="none"
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="36" cy="78" r="3" fill={stroke} />
        </svg>
      )}

      {def.id === "elevation_tag" && (
        <svg viewBox="0 0 120 64" className="w-full h-full">
          <line
            x1="10"
            y1="42"
            x2="110"
            y2="42"
            stroke={stroke}
            strokeWidth="2.2"
          />
          <polygon points="28,42 16,24 40,24" fill={stroke} />
          <text
            x="74"
            y="34"
            textAnchor="middle"
            fontSize="13"
            fontWeight="700"
            fill={stroke}
          >
            {txt}
          </text>
        </svg>
      )}

      {def.id === "section_cut" && (
        <svg viewBox="0 0 192 72" className="w-full h-full">
          <circle
            cx="32"
            cy="36"
            r="16"
            fill="none"
            stroke={stroke}
            strokeWidth="2.2"
          />
          <text
            x="32"
            y="41"
            textAnchor="middle"
            fontSize="13"
            fontWeight="700"
            fill={stroke}
          >
            {txt}
          </text>
          <line
            x1="48"
            y1="36"
            x2="164"
            y2="36"
            stroke={stroke}
            strokeWidth="2.2"
            strokeDasharray="10,5,3,5"
          />
          <polygon points="56,36 46,28 46,44" fill={stroke} />
          <circle cx="164" cy="36" r="5" fill={stroke} />
        </svg>
      )}

      {def.id === "detail_callout" && (
        <svg viewBox="0 0 96 96" className="w-full h-full">
          <circle
            cx="48"
            cy="48"
            r="32"
            fill="none"
            stroke={stroke}
            strokeWidth="2.2"
            strokeDasharray="6,4"
          />
          <circle
            cx="48"
            cy="48"
            r="20"
            fill="none"
            stroke={stroke}
            strokeWidth="1.8"
          />
          <text
            x="48"
            y="53"
            textAnchor="middle"
            fontSize="13"
            fontWeight="700"
            fill={stroke}
          >
            {txt}
          </text>
        </svg>
      )}

      {def.id === "grid_axis" && (
        <svg viewBox="0 0 72 96" className="w-full h-full">
          <circle
            cx="36"
            cy="24"
            r="15"
            fill="none"
            stroke={stroke}
            strokeWidth="2.2"
          />
          <text
            x="36"
            y="29"
            textAnchor="middle"
            fontSize="12"
            fontWeight="700"
            fill={stroke}
          >
            {txt}
          </text>
          <line
            x1="36"
            y1="39"
            x2="36"
            y2="88"
            stroke={stroke}
            strokeWidth="1.8"
            strokeDasharray="8,4,2,4"
          />
        </svg>
      )}
    </div>
  );
}

function formatTodayDDMMYYYY(): string {
  const d = new Date();
  const day = d.getDate();
  const month = d.getMonth() + 1;
  return `${day < 10 ? "0" + day : day}-${month < 10 ? "0" + month : month}-${d.getFullYear()}`;
}

function normalizeColorToHex(raw: string, fallback = DEFAULT_COVER_BG): string {
  const clean = (raw || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    return (
      "#" + clean[1] + clean[1] + clean[2] + clean[2] + clean[3] + clean[3]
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
  if (matchD && matchD[1]) return `https://lh3.googleusercontent.com/d/${matchD[1]}`;
  const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId && matchId[1]) return `https://lh3.googleusercontent.com/d/${matchId[1]}`;
  return url;
}

function pointsToSvgPath(points: Point[]): string {
  if (!points || points.length === 0) return "";
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${points[0].y + 0.1}`;
  }
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}`;
  }
  return d;
}

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
        const cardW = Math.min(432, Math.max(216, Math.round(natW * 0.25)));
        const cardH = Math.max(120, Math.min(480, Math.round(cardW * ratio)));

        if (qualityMode === "original" && rawDataUrl.length <= 780000) {
          resolve({ dataUrl: rawDataUrl, width: cardW, height: cardH });
          return;
        }

        const isHd = qualityMode === "hd" || qualityMode === "original";
        const maxSide = isHd ? 2048 : 1200;
        const maxChars = isHd ? 760000 : 460000;
        const startQuality = isHd ? 0.92 : 0.8;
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

        while (dataUrl.length > maxChars && q > 0.4) {
          q -= 0.1;
          dataUrl = canvas.toDataURL("image/jpeg", q);
        }

        let scaleStep = 0.8;
        while (dataUrl.length > maxChars && scaleStep >= 0.4) {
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
            dataUrl = c2.toDataURL("image/jpeg", 0.78);
          }
          scaleStep -= 0.15;
        }

        resolve({
          dataUrl,
          width: cardW,
          height: cardH,
          tooLarge: qualityMode === "original" && rawDataUrl.length > 780000,
        });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(blob);
  });
}

// Hitung posisi snap rata tengah / tepi terhadap item lain di papan
function computeSmartAlignment(
  movingId: string,
  rawX: number,
  rawY: number,
  w: number,
  h: number,
  otherItems: BoardItem[]
): { x: number; y: number; guides: AlignGuideLine[] } {
  let x = rawX;
  let y = rawY;
  const guides: AlignGuideLine[] = [];

  const mLeft = x;
  const mCenterX = x + w / 2;
  const mRight = x + w;
  const mTop = y;
  const mCenterY = y + h / 2;
  const mBottom = y + h;

  let bestDx = ALIGN_THRESHOLD + 1;
  let snapX: number | null = null;
  let guideXPos: number | null = null;

  let bestDy = ALIGN_THRESHOLD + 1;
  let snapY: number | null = null;
  let guideYPos: number | null = null;

  for (let i = 0; i < otherItems.length; i++) {
    const o = otherItems[i];
    if (o.id === movingId || o.type === "stroke") continue;
    const ow = o.width || 240;
    const oh = o.height || 180;
    const oLeft = o.x;
    const oCenterX = o.x + ow / 2;
    const oRight = o.x + ow;
    const oTop = o.y;
    const oCenterY = o.y + oh / 2;
    const oBottom = o.y + oh;

    // Kandidat sejajar vertikal (garis X)
    const xCandidates: { diff: number; nextX: number; gPos: number }[] = [
      { diff: Math.abs(mLeft - oLeft), nextX: oLeft, gPos: oLeft },
      { diff: Math.abs(mCenterX - oCenterX), nextX: oCenterX - w / 2, gPos: oCenterX },
      { diff: Math.abs(mRight - oRight), nextX: oRight - w, gPos: oRight },
      { diff: Math.abs(mLeft - oRight), nextX: oRight, gPos: oRight },
      { diff: Math.abs(mRight - oLeft), nextX: oLeft - w, gPos: oLeft },
    ];

    for (let c = 0; c < xCandidates.length; c++) {
      if (xCandidates[c].diff <= ALIGN_THRESHOLD && xCandidates[c].diff < bestDx) {
        bestDx = xCandidates[c].diff;
        snapX = xCandidates[c].nextX;
        guideXPos = xCandidates[c].gPos;
      }
    }

    // Kandidat sejajar horizontal (garis Y)
    const yCandidates: { diff: number; nextY: number; gPos: number }[] = [
      { diff: Math.abs(mTop - oTop), nextY: oTop, gPos: oTop },
      { diff: Math.abs(mCenterY - oCenterY), nextY: oCenterY - h / 2, gPos: oCenterY },
      { diff: Math.abs(mBottom - oBottom), nextY: oBottom - h, gPos: oBottom },
      { diff: Math.abs(mTop - oBottom), nextY: oBottom, gPos: oBottom },
      { diff: Math.abs(mBottom - oTop), nextY: oTop - h, gPos: oTop },
    ];

    for (let r = 0; r < yCandidates.length; r++) {
      if (yCandidates[r].diff <= ALIGN_THRESHOLD && yCandidates[r].diff < bestDy) {
        bestDy = yCandidates[r].diff;
        snapY = yCandidates[r].nextY;
        guideYPos = yCandidates[r].gPos;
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

  const schematicUnlocked = isSchematicOrLater(project);
  const [activeBoardId, setActiveBoardId] = useState<BoardTabId>(() =>
    schematicUnlocked ? "render_3d" : "moodboard"
  );

  const [allProjectItems, setAllProjectItems] = useState<BoardItem[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);

  const [pan, setPan] = useState<Point>({ x: 80, y: 40 });
  const [zoom, setZoom] = useState<number>(0.65);
  const [tool, setTool] = useState<ToolType>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [imageQuality, setImageQuality] = useState<ImageQualityMode>("hd");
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

  // Pengaturan Cover Otomatis per Board
  const [includeCoverPage, setIncludeCoverPage] = useState<boolean>(true);
  const [coverSubtitle, setCoverSubtitle] = useState<string>(
    getDefaultCoverSubtitle(schematicUnlocked ? "render_3d" : "moodboard")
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

  // Picker Simbol Gambar Kerja (Layout SKP Style)
  const [showSymbolModal, setShowSymbolModal] = useState<boolean>(false);
  const [symbolLabelInput, setSymbolLabelInput] = useState<string>("");
  const [symbolColorInput, setSymbolColorInput] = useState<string>("#171717");

  const [cropTargetItem, setCropTargetItem] = useState<BoardItem | null>(null);
  const [isDraggingExternal, setIsDraggingExternal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [penColor, setPenColor] = useState("#dc2626");
  const [penWidth, setPenWidth] = useState(3);
  const [activeStroke, setActiveStroke] = useState<Point[] | null>(null);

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
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    width: number;
    height: number;
  } | null>(null);

  const [resizeState, setResizeState] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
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
  });
  useEffect(() => {
    panZoomRef.current = {
      pan,
      zoom,
      snapToGrid,
      activeBoardId,
      imageQuality,
      smartAlignEnabled,
    };
  }, [pan, zoom, snapToGrid, activeBoardId, imageQuality, smartAlignEnabled]);

  useEffect(() => {
    if (!schematicUnlocked && activeBoardId !== "moodboard") {
      setActiveBoardId("moodboard");
    }
  }, [schematicUnlocked, activeBoardId]);

  const settingsDocId =
    activeBoardId === "render_3d" ? `${project.id}__render_3d` : project.id;

  const moodboardCount = allProjectItems.filter(
    (i) => !i.boardId || i.boardId === "moodboard"
  ).length;
  const render3dCount = allProjectItems.filter(
    (i) => i.boardId === "render_3d"
  ).length;

  const items = allProjectItems.filter((item) =>
    activeBoardId === "render_3d"
      ? item.boardId === "render_3d"
      : !item.boardId || item.boardId === "moodboard"
  );

  const spec = PAPER_SIZES[paperSize];
  const paperW = paperOrientation === "landscape" ? spec.longPx : spec.shortPx;
  const paperH = paperOrientation === "landscape" ? spec.shortPx : spec.longPx;
  const paperWMm = paperOrientation === "landscape" ? spec.longMm : spec.shortMm;
  const paperHMm = paperOrientation === "landscape" ? spec.shortMm : spec.longMm;
  const footerHeightPx = includeStudioFooter ? spec.footerPx : 0;
  const pageStride = Math.ceil((paperW + PAGE_GAP) / GRID_SIZE) * GRID_SIZE;
  const coverScale = Math.min(paperW, paperH) / 794;

  const displayCoverTitle = (
    coverTitle.trim() || String(project?.name || "NAMA PROYEK")
  ).toUpperCase();
  const displayCoverSubtitle = (
    coverSubtitle.trim() || getDefaultCoverSubtitle(activeBoardId)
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

  useEffect(() => {
    const unsub = onSnapshot(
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
        }
      },
      (err) => console.error("Gagal memuat default cover:", err)
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    setSelectedId(null);
    setActiveStroke(null);
    setActiveGuides([]);
    setLocalOverrides({});
    setPaperSize("a3");
    setPaperOrientation("landscape");
    setPageCount(1);
    setIncludeCoverPage(true);
    setCoverSubtitle(getDefaultCoverSubtitle(activeBoardId));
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
            setPageCount(Math.min(20, Math.max(1, data.pageCount)));
          }
          if (typeof data.includeCoverPage === "boolean") {
            setIncludeCoverPage(data.includeCoverPage);
          }
          if (
            typeof data.coverSubtitle === "string" &&
            data.coverSubtitle.trim()
          ) {
            setCoverSubtitle(data.coverSubtitle);
          } else {
            setCoverSubtitle(getDefaultCoverSubtitle(activeBoardId));
          }
          if (typeof data.coverTitle === "string" && data.coverTitle.trim()) {
            setCoverTitle(data.coverTitle);
          }
          if (typeof data.coverDate === "string" && data.coverDate.trim()) {
            setCoverDate(data.coverDate);
          }
          if (typeof data.coverBgColor === "string" && data.coverBgColor) {
            const norm = normalizeColorToHex(data.coverBgColor, DEFAULT_COVER_BG);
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
          setCoverSubtitle(getDefaultCoverSubtitle(activeBoardId));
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
    customPaperH = paperH,
    customStride = pageStride
  ) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const availW = Math.max(280, rect.width - 130);
    const availH = Math.max(220, rect.height - 135);
    const fitZoom = Math.min(
      1.1,
      Math.max(0.12, Math.min(availW / customPaperW, availH / customPaperH))
    );
    const roundedZoom = Number(fitZoom.toFixed(2));
    const pageLeft = pageIdx * customStride;
    setActivePageIndex(pageIdx);
    setZoom(roundedZoom);
    setPan({
      x: Math.round(
        (rect.width - customPaperW * roundedZoom) / 2 + 24 - pageLeft * roundedZoom
      ),
      y: Math.round((rect.height - customPaperH * roundedZoom) / 2),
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
    if (nextBoard === "render_3d" && !schematicUnlocked) {
      showToast(
        "Pindahkan proyek ke Fase 02 (Konsep / Schematic) untuk membuka papan 3D Image Concept."
      );
      return;
    }
    setActiveBoardId(nextBoard);
    const targetPage =
      nextBoard === "render_3d" && render3dCount === 0 ? -1 : 0;
    setActivePageIndex(targetPage);
    setTimeout(() => focusPage(targetPage), 120);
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
        coverSubtitle.trim() || getDefaultCoverSubtitle(activeBoardId),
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
        console.error("Gagal menyimpan warna default studio:", err);
      }
    }

    setIncludeCoverPage(true);
    setSaveAsStudioDefault(false);
    setShowCoverModal(false);
    setTimeout(() => focusPage(-1), 60);
    showToast(
      saveAsStudioDefault
        ? "Cover disimpan & dijadikan warna default otomatis semua proyek!"
        : "Tampilan & warna Cover berhasil diperbarui!"
    );
  };

  const handleAddPage = () => {
    if (pageCount >= 20)
      return showToast("Maksimal 20 lembar kerja dalam satu papan.");
    const nextCount = pageCount + 1;
    setPageCount(nextCount);
    void saveBoardSettings({ pageCount: nextCount });
    setTimeout(() => focusPage(nextCount - 1), 60);
    showToast(`Lembar kerja ${nextCount} ditambahkan!`);
  };

  const handleRemoveLastPage = () => {
    if (pageCount <= 1) return;
    if (
      !window.confirm(
        `Hapus Lembar Kerja ke-${pageCount} dari area cetak PDF? (Foto/catatan tidak terhapus)`
      )
    )
      return;
    const nextCount = pageCount - 1;
    setPageCount(nextCount);
    void saveBoardSettings({ pageCount: nextCount });
    if (activePageIndex >= nextCount)
      setTimeout(() => focusPage(nextCount - 1), 60);
    showToast(`Jumlah lembar kerja menjadi ${nextCount}.`);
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
      y: snapVal((rect.height / 2 - curPan.y) / curZoom - 110 + jitter, curSnap),
    };
  };

  const saveImageToBoard = async (
    srcUrl: string,
    title: string,
    pos: Point,
    width = 360,
    height = 240
  ) => {
    const { snapToGrid: curSnap, activeBoardId: curBoard } = panZoomRef.current;
    const docRef = await addDoc(collection(db, "project_whiteboards"), {
      projectId: project.id,
      boardId: curBoard,
      type: "image",
      x: snapVal(pos.x, curSnap),
      y: snapVal(pos.y, curSnap),
      width: snapVal(width, curSnap),
      height: snapVal(height, curSnap),
      content: srcUrl,
      title:
        title ||
        (curBoard === "render_3d" ? "3D Image Concept" : "Referensi"),
      crop: null,
      locked: false,
      authorName: senderName,
      authorEmail: (currentUser?.email || "").toLowerCase(),
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
    setTool("select");
    setSelectedId(docRef.id);
  };

  const handleImageFiles = async (files: File[], dropWorldPos?: Point) => {
    const imageFiles = files.filter(
      (f) => f.type && f.type.indexOf("image/") === 0
    );
    if (imageFiles.length === 0) return;

    const qMode = panZoomRef.current.imageQuality;
    const qLabel =
      qMode === "original" ? "Original HD" : qMode === "hd" ? "HD" : "Standar";
    showToast(`Memproses ${imageFiles.length} foto (${qLabel})...`);

    const basePos = dropWorldPos || getViewportCenterWorld();
    let successCount = 0;
    let anyAutoScaled = false;

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      try {
        const processed = await processImageWithQuality(file, qMode);
        if (processed.tooLarge) anyAutoScaled = true;
        const offsetX = (i % 3) * (processed.width + 24);
        const offsetY = Math.floor(i / 3) * (processed.height + 24);
        const cleanName = file.name
          ? file.name.replace(/\.[^/.]+$/, "")
          : "Foto Clipboard";
        await saveImageToBoard(
          processed.dataUrl,
          cleanName,
          { x: basePos.x + offsetX, y: basePos.y + offsetY },
          processed.width,
          processed.height
        );
        successCount++;
      } catch (err) {
        console.error("Gagal mengunggah foto:", err);
      }
    }

    if (successCount > 0) {
      showToast(
        anyAutoScaled
          ? `${successCount} foto ditempel dalam HD (file asli melebihi batas ukuran database)`
          : `${successCount} foto (${qLabel}) ditempel tanpa bingkai!`
      );
    } else {
      alert("Gagal memproses foto. Pastikan formatnya JPG, PNG, atau WEBP.");
    }
  };

  // Copy-Paste foto langsung (Ctrl+V)
  useEffect(() => {
    const handleGlobalPaste: EventListener = (event: Event) => {
      const e = event as ClipboardEvent;
      const activeEl = document.activeElement;
      const isTyping =
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement).isContentEditable);
      if (isTyping || cropTargetItem || showCoverModal || showSymbolModal)
        return;

      const clip = e.clipboardData;
      if (!clip) return;

      const pastedFiles: File[] = [];
      if (clip.items) {
        for (let i = 0; i < clip.items.length; i++) {
          const item = clip.items[i];
          if (item.type && item.type.indexOf("image/") === 0) {
            const f = item.getAsFile();
            if (f) pastedFiles.push(f);
          }
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        void handleImageFiles(pastedFiles);
        return;
      }

      const htmlData = clip.getData("text/html");
      if (htmlData) {
        const imgMatch = htmlData.match(/<img[^>]+src=["']([^"']+)["']/i);
        if (imgMatch && imgMatch[1]) {
          e.preventDefault();
          const url = convertDriveLink(imgMatch[1]);
          showToast("Menempel foto dari website...");
          void saveImageToBoard(url, "Referensi Web", getViewportCenterWorld())
            .then(() => showToast("Foto dari website berhasil ditempel!"))
            .catch((err) => console.error("Gagal menempel foto web:", err));
          return;
        }
      }

      const textData = (clip.getData("text/plain") || "").trim();
      if (
        textData &&
        /^https?:\/\//i.test(textData) &&
        (/\.(jpg|jpeg|png|webp|gif|bmp)(\?.*)?$/i.test(textData) ||
          textData.indexOf("drive.google.com") !== -1 ||
          textData.indexOf("lh3.googleusercontent.com") !== -1 ||
          textData.indexOf("pinimg.com") !== -1 ||
          textData.indexOf("unsplash.com") !== -1 ||
          textData.indexOf("archdaily") !== -1)
      ) {
        e.preventDefault();
        void saveImageToBoard(
          convertDriveLink(textData),
          "Referensi Web",
          getViewportCenterWorld()
        )
          .then(() => showToast("Link foto berhasil ditempel!"))
          .catch((err) => console.error("Gagal menempel link foto:", err));
      }
    };

    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, [
    project.id,
    senderName,
    currentUser,
    cropTargetItem,
    showCoverModal,
    showSymbolModal,
  ]);

  const handleExternalDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const types = Array.from(e.dataTransfer.types || []);
    if (
      types.indexOf("Files") !== -1 ||
      types.indexOf("text/uri-list") !== -1 ||
      types.indexOf("text/html") !== -1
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

    const droppedFiles = Array.from(e.dataTransfer.files || []).filter(
      (f) => f.type && f.type.indexOf("image/") === 0
    );
    if (droppedFiles.length > 0) {
      await handleImageFiles(droppedFiles, dropPos);
      return;
    }

    const htmlData = e.dataTransfer.getData("text/html");
    if (htmlData) {
      const imgMatch = htmlData.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (imgMatch && imgMatch[1]) {
        await saveImageToBoard(
          convertDriveLink(imgMatch[1]),
          "Referensi Web",
          dropPos
        );
        showToast("Foto dari website berhasil dipindahkan ke papan!");
        return;
      }
    }

    const uriData = (
      e.dataTransfer.getData("text/uri-list") ||
      e.dataTransfer.getData("text/plain") ||
      ""
    ).trim();
    if (uriData && /^https?:\/\//i.test(uriData)) {
      await saveImageToBoard(convertDriveLink(uriData), "Referensi Web", dropPos);
      showToast("Foto dari link web berhasil ditempel!");
    }
  };

  const handleAutoArrangePhotosGrid = async () => {
    const photos = items.filter((i) => {
      if (i.type !== "image" || i.locked) return false;
      const centerX = i.x + (i.width || 360) / 2;
      if (includeCoverPage && centerX < -PAGE_GAP / 2) return false;
      return true;
    });
    if (photos.length === 0)
      return showToast(
        "Belum ada foto tidak terkunci di lembar kerja untuk dirapikan."
      );

    const buckets: BoardItem[][] = [];
    for (let p = 0; p < pageCount; p++) buckets.push([]);

    photos.forEach((photo) => {
      const centerX = photo.x + (photo.width || 360) / 2;
      const idx = Math.max(
        0,
        Math.min(pageCount - 1, Math.floor((centerX + PAGE_GAP / 2) / pageStride))
      );
      buckets[idx].push(photo);
    });

    const padX = 24;
    const padY = 24;
    const gap = 24;
    const usableW = paperW - padX * 2;
    const usableH = paperH - footerHeightPx - padY * 2;
    const updates: Promise<void>[] = [];

    buckets.forEach((pagePhotos, pageIdx) => {
      if (pagePhotos.length === 0) return;
      let cols = 2;
      if (pagePhotos.length === 1) cols = 1;
      else if (paperOrientation === "landscape")
        cols = pagePhotos.length <= 2 ? 2 : pagePhotos.length <= 6 ? 3 : 4;
      else cols = pagePhotos.length <= 4 ? 2 : 3;

      const rows = Math.ceil(pagePhotos.length / cols);
      const cellW = Math.max(
        168,
        Math.floor((usableW - gap * (cols - 1)) / cols)
      );
      const maxCellH = Math.floor((usableH - gap * (rows - 1)) / rows);
      const cellH = Math.max(
        144,
        Math.min(Math.round(cellW * 0.78), maxCellH)
      );
      const pageOriginX = pageIdx * pageStride;

      pagePhotos.forEach((photo, idx) => {
        updates.push(
          updateDoc(doc(db, "project_whiteboards", photo.id), {
            x: snapVal(pageOriginX + padX + (idx % cols) * (cellW + gap)),
            y: snapVal(padY + Math.floor(idx / cols) * (cellH + gap)),
            width: snapVal(cellW),
            height: snapVal(cellH),
          })
        );
      });
    });

    showToast(`Merapikan ${photos.length} foto ke grid...`);
    try {
      await Promise.all(updates);
      showToast("Semua foto sudah rapi sejajar di masing-masing lembar PDF!");
    } catch (err) {
      console.error("Gagal merapikan grid foto:", err);
    }
  };

  // Export Cover + Multi-Lembar Kerja board aktif ke PDF
  const handleExportPDF = () => {
    const framesList = items.filter((i) => i.type === "frame");
    const cardsList = items.filter(
      (i) =>
        i.type === "sticky" ||
        i.type === "image" ||
        i.type === "text" ||
        i.type === "symbol"
    );
    const strokesList = items.filter((i) => i.type === "stroke");

    const pctX = (x: number) => ((x / paperW) * 100).toFixed(4) + "%";
    const pctY = (y: number) => ((y / paperH) * 100).toFixed(4) + "%";
    const pctW = (w: number) => ((w / paperW) * 100).toFixed(4) + "%";
    const pctH = (h: number) => ((h / paperH) * 100).toFixed(4) + "%";

    const todayIndo = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const boardLabelFooter =
      activeBoardId === "render_3d" ? "3D Image Concept" : "Mood Images";
    const pdfFilePrefix =
      activeBoardId === "render_3d" ? "3D_Image_Concept" : "Moodboard";

    const footerScale = spec.footerPx / 48;
    const strokesHtml = strokesList
      .map(
        (s) =>
          `<path d="${pointsToSvgPath(s.points || [])}" fill="none" stroke="${
            s.color || "#dc2626"
          }" stroke-width="${
            s.strokeWidth || 3
          }" stroke-linecap="round" stroke-linejoin="round" />`
      )
      .join("");

    const buildOverlaysForOrigin = (pageLeft: number) => {
      const pageRight = pageLeft + paperW;
      const pageFramesHtml = framesList
        .filter((f) => {
          const w = f.width || 504;
          const h = f.height || 360;
          return (
            f.x + w > pageLeft && f.x < pageRight && f.y + h > 0 && f.y < paperH
          );
        })
        .map((f) => {
          const w = f.width || 504;
          const h = f.height || 360;
          return `<div style="position:absolute;left:${pctX(
            f.x - pageLeft
          )};top:${pctY(f.y)};width:${pctW(w)};height:${pctH(
            h
          )};background:rgba(255,255,255,0.65);border:1px dashed #c4c4c4;box-sizing:border-box;overflow:hidden;z-index:10;"><div style="padding:4px 8px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#525252;">${escapeHtml(
            f.title || "Area Zona"
          )}</div></div>`;
        })
        .join("");

      const pageCardsHtml = cardsList
        .filter((c) => {
          const w = c.width || 360;
          const h = c.height || 240;
          return (
            c.x + w > pageLeft && c.x < pageRight && c.y + h > 0 && c.y < paperH
          );
        })
        .map((c) => {
          const relX = c.x - pageLeft;

          if (c.type === "symbol") {
            const def = getSymbolDef(c.symbolId);
            const w = c.width || def.defaultW;
            const h = c.height || def.defaultH;
            const rot = c.rotation || 0;
            const sx = c.flipX ? -1 : 1;
            const svgStr = renderSymbolSvgString(
              def.id,
              c.content || def.defaultText,
              c.color || "#171717"
            );
            return `<div style="position:absolute;left:${pctX(relX)};top:${pctY(
              c.y
            )};width:${pctW(w)};height:${pctH(
              h
            )};display:flex;align-items:center;justify-content:center;transform:rotate(${rot}deg) scaleX(${sx});z-index:25;">${svgStr}</div>`;
          }

          if (c.type === "image") {
            const w = c.width || 360;
            const h = c.height || 240;
            const crop = c.crop;
            let imgInnerHtml = `<img src="${escapeHtml(
              c.content || ""
            )}" style="width:100%;height:100%;object-fit:contain;display:block;background:transparent;" />`;
            if (crop && crop.w > 0 && crop.h > 0) {
              const { fitW, fitH } = computeFittedCropBox(
                w,
                h,
                crop.aspect || 1
              );
              imgInnerHtml = `<div style="position:relative;width:${(
                (fitW / w) *
                100
              ).toFixed(3)}%;height:${((fitH / h) * 100).toFixed(
                3
              )}%;overflow:hidden;"><img src="${escapeHtml(
                c.content || ""
              )}" style="position:absolute;width:${((100 / crop.w) * 100).toFixed(
                3
              )}%;height:${((100 / crop.h) * 100).toFixed(3)}%;left:${(
                (-crop.x / crop.w) *
                100
              ).toFixed(3)}%;top:${((-crop.y / crop.h) * 100).toFixed(
                3
              )}%;max-width:none;max-height:none;display:block;" /></div>`;
            }
            return `<div style="position:absolute;left:${pctX(relX)};top:${pctY(
              c.y
            )};width:${pctW(w)};height:${pctH(
              h
            )};background:transparent;border:none;box-sizing:border-box;display:flex;align-items:center;justify-content:center;overflow:hidden;z-index:20;">${imgInnerHtml}</div>`;
          }
          if (c.type === "sticky") {
            const w = c.width || 216;
            const h = c.height || 168;
            const pal =
              STICKY_COLORS.find((p) => p.id === c.color) || STICKY_COLORS[0];
            return `<div style="position:absolute;left:${pctX(relX)};top:${pctY(
              c.y
            )};width:${pctW(w)};height:${pctH(h)};background:${
              pal.bg
            };border:1.5px solid ${
              pal.border
            };box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;z-index:20;"><div style="padding:4px 8px;border-bottom:1px solid rgba(0,0,0,0.1);font-size:9px;font-weight:600;color:#404040;">${escapeHtml(
              c.authorName || "Tim"
            )}</div><div style="padding:7px 9px;font-size:11px;line-height:1.45;color:#171717;white-space:pre-wrap;word-break:break-word;">${escapeHtml(
              c.content || ""
            )}</div></div>`;
          }
          return `<div style="position:absolute;left:${pctX(relX)};top:${pctY(
            c.y
          )};padding:2px 6px;font-size:17px;font-weight:700;color:#171717;white-space:nowrap;z-index:20;">${escapeHtml(
            c.content || ""
          )}</div>`;
        })
        .join("");

      return `${pageFramesHtml}${pageCardsHtml}<svg viewBox="${pageLeft} 0 ${paperW} ${paperH}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:30;">${strokesHtml}</svg>`;
    };

    const sheetsHtml: string[] = [];

    if (includeCoverPage) {
      const padMm = Math.round(Math.min(paperWMm, paperHMm) * 0.11);
      const subPt = Math.max(10, Math.round(11 * coverScale));
      const titlePt = Math.max(28, Math.round(38 * coverScale));
      const datePt = Math.max(11, Math.round(12 * coverScale));
      const logoMm = Math.max(12, Math.round(14 * coverScale));

      sheetsHtml.push(`
        <div class="sheet" style="background:${safeCoverBg};color:${coverTextMain};page-break-after:always;break-after:page;">
          <div style="position:absolute;inset:0;padding:${padMm}mm;display:flex;flex-direction:column;justify-content:space-between;z-index:2;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div style="font-size:${Math.max(
                8,
                Math.round(8.5 * coverScale)
              )}pt;letter-spacing:3px;text-transform:uppercase;color:${coverTextMuted};">ATELIER DUASISI — ARCHITECTURE &amp; INTERIOR</div>
              <div style="font-size:${Math.max(
                8,
                Math.round(8.5 * coverScale)
              )}pt;letter-spacing:2px;text-transform:uppercase;color:${coverTextMuted};">${escapeHtml(
        project.category || ""
      )}</div>
            </div>
            <div style="margin:auto 0;max-width:85%;">
              <div style="font-size:${subPt}pt;letter-spacing:0.28em;text-transform:uppercase;color:${coverTextMuted};font-weight:500;margin-bottom:${Math.round(
        5 * coverScale
      )}mm;">${escapeHtml(displayCoverSubtitle)}</div>
              <div style="font-size:${titlePt}pt;line-height:1.08;letter-spacing:0.06em;text-transform:uppercase;font-weight:700;color:${coverTextMain};word-break:break-word;">${escapeHtml(
        displayCoverTitle
      )}</div>
              <div style="width:${Math.round(
                28 * coverScale
              )}mm;height:1.5px;background:${coverTextMain};margin:${Math.round(
        8 * coverScale
      )}mm 0 ${Math.round(5 * coverScale)}mm 0;"></div>
              <div style="font-size:${datePt}pt;letter-spacing:0.24em;color:${coverTextMuted};font-weight:500;">${escapeHtml(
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
              <img src="${STUDIO_LOGO_URL}" style="height:${logoMm}mm;width:auto;max-width:${Math.round(
        logoMm * 2.5
      )}mm;object-fit:contain;background:transparent;border:none;display:block;" />
            </div>
          </div>
          ${buildOverlaysForOrigin(-pageStride)}
        </div>
      `);
    }

    for (let p = 0; p < pageCount; p++) {
      const pageLeft = p * pageStride;
      const footerHtml = includeStudioFooter
        ? `<div style="position:absolute;left:0;right:0;bottom:0;height:${pctH(
            footerHeightPx
          )};background:#ffffff;border-top:1.5px solid #171717;padding:0 ${Math.round(
            18 * footerScale
          )}px;display:flex;align-items:center;justify-content:space-between;box-sizing:border-box;z-index:40;"><div style="display:flex;align-items:center;gap:${Math.round(
            10 * footerScale
          )}px;"><img src="${STUDIO_LOGO_URL}" style="height:${Math.round(
            26 * footerScale
          )}px;width:auto;object-fit:contain;background:transparent;border:none;" /><div><div style="font-size:${Math.round(
            10 * footerScale
          )}px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#171717;">ATELIER DUASISI</div><div style="font-size:${Math.round(
            8 * footerScale
          )}px;letter-spacing:1.2px;text-transform:uppercase;color:#737373;">Architecture &amp; Interior Design Studio</div></div></div><div style="text-align:center;"><div style="font-size:${Math.round(
            12 * footerScale
          )}px;font-weight:700;color:#171717;">${escapeHtml(
            project.name
          )} — ${boardLabelFooter}</div><div style="font-size:${Math.round(
            9 * footerScale
          )}px;color:#525252;">${escapeHtml(
            project.category || ""
          )} • Tahap: ${escapeHtml(project.status || "-")} (${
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
          pageLeft
        )}${footerHtml}</div>`
      );
    }

    const totalPdfPages = pageCount + (includeCoverPage ? 1 : 0);
    const labelSheetInfo = includeCoverPage
      ? `Cover + ${pageCount} Lembar (${totalPdfPages} Hal)`
      : `${pageCount} Lembar`;

    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8" /><title>${pdfFilePrefix}_${escapeHtml(
      project.name
    )}_${spec.label}</title><style>@page{size:${paperWMm}mm ${paperHMm}mm;margin:0;}*{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;box-sizing:border-box;}body{margin:0;padding:0;background:#e5e5e5;font-family:Arial,Helvetica,sans-serif;display:flex;flex-direction:column;align-items:center;}.toolbar-no-print{width:100%;background:#171717;color:#fff;padding:10px 20px;display:flex;justify-content:space-between;align-items:center;font-size:12px;gap:12px;position:sticky;top:0;z-index:100;}.toolbar-no-print button{background:#fff;color:#171717;border:none;padding:7px 14px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;cursor:pointer;}.sheet{position:relative;width:${paperWMm}mm;height:${paperHMm}mm;background:#fff;overflow:hidden;margin:16px auto;box-shadow:0 8px 30px rgba(0,0,0,0.2);}@media print{body{background:#fff;}.toolbar-no-print{display:none!important;}.sheet{margin:0;box-shadow:none;}}</style></head><body><div class="toolbar-no-print"><div><strong>Pratinjau PDF (${boardLabelFooter}) — ${labelSheetInfo} (${
      spec.label
    } ${paperOrientation.toUpperCase()} — ${paperWMm} × ${paperHMm} mm)</strong> — Aktifkan <em>Background graphics</em> saat Simpan PDF.</div><button onclick="window.print()">Cetak / Simpan PDF</button></div>${sheetsHtml.join(
      ""
    )}<script>window.addEventListener('load',function(){setTimeout(function(){window.print();},600);});</script></body></html>`;

    const win = window.open("", "_blank");
    if (!win)
      return alert("Izinkan pop-up browser agar pratinjau Export PDF bisa terbuka.");
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleAddSticky = async (colorId = "yellow") => {
    const pos = getViewportCenterWorld();
    try {
      const docRef = await addDoc(collection(db, "project_whiteboards"), {
        projectId: project.id,
        boardId: activeBoardId,
        type: "sticky",
        x: snapVal(pos.x),
        y: snapVal(pos.y),
        width: 216,
        height: 168,
        color: colorId,
        content: "",
        locked: false,
        authorName: senderName,
        authorEmail: (currentUser?.email || "").toLowerCase(),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setTool("select");
      setSelectedId(docRef.id);
    } catch (err) {
      console.error("Gagal menambah sticky note:", err);
    }
  };

  const handleAddText = async () => {
    const pos = getViewportCenterWorld();
    try {
      const docRef = await addDoc(collection(db, "project_whiteboards"), {
        projectId: project.id,
        boardId: activeBoardId,
        type: "text",
        x: snapVal(pos.x),
        y: snapVal(pos.y),
        width: 264,
        height: 48,
        content: "Judul / Catatan",
        locked: false,
        authorName: senderName,
        authorEmail: (currentUser?.email || "").toLowerCase(),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setTool("select");
      setSelectedId(docRef.id);
    } catch (err) {
      console.error("Gagal menambah teks:", err);
    }
  };

  const handleAddFrame = async () => {
    const pos = getViewportCenterWorld();
    try {
      const docRef = await addDoc(collection(db, "project_whiteboards"), {
        projectId: project.id,
        boardId: activeBoardId,
        type: "frame",
        x: snapVal(pos.x - 96),
        y: snapVal(pos.y - 72),
        width: 504,
        height: 360,
        title:
          activeBoardId === "render_3d"
            ? "Area 3D Image / Render"
            : "Area Konsep / Moodboard",
        locked: false,
        authorName: senderName,
        authorEmail: (currentUser?.email || "").toLowerCase(),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setTool("select");
      setSelectedId(docRef.id);
    } catch (err) {
      console.error("Gagal menambah frame:", err);
    }
  };

  const handleInsertArchSymbol = async (symId: ArchSymbolId) => {
    const def = getSymbolDef(symId);
    const pos = getViewportCenterWorld();
    const labelToSave = (symbolLabelInput.trim() || def.defaultText).slice(
      0,
      16
    );
    try {
      const docRef = await addDoc(collection(db, "project_whiteboards"), {
        projectId: project.id,
        boardId: activeBoardId,
        type: "symbol",
        symbolId: symId,
        x: snapVal(pos.x),
        y: snapVal(pos.y),
        width: def.defaultW,
        height: def.defaultH,
        rotation: 0,
        flipX: false,
        content: labelToSave,
        color: symbolColorInput || "#171717",
        locked: false,
        authorName: senderName,
        authorEmail: (currentUser?.email || "").toLowerCase(),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setShowSymbolModal(false);
      setSymbolLabelInput("");
      setTool("select");
      setSelectedId(docRef.id);
      showToast(`Simbol "${def.label}" ditambahkan!`);
    } catch (err) {
      console.error("Gagal menambahkan simbol gambar kerja:", err);
    }
  };

  const handleAddImageByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrlInput.trim()) return;
    try {
      await saveImageToBoard(
        convertDriveLink(imageUrlInput),
        imageCaptionInput.trim() ||
          (activeBoardId === "render_3d" ? "3D Image Render" : "Referensi"),
        getViewportCenterWorld()
      );
      setImageUrlInput("");
      setImageCaptionInput("");
      setShowImageModal(false);
      showToast("Foto berhasil ditambahkan!");
    } catch (err) {
      console.error("Gagal menambah gambar:", err);
    }
  };

  const handleUpdateItemField = async (id: string, patch: Partial<BoardItem>) => {
    setAllProjectItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
    );
    try {
      await updateDoc(doc(db, "project_whiteboards", id), patch as any);
    } catch (err) {
      console.error("Gagal memperbarui item whiteboard:", err);
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, "project_whiteboards", id));
      if (selectedId === id) setSelectedId(null);
    } catch (err) {
      console.error("Gagal menghapus item whiteboard:", err);
    }
  };

  const handleClearAllStrokes = async () => {
    const strokes = items.filter((i) => i.type === "stroke");
    if (strokes.length === 0) return;
    if (
      !window.confirm(
        `Hapus semua ${strokes.length} coretan pena di papan ini?`
      )
    )
      return;
    try {
      await Promise.all(
        strokes.map((s) => deleteDoc(doc(db, "project_whiteboards", s.id)))
      );
    } catch (err) {
      console.error("Gagal membersihkan coretan:", err);
    }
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
    showToast(crop ? "Foto berhasil di-crop!" : "Crop foto dikembalikan penuh.");
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === "pan" || e.button === 1) {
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
    if (isPanning && panStartRef.current) {
      setPan({
        x: panStartRef.current.origX + (e.clientX - panStartRef.current.clientX),
        y: panStartRef.current.origY + (e.clientY - panStartRef.current.clientY),
      });
      return;
    }
    if (tool === "pen" && activeStroke) {
      const pt = screenToWorld(e.clientX, e.clientY);
      const last = activeStroke[activeStroke.length - 1];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      if (Math.sqrt(dx * dx + dy * dy) > 2.5) {
        setActiveStroke([...activeStroke, pt]);
      }
      return;
    }
    if (dragState) {
      const dx = (e.clientX - dragState.startClientX) / zoom;
      const dy = (e.clientY - dragState.startClientY) / zoom;
      const baseX = snapVal(dragState.origX + dx);
      const baseY = snapVal(dragState.origY + dy);

      if (panZoomRef.current.smartAlignEnabled) {
        const aligned = computeSmartAlignment(
          dragState.id,
          baseX,
          baseY,
          dragState.width,
          dragState.height,
          items
        );
        setActiveGuides(aligned.guides);
        setLocalOverrides((prev) => ({
          ...prev,
          [dragState.id]: {
            ...prev[dragState.id],
            x: aligned.x,
            y: aligned.y,
          },
        }));
      } else {
        setActiveGuides([]);
        setLocalOverrides((prev) => ({
          ...prev,
          [dragState.id]: {
            ...prev[dragState.id],
            x: baseX,
            y: baseY,
          },
        }));
      }
      return;
    }
    if (resizeState) {
      const dx = (e.clientX - resizeState.startClientX) / zoom;
      const dy = (e.clientY - resizeState.startClientY) / zoom;
      setLocalOverrides((prev) => ({
        ...prev,
        [resizeState.id]: {
          ...prev[resizeState.id],
          width: Math.max(48, snapVal(resizeState.origW + dx)),
          height: Math.max(48, snapVal(resizeState.origH + dy)),
        },
      }));
    }
  };

  const handleCanvasPointerUp = async () => {
    setActiveGuides([]);
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
    }
    if (tool === "pen" && activeStroke) {
      const strokeToSave = activeStroke;
      setActiveStroke(null);
      if (strokeToSave.length > 1) {
        try {
          await addDoc(collection(db, "project_whiteboards"), {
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
          });
        } catch (err) {
          console.error("Gagal menyimpan coretan:", err);
        }
      }
    }
    if (dragState) {
      const id = dragState.id;
      const ov = localOverrides[id];
      setDragState(null);
      if (ov && typeof ov.x === "number" && typeof ov.y === "number") {
        await handleUpdateItemField(id, { x: ov.x, y: ov.y });
      }
      setLocalOverrides((prev) => {
        const next = { ...prev };
        delete next[id];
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

  const frames = items.filter((i) => i.type === "frame");
  const cards = items.filter(
    (i) =>
      i.type === "sticky" ||
      i.type === "image" ||
      i.type === "text" ||
      i.type === "symbol"
  );
  const strokes = items.filter((i) => i.type === "stroke");
  const getMergedItem = (item: BoardItem): BoardItem =>
    localOverrides[item.id] ? { ...item, ...localOverrides[item.id] } : item;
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

      {/* HEADER ATAS */}
      <div className="bg-white border-b border-neutral-200 px-3 md:px-5 py-2.5 flex flex-wrap justify-between items-center gap-2 z-30 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                Whiteboard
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
          <select
            value={imageQuality}
            onChange={(e) =>
              setImageQuality(e.target.value as ImageQualityMode)
            }
            title="Pilih kualitas / resolusi foto yang di-upload atau di-paste"
            className="px-2 py-1.5 text-[11px] border border-neutral-300 bg-neutral-50 text-neutral-800 font-medium cursor-pointer"
          >
            <option value="hd">Foto: HD</option>
            <option value="original">Foto: Original</option>
            <option value="standard">Foto: Standar</option>
          </select>

          <button
            type="button"
            onClick={() => setSmartAlignEnabled(!smartAlignEnabled)}
            title="Garis panduan otomatis rata tengah & rata samping saat menggeser item"
            className={`px-2.5 py-1.5 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer ${
              smartAlignEnabled
                ? "bg-sky-700 text-white border-sky-700 font-semibold"
                : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
            }`}
          >
            Rata Otomatis
          </button>

          {/* Toggle Cover + Edit Cover & Warna */}
          <div className="flex items-center border border-neutral-300 bg-white">
            <button
              type="button"
              onClick={handleToggleCover}
              title="Aktifkan / Nonaktifkan lembar Cover otomatis"
              className={`px-2.5 py-1.5 text-[10px] uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer ${
                includeCoverPage
                  ? "bg-neutral-900 text-white font-semibold"
                  : "bg-white text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              <FileText size={13} /> Cover
            </button>
            <button
              type="button"
              onClick={() => setShowCoverModal(true)}
              title="Edit teks, tanggal & warna background Cover"
              className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-neutral-700 hover:bg-neutral-100 border-l border-neutral-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span
                style={{ backgroundColor: safeCoverBg }}
                className="w-3 h-3 rounded-full border border-neutral-400 shrink-0"
              />
              <Edit2 size={11} /> Edit
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSnapToGrid(!snapToGrid)}
            className={`px-2.5 py-1.5 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer ${
              snapToGrid
                ? "bg-neutral-900 text-white border-neutral-900"
                : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
            }`}
          >
            <Grid size={13} /> Snap
          </button>

          <button
            type="button"
            onClick={handleAutoArrangePhotosGrid}
            className="px-2.5 py-1.5 text-[10px] uppercase tracking-wider border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <LayoutGrid size={13} /> Rapikan Grid
          </button>

          <div className="h-5 w-px bg-neutral-200 mx-0.5 hidden sm:block" />

          <select
            value={paperSize}
            onChange={(e) => handleChangePaperSize(e.target.value as PaperSizeId)}
            className="px-2 py-1.5 text-[11px] border border-neutral-300 bg-neutral-50 text-neutral-800 cursor-pointer"
          >
            <option value="a4">Kertas: A4</option>
            <option value="a3">Kertas: A3</option>
            <option value="a2">Kertas: A2</option>
            <option value="a1">Kertas: A1</option>
            <option value="f4">Kertas: F4</option>
            <option value="slide">16:9 Slide</option>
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
              <Minus size={13} />
            </button>
            <span className="px-2 text-[11px] font-semibold text-neutral-800 whitespace-nowrap">
              {pageCount} Lbr
            </span>
            <button
              type="button"
              onClick={handleAddPage}
              className="px-1.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white cursor-pointer"
            >
              <Plus size={13} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPrintArea(!showPrintArea)}
            className={`px-2 py-1.5 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer ${
              showPrintArea
                ? "bg-rose-50 text-rose-700 border-rose-300"
                : "bg-white text-neutral-500 border-neutral-300"
            }`}
          >
            {showPrintArea ? <Eye size={13} /> : <EyeOff size={13} />} Garis
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="px-3 py-1.5 text-[10px] uppercase tracking-wider bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer size={13} /> Export PDF ({totalPdfSheets})
          </button>

          <div className="flex items-center border border-neutral-200 bg-neutral-50 ml-0.5">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.1, Number((z - 0.1).toFixed(2))))
              }
              className="p-1.5 hover:bg-neutral-200 text-neutral-700 cursor-pointer"
            >
              <ZoomOut size={14} />
            </button>
            <span className="px-1.5 text-[11px] font-mono text-neutral-700 min-w-[40px] text-center">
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
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold inline-flex items-center gap-1">
            <Layers size={12} /> Papan Proyek:
          </span>

          <button
            type="button"
            onClick={() => handleSwitchBoard("moodboard")}
            className={`px-3 py-1.5 text-[11px] uppercase tracking-wider border cursor-pointer transition-all inline-flex items-center gap-1.5 ${
              activeBoardId === "moodboard"
                ? "bg-neutral-900 text-white border-neutral-900 font-semibold"
                : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
            }`}
          >
            <span>01. Mood Images</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-sm ${
                activeBoardId === "moodboard"
                  ? "bg-white/20 text-white"
                  : "bg-neutral-100 text-neutral-600"
              }`}
            >
              {moodboardCount}
            </span>
          </button>

          {schematicUnlocked ? (
            <button
              type="button"
              onClick={() => handleSwitchBoard("render_3d")}
              className={`px-3 py-1.5 text-[11px] uppercase tracking-wider border cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                activeBoardId === "render_3d"
                  ? "bg-blue-700 text-white border-blue-700 font-semibold"
                  : "bg-blue-50 text-blue-900 border-blue-200 hover:bg-blue-100"
              }`}
            >
              <span>02. 3D Image Concept / Render</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-sm ${
                  activeBoardId === "render_3d"
                    ? "bg-white/20 text-white"
                    : "bg-white text-blue-800"
                }`}
              >
                {render3dCount === 0 ? "Baru" : render3dCount}
              </span>
            </button>
          ) : (
            <span
              title="Pindahkan proyek ke Fase 02: Konsep Desain (Schematic) di Papan Kanban agar papan 3D Image Concept otomatis terbuka"
              className="px-3 py-1.5 text-[10px] uppercase tracking-wider border border-dashed border-neutral-300 bg-neutral-100 text-neutral-400 inline-flex items-center gap-1.5"
            >
              <Lock size={11} /> 02. 3D Image Concept (Aktif di Fase Schematic)
            </span>
          )}
        </div>

        <span className="text-[11px] text-neutral-500 hidden md:inline">
          Garis biru/magenta muncul otomatis saat rata tengah atau rata tepi •
          Gunakan ikon gembok untuk mengunci posisi foto
        </span>
      </div>

      {/* AREA KANVAS UTAMA */}
      <div className="relative flex-1 overflow-hidden">
        {isDraggingExternal && (
          <div className="absolute inset-0 z-40 bg-neutral-900/40 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
            <div className="bg-white border-2 border-dashed border-neutral-900 px-10 py-8 text-center shadow-2xl">
              <Upload size={32} className="mx-auto text-neutral-900 mb-3" />
              <p className="text-sm font-semibold text-neutral-900 uppercase tracking-wider">
                Lepaskan Foto di Sini
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                Foto akan ditempel polos tanpa bingkai ke{" "}
                {activeBoardId === "render_3d"
                  ? "Papan 3D Image Concept"
                  : "Papan Mood Images"}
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
        <div className="absolute left-3 md:left-4 top-4 z-30 bg-white border border-neutral-200 shadow-lg p-1.5 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setTool("select")}
            title="Pilih & Geser Item"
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
            title="Geser Kanvas (Hand / Pan)"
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
            onClick={() => fileInputRef.current?.click()}
            title="Upload Foto dari PC"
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
          <button
            type="button"
            onClick={() => handleAddSticky("yellow")}
            title="Tambah Sticky Note"
            className="p-2.5 text-neutral-700 hover:bg-amber-100 cursor-pointer flex items-center justify-center"
          >
            <StickyNote size={17} />
          </button>
          <button
            type="button"
            onClick={handleAddText}
            title="Tambah Teks Judul"
            className="p-2.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer flex items-center justify-center"
          >
            <Type size={17} />
          </button>
          <button
            type="button"
            onClick={() => setShowSymbolModal(true)}
            title="Insert Symbol Gambar Kerja (Arah, Elevasi, Potongan, Detail)"
            className="p-2.5 text-neutral-700 hover:bg-blue-100 cursor-pointer flex items-center justify-center"
          >
            <Compass size={17} />
          </button>
          <button
            type="button"
            onClick={handleAddFrame}
            title="Tambah Frame / Zona"
            className="p-2.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer flex items-center justify-center"
          >
            <Square size={17} />
          </button>
          <div className="h-px bg-neutral-200 my-1" />
          <button
            type="button"
            onClick={() => setTool("pen")}
            title="Pena Redline"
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
                <span className="text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
                  Warna:
                </span>
                <div className="flex items-center gap-1.5">
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setPenColor(c.hex)}
                      title={c.label}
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
              </>
            ) : (
              <div className="flex items-center gap-3">
                <span className="text-xs text-neutral-600">
                  Klik langsung garis coretan untuk menghapus
                </span>
                {isPrincipal && strokes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllStrokes}
                    className="text-[10px] uppercase tracking-wider px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                  >
                    Hapus Semua ({strokes.length})
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* BAR BAWAH: NAVIGATOR COVER + LEMBAR KERJA */}
        <div className="absolute bottom-3 left-3 md:left-4 right-3 z-30 flex flex-wrap justify-between items-center gap-2 pointer-events-none">
          <div className="bg-white/95 backdrop-blur border border-neutral-200 px-3 py-1.5 text-[11px] text-neutral-600 pointer-events-auto shadow-sm hidden lg:block">
            {tool === "pen"
              ? "Mode Redline: Coret langsung di atas gambar"
              : tool === "eraser"
              ? "Mode Hapus: Klik coretan pena untuk menghapus"
              : "Ikon kompas = Insert Symbol • Klik item untuk Lock/Crop/Putar/Hapus"}
          </div>

          <div className="bg-white/95 backdrop-blur border border-neutral-200 px-2 py-1 flex items-center gap-1 pointer-events-auto shadow-sm overflow-x-auto max-w-full">
            <span className="text-[10px] uppercase tracking-wider text-neutral-400 px-1.5">
              Halaman:
            </span>
            {includeCoverPage && (
              <button
                type="button"
                onClick={() => focusPage(-1)}
                className={`px-2.5 py-1 text-[10px] uppercase tracking-wider cursor-pointer inline-flex items-center gap-1 ${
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
                onClick={() => focusPage(idx)}
                className={`px-2.5 py-1 text-[10px] uppercase tracking-wider cursor-pointer ${
                  activePageIndex === idx
                    ? "bg-neutral-900 text-white font-semibold"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                Hal {idx + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={handleAddPage}
              className="px-2 py-1 text-[10px] uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer inline-flex items-center gap-0.5 ml-0.5"
            >
              <Plus size={11} /> Tambah
            </button>
          </div>

          {showPrintArea && (
            <label className="bg-white/95 backdrop-blur border border-neutral-200 px-3 py-1.5 text-[11px] text-neutral-700 flex items-center gap-2 cursor-pointer pointer-events-auto shadow-sm">
              <input
                type="checkbox"
                checked={includeStudioFooter}
                onChange={(e) => setIncludeStudioFooter(e.target.checked)}
                className="accent-neutral-900 cursor-pointer"
              />
              Kop Studio di PDF
            </label>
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
          onPointerLeave={handleCanvasPointerUp}
          onWheel={handleWheel}
          className={`w-full h-full touch-none relative overflow-hidden ${
            tool === "pen"
              ? "cursor-crosshair"
              : tool === "pan" || isPanning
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
            {/* LEMBAR COVER OTOMATIS (x = -pageStride, Logo PNG Transparan) */}
            {showPrintArea && includeCoverPage && (
              <div
                style={{
                  left: -pageStride,
                  top: 0,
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
                    top: -Math.round(28 * Math.min(1.6, spec.footerPx / 48)),
                  }}
                  className="absolute left-0 flex items-center gap-2 whitespace-nowrap"
                >
                  <span
                    style={{
                      fontSize: `${Math.round(
                        10 * Math.min(1.6, spec.footerPx / 48)
                      )}px`,
                    }}
                    className={`text-white font-semibold uppercase tracking-[0.16em] px-2.5 py-1 ${
                      activeBoardId === "render_3d"
                        ? "bg-blue-700"
                        : "bg-neutral-900"
                    }`}
                  >
                    COVER{" "}
                    {activeBoardId === "render_3d" ? "3D CONCEPT" : "MOODBOARD"}{" "}
                    — {spec.label} {paperOrientation.toUpperCase()} ({paperWMm}{" "}
                    × {paperHMm} mm)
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
                      ATELIER DUASISI — ARCHITECTURE &amp; INTERIOR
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
                      alt="Atelier Duasisi Logo"
                      style={{
                        height: `${Math.max(44, Math.round(54 * coverScale))}px`,
                        width: "auto",
                        maxWidth: `${Math.max(
                          110,
                          Math.round(140 * coverScale)
                        )}px`,
                      }}
                      className="object-contain bg-transparent"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* LEMBAR KERJA 1..N */}
            {showPrintArea &&
              pageIndices.map((pIdx) => {
                const pageLeft = pIdx * pageStride;
                const footerScale = spec.footerPx / 48;
                return (
                  <div
                    key={pIdx}
                    style={{
                      left: pageLeft,
                      top: 0,
                      width: paperW,
                      height: paperH,
                      pointerEvents: "none",
                    }}
                    className="absolute bg-white/85 border-2 border-dashed border-rose-500 shadow-sm z-0"
                  >
                    <div
                      style={{
                        top: -Math.round(28 * Math.min(1.6, footerScale)),
                      }}
                      className="absolute left-0 flex items-center gap-2 whitespace-nowrap"
                    >
                      <span
                        style={{
                          fontSize: `${Math.round(
                            10 * Math.min(1.6, footerScale)
                          )}px`,
                        }}
                        className="bg-rose-600 text-white font-semibold uppercase tracking-[0.16em] px-2.5 py-1"
                      >
                        Lembar {pIdx + 1} / {pageCount} — {spec.label}{" "}
                        {paperOrientation.toUpperCase()} ({paperWMm} ×{" "}
                        {paperHMm} mm)
                      </span>
                    </div>

                    {includeStudioFooter && (
                      <div
                        style={{
                          height: footerHeightPx,
                          paddingLeft: Math.round(18 * footerScale),
                          paddingRight: Math.round(18 * footerScale),
                        }}
                        className="absolute left-0 right-0 bottom-0 bg-white border-t border-neutral-900 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={STUDIO_LOGO_URL}
                            alt="Logo"
                            style={{
                              height: Math.round(26 * footerScale),
                              width: "auto",
                            }}
                            className="object-contain bg-transparent"
                          />
                          <div>
                            <p
                              style={{
                                fontSize: `${Math.round(10 * footerScale)}px`,
                              }}
                              className="font-bold tracking-[0.2em] uppercase text-neutral-900"
                            >
                              ATELIER DUASISI
                            </p>
                            <p
                              style={{
                                fontSize: `${Math.round(8 * footerScale)}px`,
                              }}
                              className="uppercase tracking-[0.15em] text-neutral-400"
                            >
                              Architecture &amp; Interior Design Studio
                            </p>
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
                            {activeBoardId === "render_3d"
                              ? "3D Image Concept"
                              : "Mood Images"}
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
                          className="text-right text-neutral-500"
                        >
                          <p className="font-semibold text-neutral-800">
                            {spec.label} ({paperOrientation.toUpperCase()}) •
                            Hal. {pIdx + 1}/{pageCount}
                          </p>
                          <p>
                            {new Date().toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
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
              const isSelected = selectedId === item.id;
              const isLocked = !!item.locked;
              const w = item.width || 504;
              const h = item.height || 360;

              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => {
                    if (isDrawingOrPanningMode) return;
                    e.stopPropagation();
                    setSelectedId(item.id);
                    if (isLocked) return;
                    setDragState({
                      id: item.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: item.x,
                      origY: item.y,
                      width: w,
                      height: h,
                    });
                  }}
                  style={{
                    left: item.x,
                    top: item.y,
                    width: w,
                    height: h,
                    pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                  }}
                  className={`absolute bg-white/60 border-2 z-[5] ${
                    isSelected
                      ? "border-neutral-900"
                      : "border-dashed border-neutral-300"
                  }`}
                >
                  <div
                    className={`flex justify-between items-center px-3 py-1 border-b border-neutral-200/80 bg-neutral-50/70 ${
                      isLocked ? "cursor-default" : "cursor-move"
                    }`}
                  >
                    <input
                      type="text"
                      defaultValue={item.title || "Area Zona"}
                      onPointerDown={(e) => e.stopPropagation()}
                      onBlur={(e) =>
                        handleUpdateItemField(item.id, { title: e.target.value })
                      }
                      className="text-xs font-semibold uppercase tracking-wider text-neutral-700 bg-transparent focus:outline-none w-full"
                    />
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title={isLocked ? "Buka Kunci Posisi" : "Kunci Posisi"}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() =>
                          void handleUpdateItemField(item.id, {
                            locked: !isLocked,
                          })
                        }
                        className={`p-1 cursor-pointer ${
                          isLocked
                            ? "text-amber-700 bg-amber-100"
                            : "text-neutral-400 hover:text-neutral-900"
                        }`}
                      >
                        {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
                      </button>
                      {isSelected && !isLocked && (
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => handleDeleteItem(item.id)}
                          className="text-neutral-400 hover:text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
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

            {/* LAYER 2: STICKY, GAMBAR POLOS, SIMBOL & TEKS */}
            {cards.map((raw) => {
              const item = getMergedItem(raw);
              const isSelected = selectedId === item.id;
              const isLocked = !!item.locked;

              // SIMBOL GAMBAR KERJA (LAYOUT SKP STYLE)
              if (item.type === "symbol") {
                const def = getSymbolDef(item.symbolId);
                const symW = item.width || def.defaultW;
                const symH = item.height || def.defaultH;
                const rot = item.rotation || 0;
                const flip = !!item.flipX;

                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => {
                      if (isDrawingOrPanningMode) return;
                      e.stopPropagation();
                      setSelectedId(item.id);
                      if (isLocked) return;
                      setDragState({
                        id: item.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: item.x,
                        origY: item.y,
                        width: symW,
                        height: symH,
                      });
                    }}
                    style={{
                      left: item.x,
                      top: item.y,
                      width: symW,
                      height: symH,
                      pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                    }}
                    className={`absolute bg-transparent ${
                      isLocked ? "cursor-default" : "cursor-move"
                    } flex items-center justify-center ${
                      isSelected
                        ? "outline outline-1.5 outline-dashed outline-blue-600 z-20"
                        : "z-10"
                    }`}
                  >
                    <div
                      style={{
                        transform: `rotate(${rot}deg) scaleX(${
                          flip ? -1 : 1
                        })`,
                      }}
                      className="w-full h-full flex items-center justify-center"
                    >
                      <ArchSymbolGraphic
                        symId={item.symbolId}
                        labelText={item.content}
                        color={item.color}
                      />
                    </div>

                    {isSelected && (
                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute -top-8 left-0 bg-neutral-900 text-white px-1.5 py-0.5 flex items-center gap-1 shadow-md z-30 whitespace-nowrap"
                      >
                        <input
                          type="text"
                          defaultValue={item.content || def.defaultText}
                          onBlur={(e) =>
                            void handleUpdateItemField(item.id, {
                              content: e.target.value.slice(0, 16),
                            })
                          }
                          title="Ubah label simbol lalu klik di luar"
                          className="w-16 px-1 py-0.5 text-[10px] bg-neutral-800 text-white border border-neutral-600 focus:outline-none select-text"
                        />
                        <button
                          type="button"
                          title="Putar 45°"
                          onClick={() =>
                            void handleUpdateItemField(item.id, {
                              rotation: ((rot + 45) % 360),
                            })
                          }
                          className="hover:bg-neutral-700 p-1 cursor-pointer"
                        >
                          <RotateCw size={11} />
                        </button>
                        <button
                          type="button"
                          title="Cerminkan Horizontal (Flip)"
                          onClick={() =>
                            void handleUpdateItemField(item.id, {
                              flipX: !flip,
                            })
                          }
                          className="hover:bg-neutral-700 p-1 cursor-pointer"
                        >
                          <FlipHorizontal size={11} />
                        </button>
                        <button
                          type="button"
                          title={
                            isLocked ? "Buka Kunci Posisi" : "Kunci Posisi"
                          }
                          onClick={() =>
                            void handleUpdateItemField(item.id, {
                              locked: !isLocked,
                            })
                          }
                          className={`p-1 cursor-pointer ${
                            isLocked
                              ? "bg-amber-500 text-neutral-950"
                              : "hover:bg-neutral-700"
                          }`}
                        >
                          {isLocked ? <Lock size={11} /> : <Unlock size={11} />}
                        </button>
                        {!isLocked && (
                          <button
                            type="button"
                            title="Hapus Simbol"
                            onClick={() => void handleDeleteItem(item.id)}
                            className="hover:bg-rose-600 p-1 cursor-pointer"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    )}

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
                const palette =
                  STICKY_COLORS.find((c) => c.id === item.color) ||
                  STICKY_COLORS[0];
                const sw = item.width || 216;
                const sh = item.height || 168;
                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => {
                      if (isDrawingOrPanningMode) return;
                      e.stopPropagation();
                      setSelectedId(item.id);
                      if (isLocked) return;
                      setDragState({
                        id: item.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: item.x,
                        origY: item.y,
                        width: sw,
                        height: sh,
                      });
                    }}
                    style={{
                      left: item.x,
                      top: item.y,
                      width: sw,
                      height: sh,
                      backgroundColor: palette.bg,
                      borderColor: isSelected ? "#171717" : palette.border,
                      pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                    }}
                    className={`absolute border-2 shadow-md flex flex-col ${
                      isSelected ? "z-20 ring-2 ring-neutral-900/20" : "z-10"
                    }`}
                  >
                    <div
                      className={`flex justify-between items-center px-2.5 py-1.5 border-b border-black/10 ${
                        isLocked ? "cursor-default" : "cursor-move"
                      }`}
                    >
                      <span className="text-[10px] font-medium text-neutral-700 truncate">
                        {item.authorName || "Tim"}
                      </span>
                      <div className="flex items-center gap-1">
                        {isSelected &&
                          !isLocked &&
                          STICKY_COLORS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={() =>
                                handleUpdateItemField(item.id, { color: c.id })
                              }
                              style={{ backgroundColor: c.bg }}
                              className="w-3.5 h-3.5 rounded-full border border-neutral-500 cursor-pointer"
                            />
                          ))}
                        {isSelected && (
                          <button
                            type="button"
                            title={
                              isLocked ? "Buka Kunci Posisi" : "Kunci Posisi"
                            }
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() =>
                              void handleUpdateItemField(item.id, {
                                locked: !isLocked,
                              })
                            }
                            className={`p-0.5 cursor-pointer ${
                              isLocked
                                ? "text-amber-800"
                                : "text-neutral-600 hover:text-neutral-900"
                            }`}
                          >
                            {isLocked ? (
                              <Lock size={12} />
                            ) : (
                              <Unlock size={12} />
                            )}
                          </button>
                        )}
                        {isSelected && !isLocked && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => handleDeleteItem(item.id)}
                            className="text-neutral-600 hover:text-rose-700 ml-0.5 cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      defaultValue={item.content || ""}
                      placeholder="Tulis catatan di sini..."
                      onPointerDown={(e) => e.stopPropagation()}
                      onBlur={(e) =>
                        handleUpdateItemField(item.id, {
                          content: e.target.value,
                        })
                      }
                      className="flex-1 w-full p-2.5 bg-transparent text-xs text-neutral-900 resize-none focus:outline-none leading-relaxed select-text"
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

              // FOTO POLOS TANPA FRAME / POLAROID + LOCK POSISI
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
                    onPointerDown={(e) => {
                      if (isDrawingOrPanningMode) return;
                      e.stopPropagation();
                      setSelectedId(item.id);
                      if (isLocked) return;
                      setDragState({
                        id: item.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: item.x,
                        origY: item.y,
                        width: cardW,
                        height: cardH,
                      });
                    }}
                    style={{
                      left: item.x,
                      top: item.y,
                      width: cardW,
                      height: cardH,
                      pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                    }}
                    className={`absolute bg-transparent ${
                      isLocked ? "cursor-default" : "cursor-move"
                    } flex items-center justify-center ${
                      isSelected
                        ? isLocked
                          ? "outline outline-2 outline-amber-600 z-20"
                          : "outline outline-2 outline-neutral-900 z-20"
                        : "z-10"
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

                    {/* Badge kecil gembok saat terkunci & tidak dipilih */}
                    {isLocked && !isSelected && (
                      <span
                        title="Posisi foto terkunci"
                        className="absolute top-1.5 right-1.5 bg-neutral-900/75 text-white p-1 rounded-sm pointer-events-none"
                      >
                        <Lock size={10} />
                      </span>
                    )}

                    {/* Tombol aksi melayang saat foto diklik */}
                    {isSelected && (
                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        className="absolute -top-8 right-0 bg-neutral-900 text-white px-1.5 py-0.5 flex items-center gap-1 shadow-md z-30 whitespace-nowrap"
                      >
                        <button
                          type="button"
                          title={
                            isLocked
                              ? "Buka Kunci Posisi Foto"
                              : "Kunci Posisi Foto (Lock)"
                          }
                          onClick={() =>
                            void handleUpdateItemField(item.id, {
                              locked: !isLocked,
                            })
                          }
                          className={`px-1.5 py-0.5 text-[10px] inline-flex items-center gap-1 cursor-pointer ${
                            isLocked
                              ? "bg-amber-500 text-neutral-950 font-semibold"
                              : "hover:bg-neutral-700"
                          }`}
                        >
                          {isLocked ? <Lock size={11} /> : <Unlock size={11} />}
                          <span>{isLocked ? "Terkunci" : "Lock"}</span>
                        </button>
                        {!isLocked && (
                          <>
                            <button
                              type="button"
                              title="Crop / Potong Foto"
                              onClick={() => setCropTargetItem(item)}
                              className="hover:bg-neutral-700 p-1 cursor-pointer"
                            >
                              <Crop size={12} />
                            </button>
                            <button
                              type="button"
                              title="Hapus Foto"
                              onClick={() => handleDeleteItem(item.id)}
                              className="hover:bg-rose-600 p-1 cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </>
                        )}
                      </div>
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
                        className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-neutral-900 cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              }

              // TEKS JUDUL / CATATAN
              const tw = item.width || 220;
              const th = item.height || 42;
              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => {
                    if (isDrawingOrPanningMode) return;
                    e.stopPropagation();
                    setSelectedId(item.id);
                    if (isLocked) return;
                    setDragState({
                      id: item.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: item.x,
                      origY: item.y,
                      width: tw,
                      height: th,
                    });
                  }}
                  style={{
                    left: item.x,
                    top: item.y,
                    minWidth: 180,
                    pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                  }}
                  className={`absolute px-2 py-1 border ${
                    isLocked ? "cursor-default" : "cursor-move"
                  } ${
                    isSelected
                      ? "border-neutral-900 bg-white/90 z-20"
                      : "border-transparent hover:border-neutral-300 z-10"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      defaultValue={item.content || "Judul"}
                      onPointerDown={(e) => e.stopPropagation()}
                      onBlur={(e) =>
                        handleUpdateItemField(item.id, {
                          content: e.target.value,
                        })
                      }
                      className="text-lg font-semibold text-neutral-900 bg-transparent focus:outline-none select-text"
                    />
                    {isSelected && (
                      <button
                        type="button"
                        title={isLocked ? "Buka Kunci Posisi" : "Kunci Posisi"}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() =>
                          void handleUpdateItemField(item.id, {
                            locked: !isLocked,
                          })
                        }
                        className={`p-0.5 cursor-pointer ${
                          isLocked
                            ? "text-amber-700"
                            : "text-neutral-400 hover:text-neutral-900"
                        }`}
                      >
                        {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
                      </button>
                    )}
                    {isSelected && !isLocked && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => handleDeleteItem(item.id)}
                        className="text-neutral-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* GARIS PANDUAN RATA TENGAH & RATA SAMPING OTOMATIS */}
            {activeGuides.map((g, idx) =>
              g.axis === "x" ? (
                <div
                  key={`gx-${idx}`}
                  style={{
                    left: g.pos,
                    top: -2000,
                    width: 1.5,
                    height: 5000,
                    pointerEvents: "none",
                  }}
                  className="absolute bg-sky-500/85 z-40"
                />
              ) : (
                <div
                  key={`gy-${idx}`}
                  style={{
                    left: -2000,
                    top: g.pos,
                    width: 6000,
                    height: 1.5,
                    pointerEvents: "none",
                  }}
                  className="absolute bg-sky-500/85 z-40"
                />
              )
            )}

            {/* LAYER 3: CORETAN PENA */}
            <svg
              className="absolute top-0 left-0 overflow-visible z-30"
              width="1"
              height="1"
              style={{ pointerEvents: "none" }}
            >
              {strokes.map((s) => (
                <path
                  key={s.id}
                  d={pointsToSvgPath(s.points || [])}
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
                      handleDeleteItem(s.id);
                    }
                  }}
                />
              ))}
              {activeStroke && (
                <path
                  d={pointsToSvgPath(activeStroke)}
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

      {/* MODAL INSERT SYMBOL GAMBAR KERJA (LAYOUT SKP STYLE) */}
      {showSymbolModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <div>
                <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
                  <Compass size={16} /> Insert Symbol Gambar Kerja
                </h4>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Pilih simbol arah pandang, sirkulasi, elevasi, potongan, atau
                  detail untuk ditempel ke lembar
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSymbolModal(false)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-neutral-50 border border-neutral-200 p-3.5">
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                  Label / Kode Simbol (Opsional)
                </label>
                <input
                  type="text"
                  value={symbolLabelInput}
                  onChange={(e) => setSymbolLabelInput(e.target.value)}
                  placeholder="Contoh: A, ±0.00, VIEW 02, D1"
                  className="w-full px-3 py-1.5 bg-white border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                  Warna Simbol
                </label>
                <div className="flex items-center gap-2">
                  {[
                    { hex: "#171717", label: "Hitam" },
                    { hex: "#dc2626", label: "Merah" },
                    { hex: "#2563eb", label: "Biru" },
                    { hex: "#059669", label: "Hijau" },
                  ].map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => setSymbolColorInput(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                        symbolColorInput === c.hex
                          ? "border-neutral-900 scale-110 ring-1 ring-neutral-400"
                          : "border-white shadow-sm"
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={symbolColorInput}
                    onChange={(e) => setSymbolColorInput(e.target.value)}
                    className="w-7 h-7 p-0 border border-neutral-300 bg-white cursor-pointer ml-auto"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {ARCH_SYMBOL_DEFS.map((sym) => (
                <button
                  key={sym.id}
                  type="button"
                  onClick={() => void handleInsertArchSymbol(sym.id)}
                  className="p-3 border border-neutral-200 hover:border-neutral-900 bg-white hover:bg-neutral-50 text-left flex flex-col justify-between gap-2 cursor-pointer transition-all"
                >
                  <div className="h-16 w-full flex items-center justify-center bg-neutral-50/70 p-1">
                    <ArchSymbolGraphic
                      symId={sym.id}
                      labelText={
                        symbolLabelInput.trim() || sym.defaultText
                      }
                      color={symbolColorInput}
                    />
                  </div>
                  <div>
                    <span className="text-[9px] uppercase tracking-wider text-neutral-400 block">
                      {sym.category}
                    </span>
                    <span className="text-xs font-semibold text-neutral-900 block leading-snug">
                      {sym.label}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT COVER & WARNA BACKGROUND BEBAS */}
      {showCoverModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-md max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
                <FileText size={16} /> Cover —{" "}
                {activeBoardId === "render_3d"
                  ? "3D Image Concept"
                  : "Mood Images"}
              </h4>
              <button
                type="button"
                onClick={() => setShowCoverModal(false)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCoverSettings} className="space-y-4">
              <div
                style={{ backgroundColor: safeCoverBg, color: coverTextMain }}
                className="p-4 border border-neutral-300 space-y-1 transition-colors flex justify-between items-end gap-3"
              >
                <div className="min-w-0">
                  <p
                    style={{ color: coverTextMuted }}
                    className="text-[9px] uppercase tracking-[0.25em]"
                  >
                    {displayCoverSubtitle}
                  </p>
                  <p className="text-base font-bold uppercase tracking-wider truncate">
                    {displayCoverTitle}
                  </p>
                  <p
                    style={{ color: coverTextMuted }}
                    className="text-[10px] tracking-[0.2em]"
                  >
                    {displayCoverDate}
                  </p>
                </div>
                <img
                  src={STUDIO_LOGO_URL}
                  alt="Logo"
                  className="h-8 w-auto object-contain bg-transparent shrink-0"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Teks Atas (Subtitle Cover)
                </label>
                <input
                  type="text"
                  value={coverSubtitle}
                  onChange={(e) => setCoverSubtitle(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 text-xs uppercase tracking-wider focus:outline-none focus:border-neutral-900"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {COVER_SUBTITLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCoverSubtitle(preset)}
                      className={`px-2 py-0.5 text-[9px] uppercase tracking-wider border cursor-pointer ${
                        coverSubtitle.toUpperCase() === preset
                          ? "bg-neutral-900 text-white border-neutral-900"
                          : "bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Nama Proyek di Cover
                </label>
                <input
                  type="text"
                  value={coverTitle}
                  onChange={(e) => setCoverTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm font-semibold uppercase focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Tanggal Cover (DD-MM-YYYY)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={coverDate}
                    onChange={(e) => setCoverDate(e.target.value)}
                    className="flex-1 px-3 py-2 border border-neutral-300 text-xs tracking-wider focus:outline-none focus:border-neutral-900"
                  />
                  <button
                    type="button"
                    onClick={() => setCoverDate(formatTodayDDMMYYYY())}
                    className="px-3 py-2 text-[10px] uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    Hari Ini
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-neutral-700">
                  Warna Background Cover (Bebas HEX / RGB / Picker)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {COVER_BG_PRESETS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => applyCoverBgColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-6 h-6 rounded-full cursor-pointer border-2 transition-transform ${
                        safeCoverBg === c.hex
                          ? "border-neutral-900 scale-110 ring-1 ring-neutral-400"
                          : "border-neutral-300 hover:scale-105"
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="color"
                    value={safeCoverBg}
                    onChange={(e) => applyCoverBgColor(e.target.value)}
                    title="Pilih warna bebas"
                    className="w-10 h-9 p-0.5 border border-neutral-300 bg-white cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={coverBgInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCoverBgInput(val);
                      const converted = normalizeColorToHex(val, "");
                      if (converted) setCoverBgColor(converted);
                    }}
                    placeholder="#d8d3bc atau rgb(216, 211, 188)"
                    className="flex-1 px-3 py-2 border border-neutral-300 text-xs font-mono focus:outline-none focus:border-neutral-900"
                  />
                  <button
                    type="button"
                    onClick={() => applyCoverBgColor(DEFAULT_COVER_BG)}
                    className="px-2.5 py-2 text-[10px] uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    Default
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Warna Tulisan Cover
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: "auto" as CoverTextMode, label: "Otomatis" },
                    { id: "light" as CoverTextMode, label: "Putih" },
                    { id: "dark" as CoverTextMode, label: "Gelap" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCoverTextMode(opt.id)}
                      className={`py-1.5 text-[11px] border cursor-pointer ${
                        coverTextMode === opt.id
                          ? "bg-neutral-900 text-white border-neutral-900 font-semibold"
                          : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-neutral-700 bg-neutral-50 border border-neutral-200 p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsStudioDefault}
                  onChange={(e) => setSaveAsStudioDefault(e.target.checked)}
                  className="accent-neutral-900 cursor-pointer"
                />
                Jadikan warna ini sebagai default otomatis untuk semua proyek lain
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setShowCoverModal(false)}
                  className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-semibold cursor-pointer"
                >
                  Simpan Cover
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TEMPEL GAMBAR VIA LINK */}
      {showImageModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900">
                Pin Gambar lewat Link Drive / URL
              </h4>
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddImageByUrl} className="space-y-4">
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Link Foto Google Drive / URL Gambar
                </label>
                <input
                  type="url"
                  required
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Tempel link Google Drive langsung (otomatis dikonversi)"
                  className="w-full px-3 py-2 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Judul / Keterangan (Arsip internal)
                </label>
                <input
                  type="text"
                  value={imageCaptionInput}
                  onChange={(e) => setImageCaptionInput(e.target.value)}
                  placeholder={
                    activeBoardId === "render_3d"
                      ? "Contoh: Render Perspektif Fasad — Opsi 01"
                      : "Contoh: Referensi Material — Opsi A"
                  }
                  className="w-full px-3 py-2 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowImageModal(false)}
                  className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} /> Tempel ke Papan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CROP FOTO */}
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
  const [rect, setRect] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  }>(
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
    const bounds = boxRef.current.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const dxPct = ((e.clientX - action.startX) / bounds.width) * 100;
    const dyPct = ((e.clientY - action.startY) / bounds.height) * 100;
    const { x, y, w, h } = action.orig;
    const minSize = 10;

    if (action.mode === "move") {
      setRect({
        x: Math.max(0, Math.min(100 - w, x + dxPct)),
        y: Math.max(0, Math.min(100 - h, y + dyPct)),
        w,
        h,
      });
      return;
    }

    let nextX = x;
    let nextY = y;
    let nextW = w;
    let nextH = h;
    if (action.mode === "se") {
      nextW = Math.max(minSize, Math.min(100 - x, w + dxPct));
      nextH = Math.max(minSize, Math.min(100 - y, h + dyPct));
    } else if (action.mode === "sw") {
      const right = x + w;
      nextX = Math.max(0, Math.min(right - minSize, x + dxPct));
      nextW = right - nextX;
      nextH = Math.max(minSize, Math.min(100 - y, h + dyPct));
    } else if (action.mode === "ne") {
      const bottom = y + h;
      nextW = Math.max(minSize, Math.min(100 - x, w + dxPct));
      nextY = Math.max(0, Math.min(bottom - minSize, y + dyPct));
      nextH = bottom - nextY;
    } else if (action.mode === "nw") {
      const right = x + w;
      const bottom = y + h;
      nextX = Math.max(0, Math.min(right - minSize, x + dxPct));
      nextW = right - nextX;
      nextY = Math.max(0, Math.min(bottom - minSize, y + dyPct));
      nextH = bottom - nextY;
    }
    setRect({ x: nextX, y: nextY, w: nextW, h: nextH });
  };

  const applyAspectPreset = (targetRatio: number) => {
    const pctRatio = targetRatio / (natSize.w / natSize.h);
    let w = 85;
    let h = w / pctRatio;
    if (h > 85) {
      h = 85;
      w = h * pctRatio;
    }
    if (w > 95) {
      w = 95;
      h = w / pctRatio;
    }
    setRect({
      x: Math.max(0, (100 - w) / 2),
      y: Math.max(0, (100 - h) / 2),
      w,
      h,
    });
  };

  const handleConfirm = async () => {
    try {
      setSaving(true);
      const isFull =
        rect.x <= 0.5 && rect.y <= 0.5 && rect.w >= 99.5 && rect.h >= 99.5;
      const cardW = item.width || 360;
      if (isFull) {
        const nextH = Math.max(
          120,
          Math.min(480, Math.round(cardW / (natSize.w / natSize.h)))
        );
        await onSave(null, cardW, nextH);
      } else {
        const cropAspect =
          (natSize.w * rect.w) / Math.max(1, natSize.h * rect.h);
        const nextH = Math.max(
          120,
          Math.min(480, Math.round(cardW / cropAspect))
        );
        await onSave(
          {
            x: Number(rect.x.toFixed(2)),
            y: Number(rect.y.toFixed(2)),
            w: Number(rect.w.toFixed(2)),
            h: Number(rect.h.toFixed(2)),
            aspect: Number(cropAspect.toFixed(4)),
          },
          cardW,
          nextH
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
        <div className="px-5 py-3.5 border-b border-neutral-200 flex justify-between items-center bg-neutral-50">
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
              <Crop size={16} /> Crop / Potong Foto
            </h4>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Tarik 4 sudut putih untuk memotong, atau geser kotak untuk
              mengatur posisi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-900 p-1 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-neutral-200 flex flex-wrap items-center gap-1.5 bg-white">
          <span className="text-[10px] uppercase tracking-wider text-neutral-400 mr-1">
            Rasio:
          </span>
          {[
            { label: "1:1 Kotak", r: 1 },
            { label: "4:3", r: 4 / 3 },
            { label: "16:9", r: 16 / 9 },
            { label: "3:4 Portrait", r: 3 / 4 },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyAspectPreset(p.r)}
              className="px-2.5 py-1 text-[11px] border border-neutral-300 hover:bg-neutral-100 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setRect({ x: 0, y: 0, w: 100, h: 100 })}
            className="px-2.5 py-1 text-[11px] border border-neutral-300 text-neutral-700 hover:bg-neutral-100 inline-flex items-center gap-1 ml-auto cursor-pointer"
          >
            <RotateCcw size={12} /> Reset Penuh
          </button>
        </div>

        <div className="p-6 bg-neutral-900 flex items-center justify-center overflow-hidden">
          <div
            ref={boxRef}
            className="relative inline-block overflow-hidden max-w-full"
          >
            <img
              src={item.content}
              alt="Crop Preview"
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth && img.naturalHeight) {
                  setNatSize({ w: img.naturalWidth, h: img.naturalHeight });
                }
              }}
              className="max-h-[55vh] max-w-full block pointer-events-none select-none"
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
                boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.58)",
              }}
              className="absolute border-2 border-white cursor-move"
            >
              <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                  <div key={i} className="border-r border-b border-white/30" />
                ))}
              </div>
              {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                <div
                  key={corner}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setAction({
                      mode: corner,
                      startX: e.clientX,
                      startY: e.clientY,
                      orig: { ...rect },
                    });
                  }}
                  className={`absolute w-4 h-4 bg-white border-2 border-neutral-900 ${
                    corner === "nw"
                      ? "-left-2 -top-2 cursor-nwse-resize"
                      : corner === "ne"
                      ? "-right-2 -top-2 cursor-nesw-resize"
                      : corner === "sw"
                      ? "-left-2 -bottom-2 cursor-nesw-resize"
                      : "-right-2 -bottom-2 cursor-nwse-resize"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-neutral-200 bg-white flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleConfirm}
            className="px-5 py-2 text-xs uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? "Menyimpan..." : "Terapkan Crop"}
          </button>
        </div>
      </div>
    </div>
  );
}
