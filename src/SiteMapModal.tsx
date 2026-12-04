import React, { useState, useEffect, useRef } from "react";
import {
  Map as MapIcon,
  Search,
  ZoomIn,
  ZoomOut,
  X,
  Check,
  Crosshair,
  Loader2,
} from "lucide-react";

type MapStyleId = "satellite" | "minimal_bw" | "street";

interface SiteMapModalProps {
  onInsertMap: (dataUrl: string, title: string) => Promise<void>;
  onClose: () => void;
}

function lonToTileX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * Math.pow(2, zoom);
}

function latToTileY(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
    Math.pow(2, zoom)
  );
}

function tileXToLon(x: number, zoom: number): number {
  return (x / Math.pow(2, zoom)) * 360 - 180;
}

function tileYToLat(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function getTileUrl(style: MapStyleId, z: number, x: number, y: number): string {
  if (style === "satellite") {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  if (style === "minimal_bw") {
    return `https://a.basemaps.cartocdn.com/light_all/${z}/${x}/${y}.png`;
  }
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

// Parse link Google Maps atau koordinat mentah (lat, lng)
function parseLocationInput(
  raw: string
): { lat: number; lng: number; zoom?: number } | null {
  const text = (raw || "").trim();
  if (!text) return null;

  // Format Google Maps: @0.5070677,101.4477793,18z
  const atMatch = text.match(/@(-?\d+\.\d+),(-?\d+\.\d+)(?:,(\d+(?:\.\d+)?)z)?/);
  if (atMatch) {
    return {
      lat: parseFloat(atMatch[1]),
      lng: parseFloat(atMatch[2]),
      zoom: atMatch[3] ? Math.round(parseFloat(atMatch[3])) : undefined,
    };
  }

  // Format Google Maps embed/place: !3d0.5070!4d101.4477
  const bangMatch = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bangMatch) {
    return {
      lat: parseFloat(bangMatch[1]),
      lng: parseFloat(bangMatch[2]),
    };
  }

  // Format query ?q=0.5070,101.4477 atau koordinat langsung
  const coordMatch = text.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
  if (coordMatch) {
    return {
      lat: parseFloat(coordMatch[1]),
      lng: parseFloat(coordMatch[2]),
    };
  }

  return null;
}

export default function SiteMapModal({
  onInsertMap,
  onClose,
}: SiteMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Default: Kota Pekanbaru
  const [lat, setLat] = useState<number>(0.5071);
  const [lng, setLng] = useState<number>(101.4478);
  const [zoom, setZoom] = useState<number>(18);
  const [mapStyle, setMapStyle] = useState<MapStyleId>("satellite");

  const [searchInput, setSearchInput] = useState<string>("");
  const [searching, setSearching] = useState<boolean>(false);
  const [loadingTiles, setLoadingTiles] = useState<boolean>(false);
  const [inserting, setInserting] = useState<boolean>(false);
  const [locationLabel, setLocationLabel] = useState<string>(
    "Pekanbaru, Riau"
  );

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origLat: number;
    origLng: number;
  } | null>(null);

  const CANVAS_W = 960;
  const CANVAS_H = 640;

  // Render tiles ke canvas secara real-time
  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setLoadingTiles(true);
    ctx.fillStyle = mapStyle === "satellite" ? "#1f2937" : "#f5f5f4";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const centerTileX = lonToTileX(lng, zoom);
    const centerTileY = latToTileY(lat, zoom);
    const tileSize = 256;

    const minTileX = Math.floor(centerTileX - CANVAS_W / 2 / tileSize) - 1;
    const maxTileX = Math.floor(centerTileX + CANVAS_W / 2 / tileSize) + 1;
    const minTileY = Math.floor(centerTileY - CANVAS_H / 2 / tileSize) - 1;
    const maxTileY = Math.floor(centerTileY + CANVAS_H / 2 / tileSize) + 1;

    const maxIndex = Math.pow(2, zoom) - 1;
    const tasks: Promise<void>[] = [];

    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        if (ty < 0 || ty > maxIndex) continue;
        const wrappedX = ((tx % (maxIndex + 1)) + (maxIndex + 1)) % (maxIndex + 1);
        const drawX = Math.round(CANVAS_W / 2 + (tx - centerTileX) * tileSize);
        const drawY = Math.round(CANVAS_H / 2 + (ty - centerTileY) * tileSize);

        const p = new Promise<void>((resolve) => {
          const img = new window.Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            if (!cancelled) {
              ctx.drawImage(img, drawX, drawY, tileSize, tileSize);
            }
            resolve();
          };
          img.onerror = () => resolve();
          img.src = getTileUrl(mapStyle, zoom, wrappedX, ty);
        });
        tasks.push(p);
      }
    }

    void Promise.all(tasks).then(() => {
      if (!cancelled) setLoadingTiles(false);
    });

    return () => {
      cancelled = true;
    };
  }, [lat, lng, zoom, mapStyle]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    if (!raw) return;

    // 1. Cek apakah input berupa Link Google Maps atau Koordinat langsung
    const parsed = parseLocationInput(raw);
    if (parsed) {
      setLat(parsed.lat);
      setLng(parsed.lng);
      if (parsed.zoom) setZoom(Math.min(19, Math.max(13, parsed.zoom)));
      setLocationLabel(`${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`);
      return;
    }

    // 2. Jika berupa nama jalan/tempat, cari via Nominatim OpenStreetMap
    try {
      setSearching(true);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          raw
        )}`
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const first = data[0];
        setLat(parseFloat(first.lat));
        setLng(parseFloat(first.lon));
        setZoom(18);
        setLocationLabel(String(first.display_name || raw).slice(0, 60));
      } else {
        alert(
          "Lokasi tidak ditemukan. Coba ketik nama jalan + kota, atau salin link Google Maps langsung."
        );
      }
    } catch (err) {
      console.error("Gagal mencari lokasi:", err);
      alert("Gagal mencari lokasi. Coba tempel koordinat atau link Google Maps.");
    } finally {
      setSearching(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origLat: lat,
      origLng: lng,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || !dragRef.current.active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / Math.max(1, rect.width);
    const scaleY = CANVAS_H / Math.max(1, rect.height);

    const dxPx = (e.clientX - dragRef.current.startX) * scaleX;
    const dyPx = (e.clientY - dragRef.current.startY) * scaleY;

    const origTileX = lonToTileX(dragRef.current.origLng, zoom);
    const origTileY = latToTileY(dragRef.current.origLat, zoom);

    const nextLon = tileXToLon(origTileX - dxPx / 256, zoom);
    const nextLat = tileYToLat(origTileY - dyPx / 256, zoom);

    setLat(nextLat);
    setLng(nextLon);
  };

  const handlePointerUp = () => {
    if (dragRef.current) dragRef.current.active = false;
  };

  const handleInsertToBoard = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      setInserting(true);
      let dataUrl = canvas.toDataURL("image/jpeg", 0.88);
      if (dataUrl.length > 720000) {
        dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      }
      const styleLabel =
        mapStyle === "satellite"
          ? "Satelit"
          : mapStyle === "minimal_bw"
          ? "Peta B&W"
          : "Peta Jalan";
      await onInsertMap(dataUrl, `${styleLabel} — ${locationLabel}`);
      onClose();
    } catch (err) {
      console.error("Gagal export peta ke whiteboard:", err);
      alert("Gagal menempel peta ke whiteboard. Coba lagi.");
    } finally {
      setInserting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 md:p-6 select-none">
      <div className="bg-white border border-neutral-200 w-full max-w-4xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        {/* HEADER */}
        <div className="px-5 py-3.5 border-b border-neutral-200 bg-neutral-50 flex justify-between items-center shrink-0">
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
              <MapIcon size={16} /> Ambil Citra Peta &amp; Satelit (Site Analysis)
            </h4>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Tempel link Google Maps, koordinat, atau ketik nama lokasi — geser
              peta lalu tempel ke Whiteboard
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

        {/* BAR PENCARIAN & MODE PETA */}
        <div className="px-5 py-3 border-b border-neutral-200 bg-white flex flex-col md:flex-row gap-2.5 shrink-0">
          <form onSubmit={handleSearch} className="flex-1 flex gap-2">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tempel link Google Maps, koordinat (0.5071, 101.4478), atau alamat..."
              className="flex-1 px-3 py-2 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900 select-text"
            />
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] uppercase tracking-wider font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {searching ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Search size={13} />
              )}
              Cari
            </button>
          </form>

          <div className="flex items-center gap-1 shrink-0">
            {[
              { id: "satellite" as MapStyleId, label: "Satelit HD" },
              { id: "minimal_bw" as MapStyleId, label: "Minimalis B&W" },
              { id: "street" as MapStyleId, label: "Peta Jalan" },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setMapStyle(st.id)}
                className={`px-2.5 py-2 text-[10px] uppercase tracking-wider border cursor-pointer ${
                  mapStyle === st.id
                    ? "bg-neutral-900 text-white border-neutral-900 font-semibold"
                    : "bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* AREA KANVAS PETA INTERAKTIF */}
        <div className="relative flex-1 bg-neutral-900 flex items-center justify-center overflow-hidden p-3">
          <div className="relative max-w-full max-h-full">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="max-w-full max-h-[58vh] w-auto h-auto border border-neutral-700 cursor-grab active:cursor-grabbing block"
            />

            {/* Penanda titik tengah (hanya panduan di pratinjau, tidak ikut tercetak) */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <Crosshair
                size={24}
                className="text-rose-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
              />
            </div>

            {loadingTiles && (
              <div className="absolute top-3 left-3 bg-neutral-900/85 text-white px-2.5 py-1 text-[10px] uppercase tracking-wider inline-flex items-center gap-1.5">
                <Loader2 size={12} className="animate-spin" /> Memuat citra peta...
              </div>
            )}

            {/* Kontrol Zoom Peta */}
            <div className="absolute top-3 right-3 bg-white border border-neutral-300 shadow-md flex flex-col">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(19, z + 1))}
                title="Perbesar (Zoom In)"
                className="p-2 hover:bg-neutral-100 text-neutral-800 border-b border-neutral-200 cursor-pointer"
              >
                <ZoomIn size={16} />
              </button>
              <span className="text-[10px] font-mono text-center py-1 text-neutral-600">
                Z{zoom}
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(13, z - 1))}
                title="Perkecil (Zoom Out)"
                className="p-2 hover:bg-neutral-100 text-neutral-800 border-t border-neutral-200 cursor-pointer"
              >
                <ZoomOut size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <div className="px-5 py-3.5 border-t border-neutral-200 bg-white flex flex-wrap justify-between items-center gap-2 shrink-0">
          <div className="text-[11px] text-neutral-500">
            Koordinat:{" "}
            <strong className="text-neutral-800 font-mono">
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </strong>{" "}
            • Otomatis terkunci (Lock) di layer paling bawah
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={inserting || loadingTiles}
              onClick={handleInsertToBoard}
              className="px-5 py-2 text-xs uppercase tracking-wider bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check size={14} />
              {inserting ? "Menempel..." : "Tempel Peta ke Whiteboard"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
