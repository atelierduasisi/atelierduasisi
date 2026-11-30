import React, { useState, useEffect, useRef } from "react";
import {
  MousePointer,
  Move,
  Pencil,
  Eraser,
  StickyNote,
  Image as ImageIcon,
  Type,
  Square,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
  X,
  Plus,
} from "lucide-react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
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

interface Point {
  x: number;
  y: number;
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
  authorName?: string;
  authorEmail?: string;
  createdAtMs?: number;
}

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

// Otomatis ubah link Google Drive mentah menjadi link gambar langsung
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

export default function ProjectWhiteboard({
  project,
  currentUser,
  senderName,
  isPrincipal,
  onClose,
}: ProjectWhiteboardProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [items, setItems] = useState<BoardItem[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);

  // Navigasi Kanvas (Pan & Zoom)
  const [pan, setPan] = useState<Point>({ x: 80, y: 80 });
  const [zoom, setZoom] = useState<number>(1);
  const [tool, setTool] = useState<ToolType>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Pengaturan Pen / Redline
  const [penColor, setPenColor] = useState("#dc2626");
  const [penWidth, setPenWidth] = useState(3);
  const [activeStroke, setActiveStroke] = useState<Point[] | null>(null);

  // Modal Tambah Gambar
  const [showImageModal, setShowImageModal] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [imageCaptionInput, setImageCaptionInput] = useState("");

  // State Interaksi Halus (Tanpa lag Firestore saat drag/resize)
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

  // ============================================================================
  // SINKRONISASI REAL-TIME FIRESTORE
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

  // Konversi koordinat layar ke koordinat kanvas
  const screenToWorld = (clientX: number, clientY: number): Point => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  // Titik tengah layar saat ini untuk menempatkan item baru
  const getViewportCenterWorld = (): Point => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: 150, y: 150 };
    const jitter = Math.floor(Math.random() * 40) - 20;
    return {
      x: (rect.width / 2 - pan.x) / zoom - 100 + jitter,
      y: (rect.height / 2 - pan.y) / zoom - 80 + jitter,
    };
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
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        width: 220,
        height: 180,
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
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        width: 260,
        height: 60,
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
        x: Math.round(pos.x - 120),
        y: Math.round(pos.y - 80),
        width: 520,
        height: 380,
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

  const handleAddImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrlInput.trim()) return;
    const directUrl = convertDriveLink(imageUrlInput);
    const pos = getViewportCenterWorld();
    try {
      const docRef = await addDoc(collection(db, "project_whiteboards"), {
        projectId: project.id,
        type: "image",
        x: Math.round(pos.x - 40),
        y: Math.round(pos.y - 40),
        width: 340,
        height: 250,
        content: directUrl,
        title: imageCaptionInput.trim() || "Referensi / Gambar",
        authorName: senderName,
        authorEmail: (currentUser?.email || "").toLowerCase(),
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setImageUrlInput("");
      setImageCaptionInput("");
      setShowImageModal(false);
      setTool("select");
      setSelectedId(docRef.id);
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

  // ============================================================================
  // EVENT POINTER KANVAS (PAN, PEN, DRAG, RESIZE)
  // ============================================================================
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Klik tengah mouse atau mode Pan -> geser kanvas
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

    // Mode Pen -> mulai coretan baru
    if (tool === "pen") {
      e.preventDefault();
      const pt = screenToWorld(e.clientX, e.clientY);
      setActiveStroke([pt]);
      return;
    }

    // Mode Select di area kosong -> lepas pilihan & geser kanvas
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
    // 1. Panning kanvas
    if (isPanning && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      setPan({
        x: panStartRef.current.origX + dx,
        y: panStartRef.current.origY + dy,
      });
      return;
    }

    // 2. Menggambar freehand
    if (tool === "pen" && activeStroke) {
      const pt = screenToWorld(e.clientX, e.clientY);
      const last = activeStroke[activeStroke.length - 1];
      const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
      if (dist > 2.5) {
        setActiveStroke([...activeStroke, pt]);
      }
      return;
    }

    // 3. Menggeser item
    if (dragState) {
      const dx = (e.clientX - dragState.startClientX) / zoom;
      const dy = (e.clientY - dragState.startClientY) / zoom;
      setLocalOverrides((prev) => ({
        ...prev,
        [dragState.id]: {
          ...prev[dragState.id],
          x: Math.round(dragState.origX + dx),
          y: Math.round(dragState.origY + dy),
        },
      }));
      return;
    }

    // 4. Mengubah ukuran item
    if (resizeState) {
      const dx = (e.clientX - resizeState.startClientX) / zoom;
      const dy = (e.clientY - resizeState.startClientY) / zoom;
      setLocalOverrides((prev) => ({
        ...prev,
        [resizeState.id]: {
          ...prev[resizeState.id],
          width: Math.max(120, Math.round(resizeState.origW + dx)),
          height: Math.max(80, Math.round(resizeState.origH + dy)),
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

  // Zoom menggunakan scroll mouse
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoom((prev) =>
        Math.min(2.5, Math.max(0.25, Number((prev * factor).toFixed(2))))
      );
    }
  };

  const resetView = () => {
    setPan({ x: 80, y: 80 });
    setZoom(1);
  };

  // Pisahkan layer agar susunan rapi: Frame (bawah) -> Konten (tengah) -> Coretan (atas)
  const frames = items.filter((i) => i.type === "frame");
  const cards = items.filter(
    (i) => i.type === "sticky" || i.type === "image" || i.type === "text"
  );
  const strokes = items.filter((i) => i.type === "stroke");

  const getMergedItem = (item: BoardItem): BoardItem =>
    localOverrides[item.id] ? { ...item, ...localOverrides[item.id] } : item;

  const isDrawingOrPanningMode = tool === "pen" || tool === "pan";

  return (
    <div className="fixed inset-0 z-50 bg-neutral-100 flex flex-col font-sans select-none">
      {/* HEADER ATAS */}
      <div className="bg-white border-b border-neutral-200 px-4 md:px-6 py-3 flex flex-wrap justify-between items-center gap-3 z-30 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                Studio Whiteboard
              </span>
              <span className="text-[10px] px-1.5 py-0.5 bg-neutral-100 border border-neutral-200 text-neutral-600">
                {project.status} ({project.progress}%)
              </span>
            </div>
            <h3 className="text-sm md:text-base font-semibold text-neutral-900">
              {project.name}
            </h3>
          </div>
        </div>

        {/* KONTROL ZOOM & TUTUP */}
        <div className="flex items-center gap-2">
          <div className="flex items-center border border-neutral-200 bg-neutral-50">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))
              }
              title="Zoom Out"
              className="p-1.5 hover:bg-neutral-200 text-neutral-700 cursor-pointer"
            >
              <ZoomOut size={15} />
            </button>
            <span className="px-2 text-xs font-mono text-neutral-700 min-w-[48px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))
              }
              title="Zoom In"
              className="p-1.5 hover:bg-neutral-200 text-neutral-700 cursor-pointer"
            >
              <ZoomIn size={15} />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Reset Posisi Kanvas"
              className="p-1.5 border-l border-neutral-200 hover:bg-neutral-200 text-neutral-700 cursor-pointer"
            >
              <Maximize2 size={14} />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="bg-neutral-900 hover:bg-neutral-800 text-white px-3.5 py-1.5 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <X size={15} /> Tutup
          </button>
        </div>
      </div>

      {/* AREA KANVAS UTAMA */}
      <div className="relative flex-1 overflow-hidden">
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
            onClick={() => handleAddSticky("yellow")}
            title="Tambah Sticky Note"
            className="p-2.5 text-neutral-700 hover:bg-amber-100 cursor-pointer flex items-center justify-center"
          >
            <StickyNote size={17} />
          </button>
          <button
            type="button"
            onClick={() => setShowImageModal(true)}
            title="Tempel Gambar / Denah / Render (Link Drive)"
            className="p-2.5 text-neutral-700 hover:bg-neutral-100 cursor-pointer flex items-center justify-center"
          >
            <ImageIcon size={17} />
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

        {/* INFO SINGKAT POJOK BAWAH */}
        <div className="absolute bottom-3 left-3 md:left-4 z-30 bg-white/90 backdrop-blur border border-neutral-200 px-3 py-1.5 text-[11px] text-neutral-500 hidden sm:block">
          {tool === "pen"
            ? "Mode Redline: Coret langsung di atas gambar atau papan"
            : tool === "eraser"
            ? "Mode Hapus: Klik coretan pena untuk menghapus"
            : tool === "pan"
            ? "Mode Geser: Tarik papan untuk berpindah area"
            : "Klik & tarik item untuk memindahkan • Tarik area kosong untuk geser papan • Scroll untuk zoom"}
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
            backgroundColor: "#f7f7f6",
            backgroundImage:
              "radial-gradient(#d4d4d4 1.25px, transparent 1.25px)",
            backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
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
                    width: item.width || 520,
                    height: item.height || 380,
                    pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                  }}
                  className={`absolute bg-white/70 border-2 transition-shadow ${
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

                  {/* Resize Handle */}
                  {isSelected && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setResizeState({
                          id: item.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origW: item.width || 520,
                          origH: item.height || 380,
                        });
                      }}
                      className="absolute right-0 bottom-0 w-4 h-4 bg-neutral-900 cursor-nwse-resize"
                    />
                  )}
                </div>
              );
            })}

            {/* LAYER 2: STICKY NOTES, GAMBAR & TEKS */}
            {cards.map((raw) => {
              const item = getMergedItem(raw);
              const isSelected = selectedId === item.id;

              // A. STICKY NOTE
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
                      width: item.width || 220,
                      height: item.height || 180,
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
                            origW: item.width || 220,
                            origH: item.height || 180,
                          });
                        }}
                        className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-neutral-900 cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              }

              // B. PIN GAMBAR / DENAH / RENDER
              if (item.type === "image") {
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
                      width: item.width || 340,
                      height: item.height || 250,
                      pointerEvents: isDrawingOrPanningMode ? "none" : "auto",
                    }}
                    className={`absolute bg-white border-2 shadow-md flex flex-col overflow-hidden ${
                      isSelected
                        ? "border-neutral-900 z-20"
                        : "border-neutral-200 z-10"
                    }`}
                  >
                    <div className="flex justify-between items-center px-2.5 py-1 bg-neutral-50 border-b border-neutral-200 cursor-move shrink-0">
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
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => handleDeleteItem(item.id)}
                          className="text-neutral-400 hover:text-rose-600 p-0.5 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    <div className="flex-1 bg-neutral-100 overflow-hidden flex items-center justify-center">
                      <img
                        src={item.content}
                        alt={item.title || "Whiteboard"}
                        draggable={false}
                        className="w-full h-full object-contain pointer-events-none"
                      />
                    </div>
                    {isSelected && (
                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setResizeState({
                            id: item.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origW: item.width || 340,
                            origH: item.height || 250,
                          });
                        }}
                        className="absolute right-0 bottom-0 w-4 h-4 bg-neutral-900 cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              }

              // C. TEKS BEBAS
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

            {/* LAYER 3: CORETAN PENA / REDLINE (DI ATAS GAMBAR & CATATAN) */}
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

      {/* MODAL TEMPEL GAMBAR / DENAH */}
      {showImageModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900">
                Pin Gambar / Denah ke Whiteboard
              </h4>
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddImage} className="space-y-4">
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
                  Pastikan file di Google Drive sudah diset "Siapa saja yang
                  memiliki link (Pelihat)".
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
                  placeholder="Contoh: Denah Lantai 1 — Alternatif B"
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
    </div>
  );
}
