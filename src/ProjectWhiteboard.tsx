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
type CoverTheme = "light" | "dark";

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

interface BoardItem {
  id: string;
  projectId: string;
  type: "sticky" | "image" | "text" | "frame" | "stroke";
  x: number;
  y: number;
  width?: number;
  height?: number;
  content?: string;
  title?: string;
  color?: string;
  strokeWidth?: number;
  points?: Point[];
  crop?: ImageCrop | null;
  authorName?: string;
  authorEmail?: string;
  createdAtMs?: number;
}

const GRID_SIZE = 24;
const PAGE_GAP = 96;

const STUDIO_LOGO_URL =
  "https://lh3.googleusercontent.com/d/1vvDEhKNalvn0WCR1JI_FBV3C2FjdnQvF";

const COVER_SUBTITLE_PRESETS = [
  "MOOD IMAGES FOR",
  "CONCEPT DESIGN FOR",
  "DESIGN DEVELOPMENT FOR",
  "MATERIAL BOARD FOR",
  "PRESENTATION FOR",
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

function formatTodayDDMMYYYY(): string {
  const d = new Date();
  const day = d.getDate();
  const month = d.getMonth() + 1;
  return `${day < 10 ? "0" + day : day}-${
    month < 10 ? "0" + month : month
  }-${d.getFullYear()}`;
}

function convertDriveLink(rawUrl: string): string {
  const url = rawUrl.trim();
  const matchD = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD && matchD[1]) {
    return `https://lh3.googleusercontent.com/d/${matchD[1]}`;
  }
  const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId && matchId[1]) {
    return `https://lh3.googleusercontent.com/d/${matchId[1]}`;
  }
  return url;
}

function pointsToSvgPath(points: Point[]): string {
  if (!points || points.length === 0) return "";
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${
      points[0].y + 0.1
    }`;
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

function computeFittedCropBox(
  boxW: number,
  boxH: number,
  aspect: number
): { fitW: number; fitH: number } {
  const safeAspect = aspect > 0 ? aspect : 1;
  let fitW = boxW;
  let fitH = boxW / safeAspect;
  if (fitH > boxH) {
    fitH = boxH;
    fitW = boxH * safeAspect;
  }
  return { fitW: Math.max(10, fitW), fitH: Math.max(10, fitH) };
}

function compressImageBlob(
  blob: Blob
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung"));
      img.onload = () => {
        let targetW = img.naturalWidth || 800;
        let targetH = img.naturalHeight || 600;
        const maxSide = 1200;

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
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia"));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        let quality = 0.8;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);

        while (dataUrl.length > 480000 && quality > 0.35) {
          quality -= 0.15;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }

        if (dataUrl.length > 520000) {
          const smallCanvas = document.createElement("canvas");
          smallCanvas.width = Math.round(targetW * 0.7);
          smallCanvas.height = Math.round(targetH * 0.7);
          const sCtx = smallCanvas.getContext("2d");
          if (sCtx) {
            sCtx.fillStyle = "#ffffff";
            sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
            sCtx.drawImage(
              canvas,
              0,
              0,
              smallCanvas.width,
              smallCanvas.height
            );
            dataUrl = smallCanvas.toDataURL("image/jpeg", 0.65);
          }
        }

        const cardMaxW = 360;
        const ratio = targetH / targetW;
        const cardW = Math.min(cardMaxW, Math.max(200, targetW));
        const cardH = Math.min(
          340,
          Math.max(140, Math.round(cardW * ratio) + 28)
        );

        resolve({ dataUrl, width: cardW, height: cardH });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(blob);
  });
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

  const [items, setItems] = useState<BoardItem[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);

  // Navigasi Kanvas (Pan & Zoom)
  const [pan, setPan] = useState<Point>({ x: 80, y: 40 });
  const [zoom, setZoom] = useState<number>(0.65);
  const [tool, setTool] = useState<ToolType>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Pengaturan Grid, Multi-Lembar Kerja & Area Cetak PDF
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);
  const [paperSize, setPaperSize] = useState<PaperSizeId>("a3");
  const [paperOrientation, setPaperOrientation] =
    useState<PaperOrientation>("landscape");
  const [pageCount, setPageCount] = useState<number>(1);
  // activePageIndex: -1 = Cover, 0..N-1 = Lembar 1..N
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [showPrintArea, setShowPrintArea] = useState<boolean>(true);
  const [includeStudioFooter, setIncludeStudioFooter] = useState<boolean>(true);

  // Pengaturan Lembar Cover Otomatis
  const [includeCoverPage, setIncludeCoverPage] = useState<boolean>(true);
  const [coverSubtitle, setCoverSubtitle] = useState<string>("MOOD IMAGES FOR");
  const [coverTitle, setCoverTitle] = useState<string>(
    String(project?.name || "").toUpperCase()
  );
  const [coverDate, setCoverDate] = useState<string>(formatTodayDDMMYYYY());
  const [coverTheme, setCoverTheme] = useState<CoverTheme>("light");
  const [showCoverModal, setShowCoverModal] = useState<boolean>(false);

  // Modal Crop Foto
  const [cropTargetItem, setCropTargetItem] = useState<BoardItem | null>(null);

  // Status Drag File & Toast Notifikasi
  const [isDraggingExternal, setIsDraggingExternal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Pengaturan Pen / Redline
  const [penColor, setPenColor] = useState("#dc2626");
  const [penWidth, setPenWidth] = useState(3);
  const [activeStroke, setActiveStroke] = useState<Point[] | null>(null);

  // Modal Tambah Gambar lewat URL
  const [showImageModal, setShowImageModal] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [imageCaptionInput, setImageCaptionInput] = useState("");

  // State Interaksi Halus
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

  const panZoomRef = useRef({ pan, zoom, snapToGrid });
  useEffect(() => {
    panZoomRef.current = { pan, zoom, snapToGrid };
  }, [pan, zoom, snapToGrid]);

  // Hitung dimensi kertas PDF & jarak antar lembar kerja (selalu tepat di grid 24px)
  const spec = PAPER_SIZES[paperSize];
  const paperW = paperOrientation === "landscape" ? spec.longPx : spec.shortPx;
  const paperH = paperOrientation === "landscape" ? spec.shortPx : spec.longPx;
  const paperWMm =
    paperOrientation === "landscape" ? spec.longMm : spec.shortMm;
  const paperHMm =
    paperOrientation === "landscape" ? spec.shortMm : spec.longMm;
  const footerHeightPx = includeStudioFooter ? spec.footerPx : 0;
  const pageStride = Math.ceil((paperW + PAGE_GAP) / GRID_SIZE) * GRID_SIZE;
  const coverScale = Math.min(paperW, paperH) / 794;

  const displayCoverTitle = (
    coverTitle.trim() ||
    String(project?.name || "NAMA PROYEK")
  ).toUpperCase();
  const displayCoverSubtitle = (
    coverSubtitle.trim() || "MOOD IMAGES FOR"
  ).toUpperCase();
  const displayCoverDate = coverDate.trim() || formatTodayDDMMYYYY();

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const snapVal = (val: number, enabled = snapToGrid): number => {
    if (!enabled) return Math.round(val);
    return Math.round(val / GRID_SIZE) * GRID_SIZE;
  };

  // ============================================================================
  // SINKRONISASI PENGATURAN KERTAS, LEMBAR & COVER PER PROYEK DI FIRESTORE
  // ============================================================================
  useEffect(() => {
    const settingsRef = doc(db, "project_whiteboard_settings", project.id);
    const unsub = onSnapshot(
      settingsRef,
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
          if (typeof data.coverSubtitle === "string") {
            setCoverSubtitle(data.coverSubtitle);
          }
          if (typeof data.coverTitle === "string" && data.coverTitle.trim()) {
            setCoverTitle(data.coverTitle);
          }
          if (typeof data.coverDate === "string" && data.coverDate.trim()) {
            setCoverDate(data.coverDate);
          }
          if (data.coverTheme === "light" || data.coverTheme === "dark") {
            setCoverTheme(data.coverTheme);
          }
        }
      },
      (err) => {
        console.error("Gagal memuat pengaturan lembar whiteboard:", err);
      }
    );
    return () => unsub();
  }, [project.id]);

  const saveBoardSettings = async (patch: {
    paperSize?: PaperSizeId;
    paperOrientation?: PaperOrientation;
    pageCount?: number;
    includeCoverPage?: boolean;
    coverSubtitle?: string;
    coverTitle?: string;
    coverDate?: string;
    coverTheme?: CoverTheme;
  }) => {
    try {
      await setDoc(
        doc(db, "project_whiteboard_settings", project.id),
        {
          projectId: project.id,
          ...patch,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Gagal menyimpan pengaturan lembar:", err);
    }
  };

  // ============================================================================
  // SINKRONISASI ITEM WHITEBOARD REAL-TIME FIRESTORE
  // ============================================================================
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
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as any) });
        });
        list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
        setItems(list);
        setLoadingBoard(false);
      },
      (err) => {
        console.error("Gagal memuat whiteboard:", err);
        setLoadingBoard(false);
      }
    );
    return () => unsub();
  }, [project.id]);

  // Paskan lembar tertentu (-1 = Cover, 0..N-1 = Hal 1..N) ke tengah layar
  const focusPage = (
    pageIdx: number,
    customPaperW = paperW,
    customPaperH = paperH,
    customStride = pageStride
  ) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const availW = Math.max(280, rect.width - 130);
    const availH = Math.max(220, rect.height - 105);
    const fitZoom = Math.min(
      1.1,
      Math.max(0.12, Math.min(availW / customPaperW, availH / customPaperH))
    );
    const roundedZoom = Number(fitZoom.toFixed(2));
    const pageLeft = pageIdx * customStride;
    const centeredX = Math.round(
      (rect.width - customPaperW * roundedZoom) / 2 + 24 - pageLeft * roundedZoom
    );
    const centeredY = Math.round(
      (rect.height - customPaperH * roundedZoom) / 2
    );
    setActivePageIndex(pageIdx);
    setZoom(roundedZoom);
    setPan({ x: centeredX, y: centeredY });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      const clampedIdx =
        activePageIndex === -1
          ? includeCoverPage
            ? -1
            : 0
          : Math.min(activePageIndex, Math.max(0, pageCount - 1));
      focusPage(clampedIdx);
    }, 100);
    return () => clearTimeout(t);
  }, [paperSize, paperOrientation]);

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
      if (activePageIndex === -1) {
        setTimeout(() => focusPage(0), 60);
      }
      showToast("Lembar Cover dinonaktifkan.");
    }
  };

  const handleSaveCoverSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveBoardSettings({
      includeCoverPage: true,
      coverSubtitle: coverSubtitle.trim() || "MOOD IMAGES FOR",
      coverTitle: coverTitle.trim() || String(project?.name || ""),
      coverDate: coverDate.trim() || formatTodayDDMMYYYY(),
      coverTheme,
    });
    setIncludeCoverPage(true);
    setShowCoverModal(false);
    setTimeout(() => focusPage(-1), 60);
    showToast("Tampilan Cover berhasil diperbarui!");
  };

  const handleAddPage = () => {
    if (pageCount >= 20) {
      showToast("Maksimal 20 lembar kerja dalam satu papan.");
      return;
    }
    const nextCount = pageCount + 1;
    setPageCount(nextCount);
    void saveBoardSettings({ pageCount: nextCount });
    setTimeout(() => {
      focusPage(nextCount - 1);
    }, 60);
    showToast(`Lembar kerja ${nextCount} ditambahkan!`);
  };

  const handleRemoveLastPage = () => {
    if (pageCount <= 1) return;
    if (
      !window.confirm(
        `Hapus Lembar Kerja ke-${pageCount} dari area cetak PDF? (Foto/catatan di dalamnya tidak terhapus, hanya batas kertasnya yang dikurangi)`
      )
    )
      return;
    const nextCount = pageCount - 1;
    setPageCount(nextCount);
    void saveBoardSettings({ pageCount: nextCount });
    if (activePageIndex >= nextCount) {
      setTimeout(() => focusPage(nextCount - 1), 60);
    }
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
      x: snapVal((rect.width / 2 - curPan.x) / curZoom - 140 + jitter, curSnap),
      y: snapVal(
        (rect.height / 2 - curPan.y) / curZoom - 100 + jitter,
        curSnap
      ),
    };
  };

  // ============================================================================
  // SIMPAN FOTO DARI FILE PC / CLIPBOARD / URL WEB KE FIRESTORE
  // ============================================================================
  const saveImageToBoard = async (
    srcUrl: string,
    title: string,
    pos: Point,
    width = 336,
    height = 240
  ) => {
    const { snapToGrid: curSnap } = panZoomRef.current;
    const docRef = await addDoc(collection(db, "project_whiteboards"), {
      projectId: project.id,
      type: "image",
      x: snapVal(pos.x, curSnap),
      y: snapVal(pos.y, curSnap),
      width: snapVal(width, curSnap),
      height: snapVal(height, curSnap),
      content: srcUrl,
      title: title || "Referensi",
      crop: null,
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

    showToast(`Memproses ${imageFiles.length} foto...`);

    const basePos = dropWorldPos || getViewportCenterWorld();
    let successCount = 0;

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      try {
        const compressed = await compressImageBlob(file);
        const offsetX = (i % 3) * (compressed.width + 24);
        const offsetY = Math.floor(i / 3) * (compressed.height + 24);
        const cleanName = file.name
          ? file.name.replace(/\.[^/.]+$/, "")
          : "Foto Clipboard";

        await saveImageToBoard(
          compressed.dataUrl,
          cleanName,
          { x: basePos.x + offsetX, y: basePos.y + offsetY },
          compressed.width,
          compressed.height
        );
        successCount++;
      } catch (err) {
        console.error("Gagal mengunggah foto:", err);
      }
    }

    if (successCount > 0) {
      showToast(`${successCount} foto berhasil ditempel ke Whiteboard!`);
    } else {
      alert("Gagal memproses foto. Pastikan formatnya JPG, PNG, atau WEBP.");
    }
  };

  // ============================================================================
  // COPY-PASTE FOTO LANGSUNG (CTRL+V) DARI WEBSITE LAIN / SCREENSHOT / PC
  // ============================================================================
  useEffect(() => {
    const handleGlobalPaste: EventListener = (event: Event) => {
      const e = event as ClipboardEvent;
      const activeEl = document.activeElement;
      const isTyping =
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement).isContentEditable);

      if (isTyping || cropTargetItem || showCoverModal) return;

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
        const url = convertDriveLink(textData);
        void saveImageToBoard(url, "Referensi Web", getViewportCenterWorld())
          .then(() => showToast("Link foto berhasil ditempel!"))
          .catch((err) => console.error("Gagal menempel link foto:", err));
      }
    };

    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, [project.id, senderName, currentUser, cropTargetItem, showCoverModal]);

  // ============================================================================
  // DRAG & DROP FOTO DARI GALERI PC ATAU TAB WEBSITE LAIN
  // ============================================================================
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
    if (e.currentTarget === e.target) {
      setIsDraggingExternal(false);
    }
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
        const url = convertDriveLink(imgMatch[1]);
        await saveImageToBoard(url, "Referensi Web", dropPos);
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
      const url = convertDriveLink(uriData);
      await saveImageToBoard(url, "Referensi Web", dropPos);
      showToast("Foto dari link web berhasil ditempel!");
    }
  };

  // ============================================================================
  // AUTO-RAPIKAN SEMUA FOTO KE DALAM GRID RAPI PER LEMBAR KERJA (ABAIKAN COVER)
  // ============================================================================
  const handleAutoArrangePhotosGrid = async () => {
    const photos = items.filter((i) => {
      if (i.type !== "image") return false;
      // Jangan ganggu foto yang sengaja diletakkan di area Cover (x < -PAGE_GAP/2)
      const centerX = i.x + (i.width || 336) / 2;
      if (includeCoverPage && centerX < -PAGE_GAP / 2) return false;
      return true;
    });

    if (photos.length === 0) {
      showToast("Belum ada foto di lembar kerja untuk dirapikan.");
      return;
    }

    const buckets: BoardItem[][] = [];
    for (let p = 0; p < pageCount; p++) {
      buckets.push([]);
    }

    photos.forEach((photo) => {
      const centerX = photo.x + (photo.width || 336) / 2;
      const idx = Math.max(
        0,
        Math.min(
          pageCount - 1,
          Math.floor((centerX + PAGE_GAP / 2) / pageStride)
        )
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
      if (pagePhotos.length === 1) {
        cols = 1;
      } else if (paperOrientation === "landscape") {
        cols = pagePhotos.length <= 2 ? 2 : pagePhotos.length <= 6 ? 3 : 4;
      } else {
        cols = pagePhotos.length <= 4 ? 2 : 3;
      }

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
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const nextX = pageOriginX + padX + col * (cellW + gap);
        const nextY = padY + row * (cellH + gap);
        updates.push(
          updateDoc(doc(db, "project_whiteboards", photo.id), {
            x: snapVal(nextX),
            y: snapVal(nextY),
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

  // ============================================================================
  // EXPORT COVER OTOMATIS + SEMUA LEMBAR KERJA KE PDF MULTI-HALAMAN
  // ============================================================================
  const handleExportPDF = () => {
    const framesList = items.filter((i) => i.type === "frame");
    const cardsList = items.filter(
      (i) => i.type === "sticky" || i.type === "image" || i.type === "text"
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
          return `
          <div style="position:absolute;left:${pctX(f.x - pageLeft)};top:${pctY(
            f.y
          )};width:${pctW(w)};height:${pctH(
            h
          )};background:rgba(255,255,255,0.75);border:1.5px dashed #a3a3a3;box-sizing:border-box;overflow:hidden;z-index:10;">
            <div style="padding:5px 10px;border-bottom:1px solid #e5e5e5;background:#fafafa;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#404040;">
              ${escapeHtml(f.title || "Area Zona")}
            </div>
          </div>`;
        })
        .join("");

      const pageCardsHtml = cardsList
        .filter((c) => {
          const w = c.width || 336;
          const h = c.height || 240;
          return (
            c.x + w > pageLeft && c.x < pageRight && c.y + h > 0 && c.y < paperH
          );
        })
        .map((c) => {
          const relX = c.x - pageLeft;

          if (c.type === "image") {
            const w = c.width || 336;
            const h = c.height || 240;
            const crop = c.crop;
            let imgInnerHtml = `<img src="${escapeHtml(
              c.content || ""
            )}" style="width:100%;height:100%;object-fit:contain;display:block;" />`;

            if (crop && crop.w > 0 && crop.h > 0) {
              const areaW = Math.max(40, w - 4);
              const areaH = Math.max(40, h - 28);
              const { fitW, fitH } = computeFittedCropBox(
                areaW,
                areaH,
                crop.aspect || 1
              );
              const fitWPct = ((fitW / areaW) * 100).toFixed(3);
              const fitHPct = ((fitH / areaH) * 100).toFixed(3);
              const imgWPct = ((100 / crop.w) * 100).toFixed(3);
              const imgHPct = ((100 / crop.h) * 100).toFixed(3);
              const imgLeftPct = ((-crop.x / crop.w) * 100).toFixed(3);
              const imgTopPct = ((-crop.y / crop.h) * 100).toFixed(3);

              imgInnerHtml = `
              <div style="position:relative;width:${fitWPct}%;height:${fitHPct}%;overflow:hidden;">
                <img src="${escapeHtml(
                  c.content || ""
                )}" style="position:absolute;width:${imgWPct}%;height:${imgHPct}%;left:${imgLeftPct}%;top:${imgTopPct}%;max-width:none;max-height:none;display:block;" />
              </div>`;
            }

            return `
            <div style="position:absolute;left:${pctX(relX)};top:${pctY(
              c.y
            )};width:${pctW(w)};height:${pctH(
              h
            )};background:#ffffff;border:1px solid #d4d4d4;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;z-index:20;">
              <div style="padding:4px 8px;background:#fafafa;border-bottom:1px solid #e5e5e5;font-size:10px;font-weight:600;color:#262626;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${escapeHtml(c.title || "Referensi")}
              </div>
              <div style="flex:1;background:#f5f5f5;display:flex;align-items:center;justify-content:center;overflow:hidden;">
                ${imgInnerHtml}
              </div>
            </div>`;
          }

          if (c.type === "sticky") {
            const w = c.width || 216;
            const h = c.height || 168;
            const pal =
              STICKY_COLORS.find((palItem) => palItem.id === c.color) ||
              STICKY_COLORS[0];
            return `
            <div style="position:absolute;left:${pctX(relX)};top:${pctY(
              c.y
            )};width:${pctW(w)};height:${pctH(h)};background:${
              pal.bg
            };border:1.5px solid ${
              pal.border
            };box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;z-index:20;">
              <div style="padding:4px 8px;border-bottom:1px solid rgba(0,0,0,0.1);font-size:9px;font-weight:600;color:#404040;">
                ${escapeHtml(c.authorName || "Tim")}
              </div>
              <div style="padding:7px 9px;font-size:11px;line-height:1.45;color:#171717;white-space:pre-wrap;word-break:break-word;">
                ${escapeHtml(c.content || "")}
              </div>
            </div>`;
          }

          return `
          <div style="position:absolute;left:${pctX(relX)};top:${pctY(
            c.y
          )};padding:2px 6px;font-size:17px;font-weight:700;color:#171717;white-space:nowrap;z-index:20;">
            ${escapeHtml(c.content || "")}
          </div>`;
        })
        .join("");

      const pageStrokesSvg = `
        <svg viewBox="${pageLeft} 0 ${paperW} ${paperH}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:30;">
          ${strokesHtml}
        </svg>`;

      return pageFramesHtml + pageCardsHtml + pageStrokesSvg;
    };

    const sheetsHtml: string[] = [];

    // 1. LEMBAR COVER OTOMATIS (Gaya Cover Mood Images Atelier Duasisi)
    if (includeCoverPage) {
      const isDark = coverTheme === "dark";
      const bgHex = isDark ? "#141414" : "#ffffff";
      const textMain = isDark ? "#ffffff" : "#171717";
      const textMuted = isDark ? "#a3a3a3" : "#737373";
      const lineHex = isDark ? "#404040" : "#d4d4d4";

      const padMm = Math.round(Math.min(paperWMm, paperHMm) * 0.11);
      const subPt = Math.max(10, Math.round(11 * coverScale));
      const titlePt = Math.max(28, Math.round(38 * coverScale));
      const datePt = Math.max(11, Math.round(12 * coverScale));
      const logoMm = Math.max(12, Math.round(14 * coverScale));

      const coverLeft = -pageStride;

      sheetsHtml.push(`
        <div class="sheet" style="background:${bgHex};color:${textMain};page-break-after:always;break-after:page;">
          <div style="position:absolute;inset:0;padding:${padMm}mm;display:flex;flex-direction:column;justify-content:space-between;z-index:2;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div style="font-size:${Math.max(
                8,
                Math.round(8.5 * coverScale)
              )}pt;letter-spacing:3px;text-transform:uppercase;color:${textMuted};">
                ATELIER DUASISI — ARCHITECTURE &amp; INTERIOR
              </div>
              <div style="font-size:${Math.max(
                8,
                Math.round(8.5 * coverScale)
              )}pt;letter-spacing:2px;text-transform:uppercase;color:${textMuted};">
                ${escapeHtml(project.category || "")}
              </div>
            </div>

            <div style="margin:auto 0;max-width:85%;">
              <div style="font-size:${subPt}pt;letter-spacing:0.28em;text-transform:uppercase;color:${textMuted};font-weight:500;margin-bottom:${Math.round(
        5 * coverScale
      )}mm;">
                ${escapeHtml(displayCoverSubtitle)}
              </div>
              <div style="font-size:${titlePt}pt;line-height:1.08;letter-spacing:0.06em;text-transform:uppercase;font-weight:700;color:${textMain};word-break:break-word;">
                ${escapeHtml(displayCoverTitle)}
              </div>
              <div style="width:${Math.round(
                28 * coverScale
              )}mm;height:1.5px;background:${textMain};margin:${Math.round(
        8 * coverScale
      )}mm 0 ${Math.round(5 * coverScale)}mm 0;"></div>
              <div style="font-size:${datePt}pt;letter-spacing:0.24em;color:${textMuted};font-weight:500;">
                ${escapeHtml(displayCoverDate)}
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid ${lineHex};padding-top:${Math.round(
        5 * coverScale
      )}mm;">
              <div style="font-size:${Math.max(
                7.5,
                Math.round(8 * coverScale)
              )}pt;letter-spacing:1.5px;text-transform:uppercase;color:${textMuted};">
                PEKANBARU, RIAU — INDONESIA
              </div>
              <img src="${STUDIO_LOGO_URL}" style="width:${logoMm}mm;height:${logoMm}mm;border-radius:50%;object-fit:cover;background:#ffffff;border:1px solid ${lineHex};" />
            </div>
          </div>
          ${buildOverlaysForOrigin(coverLeft)}
        </div>
      `);
    }

    // 2. LEMBAR KERJA 1 .. N
    for (let p = 0; p < pageCount; p++) {
      const pageLeft = p * pageStride;

      const footerHtml = includeStudioFooter
        ? `
        <div style="position:absolute;left:0;right:0;bottom:0;height:${pctH(
          footerHeightPx
        )};background:#ffffff;border-top:1.5px solid #171717;padding:0 ${Math.round(
            18 * footerScale
          )}px;display:flex;align-items:center;justify-content:space-between;box-sizing:border-box;z-index:40;">
          <div style="display:flex;align-items:center;gap:${Math.round(
            10 * footerScale
          )}px;">
            <img src="${STUDIO_LOGO_URL}" style="width:${Math.round(
            26 * footerScale
          )}px;height:${Math.round(
            26 * footerScale
          )}px;border-radius:50%;object-fit:cover;border:1px solid #d4d4d4;" />
            <div>
              <div style="font-size:${Math.round(
                10 * footerScale
              )}px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#171717;">ATELIER DUASISI</div>
              <div style="font-size:${Math.round(
                8 * footerScale
              )}px;letter-spacing:1.2px;text-transform:uppercase;color:#737373;">Architecture &amp; Interior Design Studio</div>
            </div>
          </div>
          <div style="text-align:center;">
            <div style="font-size:${Math.round(
              12 * footerScale
            )}px;font-weight:700;color:#171717;">${escapeHtml(
            project.name
          )}</div>
            <div style="font-size:${Math.round(
              9 * footerScale
            )}px;color:#525252;">${escapeHtml(
            project.category || ""
          )} • Tahap: ${escapeHtml(project.status || "-")} (${
            project.progress || 0
          }%)</div>
          </div>
          <div style="text-align:right;font-size:${Math.round(
            9 * footerScale
          )}px;color:#525252;">
            <div><strong>${
              spec.label
            }</strong> (${paperOrientation.toUpperCase()}) • <strong>Hal. ${
            p + 1
          } / ${pageCount}</strong></div>
            <div>${todayIndo}</div>
          </div>
        </div>`
        : "";

      const pageBreakStyle =
        p < pageCount - 1
          ? "page-break-after:always;break-after:page;"
          : "page-break-after:auto;break-after:auto;";

      sheetsHtml.push(`
        <div class="sheet" style="${pageBreakStyle}">
          ${buildOverlaysForOrigin(pageLeft)}
          ${footerHtml}
        </div>
      `);
    }

    const totalPdfPages = pageCount + (includeCoverPage ? 1 : 0);
    const labelSheetInfo = includeCoverPage
      ? `Cover + ${pageCount} Lembar (${totalPdfPages} Hal)`
      : `${pageCount} Lembar`;

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<title>Moodboard_${escapeHtml(project.name)}_${spec.label}</title>
<style>
  @page {
    size: ${paperWMm}mm ${paperHMm}mm;
    margin: 0;
  }
  * {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    box-sizing: border-box;
  }
  body {
    margin: 0;
    padding: 0;
    background: #e5e5e5;
    font-family: Arial, Helvetica, sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .toolbar-no-print {
    width: 100%;
    background: #171717;
    color: #ffffff;
    padding: 10px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    gap: 12px;
    position: sticky;
    top: 0;
    z-index: 100;
  }
  .toolbar-no-print button {
    background: #ffffff;
    color: #171717;
    border: none;
    padding: 7px 14px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 1px;
    cursor: pointer;
  }
  .sheet {
    position: relative;
    width: ${paperWMm}mm;
    height: ${paperHMm}mm;
    background: #ffffff;
    overflow: hidden;
    margin: 16px auto;
    box-shadow: 0 8px 30px rgba(0,0,0,0.2);
  }
  @media print {
    body { background: #ffffff; }
    .toolbar-no-print { display: none !important; }
    .sheet { margin: 0; box-shadow: none; }
  }
</style>
</head>
<body>
  <div class="toolbar-no-print">
    <div>
      <strong>Pratinjau PDF — ${labelSheetInfo} (${
        spec.label
      } ${paperOrientation.toUpperCase()} — ${paperWMm} × ${paperHMm} mm)</strong>
      — Pilih tujuan <em>Simpan sebagai PDF / Save as PDF</em> dan aktifkan <em>Background graphics</em>.
    </div>
    <button onclick="window.print()">Cetak / Simpan PDF</button>
  </div>
  ${sheetsHtml.join("")}
  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); }, 600);
    });
  </script>
</body>
</html>`;

    const win = window.open("", "_blank");
    if (!win) {
      alert("Izinkan pop-up browser agar pratinjau Export PDF bisa terbuka.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  // ============================================================================
  // TAMBAH ELEMEN KE WHITEBOARD
  // ============================================================================
  const handleAddSticky = async (colorId = "yellow") => {
    const pos = getViewportCenterWorld();
    try {
      const docRef = await addDoc(collection(db, "project_whiteboards"), {
        projectId: project.id,
        type: "sticky",
        x: snapVal(pos.x),
        y: snapVal(pos.y),
        width: 216,
        height: 168,
        color: colorId,
        content: "",
        authorName: senderName,
        authorEmail: (currentUser?.email || "").toLowerCase(),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setTool("select");
      setSelectedId(docRef.id);
    } catch (error) {
      console.error("Gagal menambah sticky note:", error);
    }
  };

  const handleAddText = async () => {
    const pos = getViewportCenterWorld();
    try {
      const docRef = await addDoc(collection(db, "project_whiteboards"), {
        projectId: project.id,
        type: "text",
        x: snapVal(pos.x),
        y: snapVal(pos.y),
        width: 264,
        height: 48,
        content: "Judul / Catatan",
        authorName: senderName,
        authorEmail: (currentUser?.email || "").toLowerCase(),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setTool("select");
      setSelectedId(docRef.id);
    } catch (error) {
      console.error("Gagal menambah teks:", error);
    }
  };

  const handleAddFrame = async () => {
    const pos = getViewportCenterWorld();
    try {
      const docRef = await addDoc(collection(db, "project_whiteboards"), {
        projectId: project.id,
        type: "frame",
        x: snapVal(pos.x - 96),
        y: snapVal(pos.y - 72),
        width: 504,
        height: 360,
        title: "Area Konsep / Moodboard",
        authorName: senderName,
        authorEmail: (currentUser?.email || "").toLowerCase(),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setTool("select");
      setSelectedId(docRef.id);
    } catch (error) {
      console.error("Gagal menambah frame:", error);
    }
  };

  const handleAddImageByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrlInput.trim()) return;
    const directUrl = convertDriveLink(imageUrlInput);
    const pos = getViewportCenterWorld();
    try {
      await saveImageToBoard(
        directUrl,
        imageCaptionInput.trim() || "Referensi / Gambar",
        pos
      );
      setImageUrlInput("");
      setImageCaptionInput("");
      setShowImageModal(false);
      showToast("Foto berhasil ditambahkan!");
    } catch (error) {
      console.error("Gagal menambah gambar:", error);
    }
  };

  const handleUpdateItemField = async (
    id: string,
    patch: Partial<BoardItem>
  ) => {
    try {
      await updateDoc(doc(db, "project_whiteboards", id), patch as any);
    } catch (error) {
      console.error("Gagal memperbarui item whiteboard:", error);
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, "project_whiteboards", id));
      if (selectedId === id) setSelectedId(null);
    } catch (error) {
      console.error("Gagal menghapus item whiteboard:", error);
    }
  };

  const handleClearAllStrokes = async () => {
    const strokes = items.filter((i) => i.type === "stroke");
    if (strokes.length === 0) return;
    if (
      !window.confirm(
        `Hapus semua ${strokes.length} coretan pena di papan proyek ini?`
      )
    )
      return;
    try {
      await Promise.all(
        strokes.map((s) => deleteDoc(doc(db, "project_whiteboards", s.id)))
      );
    } catch (error) {
      console.error("Gagal membersihkan coretan:", error);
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

  // ============================================================================
  // EVENT POINTER KANVAS (PAN, PEN, DRAG, RESIZE + SNAP GRID)
  // ============================================================================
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
      const pt = screenToWorld(e.clientX, e.clientY);
      setActiveStroke([pt]);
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
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      setPan({
        x: panStartRef.current.origX + dx,
        y: panStartRef.current.origY + dy,
      });
      return;
    }

    if (tool === "pen" && activeStroke) {
      const pt = screenToWorld(e.clientX, e.clientY);
      const last = activeStroke[activeStroke.length - 1];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 2.5) {
        setActiveStroke([...activeStroke, pt]);
      }
      return;
    }

    if (dragState) {
      const dx = (e.clientX - dragState.startClientX) / zoom;
      const dy = (e.clientY - dragState.startClientY) / zoom;
      setLocalOverrides((prev) => ({
        ...prev,
        [dragState.id]: {
          ...prev[dragState.id],
          x: snapVal(dragState.origX + dx),
          y: snapVal(dragState.origY + dy),
        },
      }));
      return;
    }

    if (resizeState) {
      const dx = (e.clientX - resizeState.startClientX) / zoom;
      const dy = (e.clientY - resizeState.startClientY) / zoom;
      setLocalOverrides((prev) => ({
        ...prev,
        [resizeState.id]: {
          ...prev[resizeState.id],
          width: Math.max(120, snapVal(resizeState.origW + dx)),
          height: Math.max(96, snapVal(resizeState.origH + dy)),
        },
      }));
    }
  };

  const handleCanvasPointerUp = async () => {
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
        } catch (error) {
          console.error("Gagal menyimpan coretan:", error);
        }
      }
    }

    if (dragState) {
      const id = dragState.id;
      const override = localOverrides[id];
      setDragState(null);
      if (
        override &&
        typeof override.x === "number" &&
        typeof override.y === "number"
      ) {
        await handleUpdateItemField(id, { x: override.x, y: override.y });
      }
      setLocalOverrides((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }

    if (resizeState) {
      const id = resizeState.id;
      const override = localOverrides[id];
      setResizeState(null);
      if (
        override &&
        typeof override.width === "number" &&
        typeof override.height === "number"
      ) {
        await handleUpdateItemField(id, {
          width: override.width,
          height: override.height,
        });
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
    (i) => i.type === "sticky" || i.type === "image" || i.type === "text"
  );
  const strokes = items.filter((i) => i.type === "stroke");

  const getMergedItem = (item: BoardItem): BoardItem =>
    localOverrides[item.id] ? { ...item, ...localOverrides[item.id] } : item;

  const isDrawingOrPanningMode = tool === "pen" || tool === "pan";

  const pageIndices: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageIndices.push(i);
  }

  const totalPdfSheets = pageCount + (includeCoverPage ? 1 : 0);
  const isDarkCover = coverTheme === "dark";

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-100 flex flex-col font-sans select-none"
      onDragOver={handleExternalDragOver}
      onDragLeave={handleExternalDragLeave}
      onDrop={handleExternalDrop}
    >
      {/* INPUT FILE TERSEMBUNYI UNTUK UPLOAD FOTO DARI GALERI PC */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) {
            void handleImageFiles(files);
          }
          e.target.value = "";
        }}
      />

      {/* HEADER ATAS + KONTROL COVER, KERTAS (A4-A1), MULTI-LEMBAR & EXPORT PDF */}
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

        {/* KONTROL COVER, GRID, KERTAS PDF, LEMBAR KERJA & ZOOM */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Toggle Cover Otomatis + Edit Cover */}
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
              title="Edit teks, tanggal & tema lembar Cover"
              className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-neutral-700 hover:bg-neutral-100 border-l border-neutral-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Edit2 size={12} /> Edit
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSnapToGrid(!snapToGrid)}
            title="Kunci posisi foto & catatan ke garis grid (24px)"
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
            title="Susun otomatis semua foto menjadi grid rapi di masing-masing lembar PDF"
            className="px-2.5 py-1.5 text-[10px] uppercase tracking-wider border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <LayoutGrid size={13} /> Rapikan Grid
          </button>

          <div className="h-5 w-px bg-neutral-200 mx-0.5 hidden sm:block" />

          {/* Pilihan Ukuran Kertas A4, A3, A2, A1, F4, 16:9 Slide */}
          <select
            value={paperSize}
            onChange={(e) =>
              handleChangePaperSize(e.target.value as PaperSizeId)
            }
            title="Ukuran Kertas PDF"
            className="px-2 py-1.5 text-[11px] border border-neutral-300 bg-neutral-50 text-neutral-800 focus:outline-none focus:border-neutral-900 cursor-pointer"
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
            title="Orientasi Kertas"
            className="px-2 py-1.5 text-[11px] border border-neutral-300 bg-neutral-50 text-neutral-800 focus:outline-none focus:border-neutral-900 cursor-pointer"
          >
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
          </select>

          {/* Kontrol Tambah / Kurangi Lembar Kerja PDF */}
          <div className="flex items-center border border-neutral-300 bg-white">
            <button
              type="button"
              onClick={handleRemoveLastPage}
              disabled={pageCount <= 1}
              title="Kurangi lembar kerja terakhir"
              className="px-1.5 py-1.5 hover:bg-neutral-100 text-neutral-700 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <Minus size={13} />
            </button>
            <span className="px-2 text-[11px] font-semibold text-neutral-800 whitespace-nowrap">
              {pageCount} Lbr
            </span>
            <button
              type="button"
              onClick={handleAddPage}
              title="Tambah lembar kerja PDF baru"
              className="px-1.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white cursor-pointer"
            >
              <Plus size={13} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPrintArea(!showPrintArea)}
            title="Tampilkan / Sembunyikan garis putus-putus batas PDF"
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

          {/* Kontrol Zoom */}
          <div className="flex items-center border border-neutral-200 bg-neutral-50 ml-0.5">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.1, Number((z - 0.1).toFixed(2))))
              }
              title="Zoom Out"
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
              title="Zoom In"
              className="p-1.5 hover:bg-neutral-200 text-neutral-700 cursor-pointer"
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              onClick={() => focusPage(activePageIndex)}
              title="Paskan Lembar Aktif ke Layar"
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
                Foto dari galeri PC atau website lain akan langsung masuk ke
                Whiteboard
              </p>
            </div>
          </div>
        )}

        {toastMsg && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 bg-neutral-900 text-white px-4 py-2 text-xs shadow-lg">
            {toastMsg}
          </div>
        )}

        {/* TOOLBAR KIRI ALA MIRO */}
        <div className="absolute left-3 md:left-4 top-4 z-30 bg-white border border-neutral-200 shadow-lg p-1.5 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setTool("select")}
            title="Pilih & Geser Item (Select)"
            className={`p-2.5 transition-all cursor-pointer flex items-center justify-center ${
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
            className={`p-2.5 transition-all cursor-pointer flex items-center justify-center ${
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
            title="Upload Foto dari Galeri PC (Bisa pilih banyak foto)"
            className="p-2.5 text-neutral-700 hover:bg-emerald-100 cursor-pointer flex items-center justify-center"
          >
            <Upload size={17} />
          </button>
          <button
            type="button"
            onClick={() => setShowImageModal(true)}
            title="Tempel Foto lewat Link Google Drive / URL"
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
            onClick={handleAddFrame}
            title="Tambah Frame / Area Zona"
            className="p-2.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer flex items-center justify-center"
          >
            <Square size={17} />
          </button>

          <div className="h-px bg-neutral-200 my-1" />

          <button
            type="button"
            onClick={() => setTool("pen")}
            title="Pena Coretan / Redline Revisi"
            className={`p-2.5 transition-all cursor-pointer flex items-center justify-center ${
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
            title="Hapus Coretan (Klik garis untuk menghapus)"
            className={`p-2.5 transition-all cursor-pointer flex items-center justify-center ${
              tool === "eraser"
                ? "bg-neutral-900 text-white"
                : "text-neutral-700 hover:bg-neutral-100"
            }`}
          >
            <Eraser size={17} />
          </button>
        </div>

        {/* SUB-TOOLBAR PENA (MUNCUL SAAT MODE PEN / ERASER) */}
        {(tool === "pen" || tool === "eraser") && (
          <div className="absolute left-16 md:left-20 top-4 z-30 bg-white border border-neutral-200 shadow-lg px-3 py-2 flex flex-wrap items-center gap-3">
            {tool === "pen" ? (
              <>
                <span className="text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
                  Warna Redline:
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
                  Klik langsung pada garis coretan untuk menghapusnya
                </span>
                {isPrincipal && strokes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllStrokes}
                    className="text-[10px] uppercase tracking-wider px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                  >
                    Hapus Semua Coretan ({strokes.length})
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* BAR BAWAH: TIPS, NAVIGATOR COVER + LEMBAR KERJA & TOGGLE KOP PDF */}
        <div className="absolute bottom-3 left-3 md:left-4 right-3 z-30 flex flex-wrap justify-between items-center gap-2 pointer-events-none">
          <div className="bg-white/95 backdrop-blur border border-neutral-200 px-3 py-1.5 text-[11px] text-neutral-600 pointer-events-auto shadow-sm hidden lg:block">
            {tool === "pen"
              ? "Mode Redline: Coret langsung di atas gambar atau papan"
              : tool === "eraser"
              ? "Mode Hapus: Klik coretan pena untuk menghapus"
              : "Tarik foto dari PC • Copy foto web lalu Ctrl+V • Klik foto lalu ikon Crop untuk memotong"}
          </div>

          {/* Navigator Lompat Cepat Cover & Antar Lembar Kerja */}
          <div className="bg-white/95 backdrop-blur border border-neutral-200 px-2 py-1 flex items-center gap-1 pointer-events-auto shadow-sm overflow-x-auto max-w-full">
            <span className="text-[10px] uppercase tracking-wider text-neutral-400 px-1.5">
              Halaman:
            </span>
            {includeCoverPage && (
              <button
                type="button"
                onClick={() => focusPage(-1)}
                className={`px-2.5 py-1 text-[10px] uppercase tracking-wider cursor-pointer transition-all inline-flex items-center gap-1 ${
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
                className={`px-2.5 py-1 text-[10px] uppercase tracking-wider cursor-pointer transition-all ${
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
              title="Tambah Lembar Kerja Baru"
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

        {/* VIEWPORT KANVAS INTERAKTIF */}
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
          {/* DUNIA KANVAS (PAN + ZOOM) */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "0 0",
            }}
            className="absolute top-0 left-0 w-0 h-0"
          >
            {/* LEMBAR COVER OTOMATIS (DI KIRI LEMBAR 1: x = -pageStride) */}
            {showPrintArea && includeCoverPage && (
              <div
                style={{
                  left: -pageStride,
                  top: 0,
                  width: paperW,
                  height: paperH,
                  backgroundColor: isDarkCover ? "#141414" : "#ffffff",
                  color: isDarkCover ? "#ffffff" : "#171717",
                  pointerEvents: "none",
                }}
                className="absolute border-2 border-dashed border-neutral-900 shadow-md z-0"
              >
                {/* Label di atas bingkai Cover */}
                <div
                  style={{
                    top: -Math.round(
                      28 * Math.min(1.6, spec.footerPx / 48)
                    ),
                  }}
                  className="absolute left-0 flex items-center gap-2 whitespace-nowrap"
                >
                  <span
                    style={{
                      fontSize: `${Math.round(
                        10 * Math.min(1.6, spec.footerPx / 48)
                      )}px`,
                    }}
                    className="bg-neutral-900 text-white font-semibold uppercase tracking-[0.16em] px-2.5 py-1"
                  >
                    COVER OTOMATIS — {spec.label}{" "}
                    {paperOrientation.toUpperCase()} ({paperWMm} × {paperHMm}{" "}
                    mm)
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    Klik &quot;Edit&quot; di sebelah tombol Cover untuk ubah
                    teks/tanggal/tema
                  </span>
                </div>

                {/* Desain Cover Moodboard Minimalis Atelier Duasisi */}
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
                        color: isDarkCover ? "#a3a3a3" : "#737373",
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
                        color: isDarkCover ? "#a3a3a3" : "#737373",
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
                        color: isDarkCover ? "#a3a3a3" : "#737373",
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
                        color: isDarkCover ? "#ffffff" : "#171717",
                      }}
                      className="uppercase tracking-[0.06em] font-bold break-words"
                    >
                      {displayCoverTitle}
                    </h1>
                    <div
                      style={{
                        width: `${Math.round(108 * coverScale)}px`,
                        height: "2px",
                        backgroundColor: isDarkCover ? "#ffffff" : "#171717",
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
                        color: isDarkCover ? "#a3a3a3" : "#737373",
                      }}
                      className="tracking-[0.24em] font-medium"
                    >
                      {displayCoverDate}
                    </p>
                  </div>

                  <div
                    style={{
                      borderTop: `1px solid ${
                        isDarkCover ? "#404040" : "#d4d4d4"
                      }`,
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
                        color: isDarkCover ? "#a3a3a3" : "#737373",
                      }}
                      className="uppercase tracking-[0.2em]"
                    >
                      PEKANBARU, RIAU — INDONESIA
                    </span>
                    <img
                      src={STUDIO_LOGO_URL}
                      alt="Atelier Duasisi Logo"
                      style={{
                        width: `${Math.max(44, Math.round(54 * coverScale))}px`,
                        height: `${Math.max(44, Math.round(54 * coverScale))}px`,
                      }}
                      className="rounded-full object-cover bg-white border border-neutral-300"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* GARIS PUTUS-PUTUS BATAS AREA EXPORT PDF (MULTI-LEMBAR 1..N) */}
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
                      {pIdx === 0 && (
                        <span className="text-[11px] text-neutral-500">
                          Area dalam garis putus-putus akan dicetak ke PDF
                        </span>
                      )}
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
                              width: Math.round(26 * footerScale),
                              height: Math.round(26 * footerScale),
                            }}
                            className="rounded-full object-cover border border-neutral-300"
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
                            {project.name}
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

            {/* LAYER 1: FRAME / ZONA AREA */}
            {frames.map((raw) => {
              const item = getMergedItem(raw);
              const isSelected = selectedId === item.id;
              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => {
                    if (isDrawingOrPanningMode) return;
                    e.stopPropagation();
                    setSelectedId(item.id);
                    setDragState({
                      id: item.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: item.x,
                      origY: item.y,
                    });
                  }}
                  style={{
                    left: item.x,
                    top: item.y,
                    width: item.width || 504,
                    height: item.height || 360,
                    pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                  }}
                  className={`absolute bg-white/70 border-2 transition-shadow z-[5] ${
                    isSelected
                      ? "border-neutral-900 shadow-md"
                      : "border-dashed border-neutral-300"
                  }`}
                >
                  <div className="flex justify-between items-center px-3 py-1.5 border-b border-neutral-200 bg-neutral-50/90 cursor-move">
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
                    {isSelected && (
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

                  {isSelected && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setResizeState({
                          id: item.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origW: item.width || 504,
                          origH: item.height || 360,
                        });
                      }}
                      className="absolute right-0 bottom-0 w-4 h-4 bg-neutral-900 cursor-nwse-resize"
                    />
                  )}
                </div>
              );
            })}

            {/* LAYER 2: STICKY NOTES, GAMBAR (DENGAN CROP) & TEKS */}
            {cards.map((raw) => {
              const item = getMergedItem(raw);
              const isSelected = selectedId === item.id;

              if (item.type === "sticky") {
                const palette =
                  STICKY_COLORS.find((c) => c.id === item.color) ||
                  STICKY_COLORS[0];
                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => {
                      if (isDrawingOrPanningMode) return;
                      e.stopPropagation();
                      setSelectedId(item.id);
                      setDragState({
                        id: item.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: item.x,
                        origY: item.y,
                      });
                    }}
                    style={{
                      left: item.x,
                      top: item.y,
                      width: item.width || 216,
                      height: item.height || 168,
                      backgroundColor: palette.bg,
                      borderColor: isSelected ? "#171717" : palette.border,
                      pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                    }}
                    className={`absolute border-2 shadow-md flex flex-col ${
                      isSelected ? "z-20 ring-2 ring-neutral-900/20" : "z-10"
                    }`}
                  >
                    <div className="flex justify-between items-center px-2.5 py-1.5 border-b border-black/10 cursor-move">
                      <span className="text-[10px] font-medium text-neutral-700 truncate">
                        {item.authorName || "Tim"}
                      </span>
                      <div className="flex items-center gap-1">
                        {isSelected &&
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
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => handleDeleteItem(item.id)}
                            className="text-neutral-600 hover:text-rose-700 ml-1 cursor-pointer"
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

                    {isSelected && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setResizeState({
                            id: item.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origW: item.width || 216,
                            origH: item.height || 168,
                          });
                        }}
                        className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-neutral-900 cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              }

              if (item.type === "image") {
                const cardW = item.width || 336;
                const cardH = item.height || 240;
                const crop = item.crop;
                const areaW = Math.max(40, cardW - 4);
                const areaH = Math.max(40, cardH - 30);
                const fitted =
                  crop && crop.w > 0 && crop.h > 0
                    ? computeFittedCropBox(areaW, areaH, crop.aspect || 1)
                    : null;

                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => {
                      if (isDrawingOrPanningMode) return;
                      e.stopPropagation();
                      setSelectedId(item.id);
                      setDragState({
                        id: item.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: item.x,
                        origY: item.y,
                      });
                    }}
                    style={{
                      left: item.x,
                      top: item.y,
                      width: cardW,
                      height: cardH,
                      pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                    }}
                    className={`absolute bg-white border-2 shadow-md flex flex-col overflow-hidden ${
                      isSelected
                        ? "border-neutral-900 z-20"
                        : "border-neutral-200 z-10"
                    }`}
                  >
                    <div className="flex justify-between items-center px-2.5 py-1 bg-neutral-50 border-b border-neutral-200 cursor-move shrink-0 gap-1">
                      <input
                        type="text"
                        defaultValue={item.title || "Referensi"}
                        onPointerDown={(e) => e.stopPropagation()}
                        onBlur={(e) =>
                          handleUpdateItemField(item.id, {
                            title: e.target.value,
                          })
                        }
                        className="text-[11px] font-medium text-neutral-800 bg-transparent focus:outline-none w-full"
                      />
                      {isSelected && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Crop / Potong Foto"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => setCropTargetItem(item)}
                            className="text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200 p-1 cursor-pointer"
                          >
                            <Crop size={13} />
                          </button>
                          <button
                            type="button"
                            title="Hapus Foto"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => handleDeleteItem(item.id)}
                            className="text-neutral-400 hover:text-rose-600 p-1 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 bg-neutral-100 overflow-hidden flex items-center justify-center">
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
                          className="w-full h-full object-contain pointer-events-none"
                        />
                      )}
                    </div>

                    {isSelected && (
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
                        className="absolute right-0 bottom-0 w-4 h-4 bg-neutral-900 cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  onPointerDown={(e) => {
                    if (isDrawingOrPanningMode) return;
                    e.stopPropagation();
                    setSelectedId(item.id);
                    setDragState({
                      id: item.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: item.x,
                      origY: item.y,
                    });
                  }}
                  style={{
                    left: item.x,
                    top: item.y,
                    minWidth: 180,
                    pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                  }}
                  className={`absolute px-2 py-1 border cursor-move ${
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

            {/* LAYER 3: CORETAN PENA / REDLINE */}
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

      {/* MODAL EDIT COVER OTOMATIS */}
      {showCoverModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
                <FileText size={16} /> Pengaturan Lembar Cover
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
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Teks Atas (Subtitle Cover)
                </label>
                <input
                  type="text"
                  value={coverSubtitle}
                  onChange={(e) => setCoverSubtitle(e.target.value)}
                  placeholder="MOOD IMAGES FOR"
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
                  placeholder={String(project?.name || "").toUpperCase()}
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
                    placeholder="01-12-2026"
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

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Tema Latar Cover
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCoverTheme("light")}
                    className={`p-2.5 border text-xs font-medium cursor-pointer ${
                      coverTheme === "light"
                        ? "border-neutral-900 bg-neutral-50 text-neutral-900 font-semibold ring-1 ring-neutral-900"
                        : "border-neutral-200 bg-white text-neutral-500"
                    }`}
                  >
                    Putih Minimalis
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverTheme("dark")}
                    className={`p-2.5 border text-xs font-medium cursor-pointer ${
                      coverTheme === "dark"
                        ? "border-neutral-900 bg-neutral-900 text-white font-semibold"
                        : "border-neutral-200 bg-neutral-800 text-neutral-300"
                    }`}
                  >
                    Hitam Elegan
                  </button>
                </div>
              </div>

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
                <p className="text-[10px] text-neutral-400 mt-1">
                  Atau tutup jendela ini lalu tarik langsung foto dari folder PC
                  / tekan Ctrl+V di papan.
                </p>
              </div>
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Judul / Keterangan Gambar
                </label>
                <input
                  type="text"
                  value={imageCaptionInput}
                  onChange={(e) => setImageCaptionInput(e.target.value)}
                  placeholder="Contoh: Referensi Fasad — Alternatif B"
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

      {/* MODAL CROP FOTO INTERAKTIF */}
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

// ============================================================================
// KOMPONEN MODAL CROP FOTO INTERAKTIF (NON-DESTRUKTIF & BEBAS CORS)
// ============================================================================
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
      ? {
          x: item.crop.x,
          y: item.crop.y,
          w: item.crop.w,
          h: item.crop.h,
        }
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
      const nextX = Math.max(0, Math.min(100 - w, x + dxPct));
      const nextY = Math.max(0, Math.min(100 - h, y + dyPct));
      setRect({ x: nextX, y: nextY, w, h });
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
    const imgRatio = natSize.w / natSize.h;
    const pctRatio = targetRatio / imgRatio;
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
      if (isFull) {
        const fullAspect = natSize.w / natSize.h;
        const cardW = item.width || 336;
        const nextH = Math.max(
          120,
          Math.min(520, Math.round(cardW / fullAspect) + 30)
        );
        await onSave(null, cardW, nextH);
      } else {
        const cropAspect =
          (natSize.w * rect.w) / Math.max(1, natSize.h * rect.h);
        const cardW = item.width || 336;
        const nextH = Math.max(
          120,
          Math.min(520, Math.round(cardW / cropAspect) + 30)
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
              mengatur posisi crop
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
          <button
            type="button"
            onClick={() => applyAspectPreset(1)}
            className="px-2.5 py-1 text-[11px] border border-neutral-300 hover:bg-neutral-100 cursor-pointer"
          >
            1:1 Kotak
          </button>
          <button
            type="button"
            onClick={() => applyAspectPreset(4 / 3)}
            className="px-2.5 py-1 text-[11px] border border-neutral-300 hover:bg-neutral-100 cursor-pointer"
          >
            4:3
          </button>
          <button
            type="button"
            onClick={() => applyAspectPreset(16 / 9)}
            className="px-2.5 py-1 text-[11px] border border-neutral-300 hover:bg-neutral-100 cursor-pointer"
          >
            16:9
          </button>
          <button
            type="button"
            onClick={() => applyAspectPreset(3 / 4)}
            className="px-2.5 py-1 text-[11px] border border-neutral-300 hover:bg-neutral-100 cursor-pointer"
          >
            3:4 Portrait
          </button>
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
                <div className="border-r border-b border-white/30" />
                <div className="border-r border-b border-white/30" />
                <div className="border-b border-white/30" />
                <div className="border-r border-b border-white/30" />
                <div className="border-r border-b border-white/30" />
                <div className="border-b border-white/30" />
                <div className="border-r border-white/30" />
                <div className="border-r border-white/30" />
                <div />
              </div>

              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setAction({
                    mode: "nw",
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: { ...rect },
                  });
                }}
                className="absolute -left-2 -top-2 w-4 h-4 bg-white border-2 border-neutral-900 cursor-nwse-resize"
              />
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setAction({
                    mode: "ne",
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: { ...rect },
                  });
                }}
                className="absolute -right-2 -top-2 w-4 h-4 bg-white border-2 border-neutral-900 cursor-nesw-resize"
              />
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setAction({
                    mode: "sw",
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: { ...rect },
                  });
                }}
                className="absolute -left-2 -bottom-2 w-4 h-4 bg-white border-2 border-neutral-900 cursor-nesw-resize"
              />
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setAction({
                    mode: "se",
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: { ...rect },
                  });
                }}
                className="absolute -right-2 -bottom-2 w-4 h-4 bg-white border-2 border-neutral-900 cursor-nwse-resize"
              />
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
