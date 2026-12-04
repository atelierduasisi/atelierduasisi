import React, { useState } from "react";
import { Compass, X } from "lucide-react";

export type ArchSymbolId =
  // Analisa Site (Rayon.design style)
  | "sunpath_arc"
  | "wind_arrow"
  | "noise_wave"
  | "view_cone"
  | "site_pin"
  | "access_arrow"
  | "tree_plan"
  | "legend_box"
  // Gambar Kerja & LayOut
  | "drawing_title"
  | "elevation_marker"
  | "section_callout"
  | "section_line_cut"
  | "room_tag"
  | "dimension_line"
  | "grid_bubble"
  | "north_arrow"
  | "centerline"
  | "break_line"
  | "interior_elev"
  | "tag_pill"
  | "tag_square"
  | "tag_diamond"
  | "tag_hexagon"
  | "tag_triangle"
  // Kompatibilitas simbol lama
  | "view_arrow"
  | "flow_arrow"
  | "elevation_tag"
  | "section_cut"
  | "detail_callout"
  | "grid_axis";

export interface ArchSymbolDef {
  id: ArchSymbolId;
  label: string;
  category:
    | "Analisa Site"
    | "Judul & Grid"
    | "Elevasi & Potongan"
    | "Dimensi & Ruang"
    | "Keynote Tag";
  defaultW: number;
  defaultH: number;
  defaultText: string;
  defaultText2?: string;
  defaultText3?: string;
  text1Label?: string;
  text2Label?: string;
  text3Label?: string;
  showInPicker?: boolean;
}

export const ARCH_SYMBOL_DEFS: ArchSymbolDef[] = [
  // ==========================================
  // KATEGORI BARU: ANALISA SITE
  // ==========================================
  {
    id: "sunpath_arc",
    label: "Sunpath Arc (Lintasan Matahari)",
    category: "Analisa Site",
    defaultW: 220,
    defaultH: 112,
    defaultText: "08:00",
    defaultText2: "12:00",
    defaultText3: "16:00",
    text1Label: "Jam Pagi (Timur)",
    text2Label: "Jam Siang",
    text3Label: "Jam Sore (Barat)",
    showInPicker: true,
  },
  {
    id: "wind_arrow",
    label: "Wind Direction (Arah Angin)",
    category: "Analisa Site",
    defaultW: 168,
    defaultH: 76,
    defaultText: "ANGIN DOMINAN",
    text1Label: "Label Angin",
    showInPicker: true,
  },
  {
    id: "noise_wave",
    label: "Noise / Kebisingan",
    category: "Analisa Site",
    defaultW: 120,
    defaultH: 88,
    defaultText: "NOISE",
    text1Label: "Sumber Bising",
    showInPicker: true,
  },
  {
    id: "view_cone",
    label: "View / Sightline Cone",
    category: "Analisa Site",
    defaultW: 168,
    defaultH: 112,
    defaultText: "GOOD VIEW",
    text1Label: "Keterangan View",
    showInPicker: true,
  },
  {
    id: "site_pin",
    label: "Site Pin / Titik Lokasi",
    category: "Analisa Site",
    defaultW: 120,
    defaultH: 96,
    defaultText: "SITE",
    text1Label: "Nama Lokasi",
    showInPicker: true,
  },
  {
    id: "access_arrow",
    label: "Akses Utama / Sirkulasi",
    category: "Analisa Site",
    defaultW: 168,
    defaultH: 64,
    defaultText: "MAIN ACCESS",
    text1Label: "Label Akses",
    showInPicker: true,
  },
  {
    id: "tree_plan",
    label: "Vegetasi / Pohon (Denah)",
    category: "Analisa Site",
    defaultW: 80,
    defaultH: 80,
    defaultText: "",
    showInPicker: true,
  },
  {
    id: "legend_box",
    label: "Blok Legenda (3 Baris)",
    category: "Analisa Site",
    defaultW: 216,
    defaultH: 112,
    defaultText: "Batas Tapak",
    defaultText2: "Akses Utama",
    defaultText3: "Area Hijau / RTH",
    text1Label: "Legenda 1 (Merah)",
    text2Label: "Legenda 2 (Biru)",
    text3Label: "Legenda 3 (Hijau)",
    showInPicker: true,
  },

  // ==========================================
  // JUDUL & GRID
  // ==========================================
  {
    id: "drawing_title",
    label: "Drawing Title + Scale",
    category: "Judul & Grid",
    defaultW: 264,
    defaultH: 64,
    defaultText: "DRAWING TITLE",
    defaultText2: "SCALE 1 : 100",
    defaultText3: "1",
    text1Label: "Judul Gambar",
    text2Label: "Skala",
    text3Label: "Nomor",
    showInPicker: true,
  },
  {
    id: "grid_bubble",
    label: "Grid / As Bubble",
    category: "Judul & Grid",
    defaultW: 64,
    defaultH: 88,
    defaultText: "A",
    text1Label: "Kode As",
    showInPicker: true,
  },
  {
    id: "north_arrow",
    label: "North Arrow (Utara)",
    category: "Judul & Grid",
    defaultW: 72,
    defaultH: 88,
    defaultText: "NORTH",
    text1Label: "Label",
    showInPicker: true,
  },
  {
    id: "centerline",
    label: "Centerline (CL)",
    category: "Judul & Grid",
    defaultW: 56,
    defaultH: 56,
    defaultText: "CL",
    showInPicker: true,
  },

  // ==========================================
  // ELEVASI & POTONGAN
  // ==========================================
  {
    id: "elevation_marker",
    label: "Elevation / Peil Datum",
    category: "Elevasi & Potongan",
    defaultW: 192,
    defaultH: 64,
    defaultText: "LT. 01",
    defaultText2: "EL. ±0.00",
    text1Label: "Nama Level",
    text2Label: "Elevasi",
    showInPicker: true,
  },
  {
    id: "section_callout",
    label: "Section / View Callout",
    category: "Elevasi & Potongan",
    defaultW: 88,
    defaultH: 96,
    defaultText: "22",
    defaultText2: "A800",
    text1Label: "No. Detail",
    text2Label: "Kode Lembar",
    showInPicker: true,
  },
  {
    id: "section_line_cut",
    label: "Section Cut + Garis",
    category: "Elevasi & Potongan",
    defaultW: 192,
    defaultH: 88,
    defaultText: "A",
    defaultText2: "A101",
    text1Label: "Kode Potongan",
    text2Label: "Kode Lembar",
    showInPicker: true,
  },
  {
    id: "interior_elev",
    label: "Interior Elevation",
    category: "Elevasi & Potongan",
    defaultW: 64,
    defaultH: 72,
    defaultText: "1",
    text1Label: "Nomor",
    showInPicker: true,
  },
  {
    id: "break_line",
    label: "Break Line (Garis Putus)",
    category: "Elevasi & Potongan",
    defaultW: 48,
    defaultH: 144,
    defaultText: "",
    showInPicker: true,
  },

  // ==========================================
  // DIMENSI & RUANG
  // ==========================================
  {
    id: "dimension_line",
    label: "Dimension Line (Ukuran)",
    category: "Dimensi & Ruang",
    defaultW: 168,
    defaultH: 48,
    defaultText: "3.00 m",
    text1Label: "Ukuran",
    showInPicker: true,
  },
  {
    id: "room_tag",
    label: "Room Name & Number",
    category: "Dimensi & Ruang",
    defaultW: 136,
    defaultH: 72,
    defaultText: "ROOM NAME",
    defaultText2: "01 • 18 m²",
    text1Label: "Nama Ruang",
    text2Label: "Kode / Luas",
    showInPicker: true,
  },
  {
    id: "flow_arrow",
    label: "Panah Arah / Sirkulasi",
    category: "Dimensi & Ruang",
    defaultW: 144,
    defaultH: 56,
    defaultText: "AKSES",
    text1Label: "Label Arah",
    showInPicker: true,
  },

  // ==========================================
  // KEYNOTE TAG
  // ==========================================
  {
    id: "tag_pill",
    label: "Keynote Pill (Kapsul)",
    category: "Keynote Tag",
    defaultW: 96,
    defaultH: 40,
    defaultText: "01234A",
    text1Label: "Kode",
    showInPicker: true,
  },
  {
    id: "tag_square",
    label: "Tag Kotak",
    category: "Keynote Tag",
    defaultW: 52,
    defaultH: 52,
    defaultText: "22",
    text1Label: "Kode",
    showInPicker: true,
  },
  {
    id: "tag_diamond",
    label: "Tag Diamond",
    category: "Keynote Tag",
    defaultW: 60,
    defaultH: 60,
    defaultText: "22",
    text1Label: "Kode",
    showInPicker: true,
  },
  {
    id: "tag_hexagon",
    label: "Tag Hexagon",
    category: "Keynote Tag",
    defaultW: 60,
    defaultH: 56,
    defaultText: "22",
    text1Label: "Kode",
    showInPicker: true,
  },
  {
    id: "tag_triangle",
    label: "Tag Segitiga",
    category: "Keynote Tag",
    defaultW: 60,
    defaultH: 56,
    defaultText: "22",
    text1Label: "Kode",
    showInPicker: true,
  },

  // Kompatibilitas simbol lama
  {
    id: "view_arrow",
    label: "Arah Pandang",
    category: "Dimensi & Ruang",
    defaultW: 120,
    defaultH: 72,
    defaultText: "VIEW 01",
    text1Label: "Label",
    showInPicker: false,
  },
  {
    id: "elevation_tag",
    label: "Peil Lantai",
    category: "Elevasi & Potongan",
    defaultW: 120,
    defaultH: 64,
    defaultText: "±0.00",
    text1Label: "Elevasi",
    showInPicker: false,
  },
  {
    id: "section_cut",
    label: "Garis Potongan",
    category: "Elevasi & Potongan",
    defaultW: 192,
    defaultH: 72,
    defaultText: "A",
    text1Label: "Kode",
    showInPicker: false,
  },
  {
    id: "detail_callout",
    label: "Detail Callout",
    category: "Elevasi & Potongan",
    defaultW: 96,
    defaultH: 96,
    defaultText: "D1",
    text1Label: "Kode",
    showInPicker: false,
  },
  {
    id: "grid_axis",
    label: "Grid Axis",
    category: "Judul & Grid",
    defaultW: 72,
    defaultH: 96,
    defaultText: "1",
    text1Label: "Kode",
    showInPicker: false,
  },
];

export function getSymbolDef(symId?: string): ArchSymbolDef {
  return ARCH_SYMBOL_DEFS.find((s) => s.id === symId) || ARCH_SYMBOL_DEFS[0];
}

function escapeXml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderSymbolSvgString(
  symId: ArchSymbolId,
  text1: string,
  text2: string,
  text3: string,
  color: string,
  strokeWidth = 2
): string {
  const def = getSymbolDef(symId);
  const c = escapeXml(color || "#171717");
  const sw = Math.max(1, Math.min(6, Number(strokeWidth) || 2));
  const t1 = escapeXml(text1 !== undefined ? text1 : def.defaultText);
  const t2 = escapeXml(text2 !== undefined ? text2 : def.defaultText2 || "");
  const t3 = escapeXml(text3 !== undefined ? text3 : def.defaultText3 || "");
  const font = "Arial, Helvetica, sans-serif";

  switch (def.id) {
    case "sunpath_arc":
      return `<svg viewBox="0 0 220 112" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <path d="M 24 88 A 86 64 0 0 1 196 88" fill="none" stroke="${c}" stroke-width="${sw}" stroke-dasharray="6,4"/>
        <circle cx="24" cy="88" r="6" fill="${c}"/>
        <circle cx="110" cy="24" r="9" fill="${c}"/>
        <line x1="110" y1="8" x2="110" y2="12" stroke="${c}" stroke-width="${sw}"/>
        <line x1="94" y1="24" x2="98" y2="24" stroke="${c}" stroke-width="${sw}"/>
        <line x1="122" y1="24" x2="126" y2="24" stroke="${c}" stroke-width="${sw}"/>
        <circle cx="196" cy="88" r="6" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <text x="24" y="106" text-anchor="middle" font-size="10" font-weight="700" font-family="${font}" fill="${c}">${t1}</text>
        <text x="110" y="48" text-anchor="middle" font-size="10" font-weight="700" font-family="${font}" fill="${c}">${t2}</text>
        <text x="196" y="106" text-anchor="middle" font-size="10" font-weight="700" font-family="${font}" fill="${c}">${t3}</text>
      </svg>`;

    case "wind_arrow":
      return `<svg viewBox="0 0 168 76" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <text x="84" y="15" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="1.2" font-family="${font}" fill="${c}">${t1}</text>
        <path d="M 12 34 Q 36 22 60 34 T 108 34 T 150 34" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>
        <polyline points="141,27 152,34 141,41" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 22 54 Q 46 42 70 54 T 118 54 T 150 54" fill="none" stroke="${c}" stroke-width="${
        sw * 0.85
      }" stroke-dasharray="5,3" stroke-linecap="round"/>
        <polyline points="142,48 152,54 142,60" fill="none" stroke="${c}" stroke-width="${
        sw * 0.85
      }" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    case "noise_wave":
      return `<svg viewBox="0 0 120 88" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <circle cx="24" cy="44" r="6" fill="${c}"/>
        <path d="M 38 30 A 20 20 0 0 1 38 58" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>
        <path d="M 50 20 A 32 32 0 0 1 50 68" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>
        <path d="M 62 12 A 44 44 0 0 1 62 76" fill="none" stroke="${c}" stroke-width="${sw}" stroke-dasharray="5,3" stroke-linecap="round"/>
        <text x="92" y="48" text-anchor="middle" font-size="11" font-weight="700" letter-spacing="1" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "view_cone":
      return `<svg viewBox="0 0 168 112" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <path d="M 18 56 L 148 14 A 136 136 0 0 1 148 98 Z" fill="${c}" fill-opacity="0.16" stroke="${c}" stroke-width="${sw}" stroke-dasharray="6,3"/>
        <circle cx="18" cy="56" r="5" fill="${c}"/>
        <text x="102" y="60" text-anchor="middle" font-size="11" font-weight="700" letter-spacing="1.2" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "site_pin":
      return `<svg viewBox="0 0 120 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <path d="M 60 8 C 43 8 30 21 30 38 C 30 58 60 80 60 80 C 60 80 90 58 90 38 C 90 21 77 8 60 8 Z" fill="${c}" fill-opacity="0.14" stroke="${c}" stroke-width="${sw}"/>
        <circle cx="60" cy="36" r="10" fill="${c}"/>
        <text x="60" y="93" text-anchor="middle" font-size="11" font-weight="700" letter-spacing="1.2" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "access_arrow":
      return `<svg viewBox="0 0 168 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <polygon points="10,28 128,28 128,16 158,36 128,56 128,44 10,44" fill="${c}" fill-opacity="0.18" stroke="${c}" stroke-width="${sw}" stroke-linejoin="round"/>
        <text x="72" y="40" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="1.2" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "tree_plan":
      return `<svg viewBox="0 0 80 80" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <circle cx="40" cy="40" r="32" fill="${c}" fill-opacity="0.14" stroke="${c}" stroke-width="${sw}"/>
        <circle cx="40" cy="40" r="22" fill="none" stroke="${c}" stroke-width="${
        sw * 0.7
      }" stroke-dasharray="4,3"/>
        <circle cx="40" cy="40" r="4" fill="${c}"/>
        <line x1="40" y1="40" x2="58" y2="24" stroke="${c}" stroke-width="${
        sw * 0.7
      }"/>
        <line x1="40" y1="40" x2="22" y2="30" stroke="${c}" stroke-width="${
        sw * 0.7
      }"/>
        <line x1="40" y1="40" x2="46" y2="62" stroke="${c}" stroke-width="${
        sw * 0.7
      }"/>
      </svg>`;

    case "legend_box":
      return `<svg viewBox="0 0 216 112" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="2" width="212" height="108" fill="#ffffff" fill-opacity="0.92" stroke="${c}" stroke-width="${
        sw * 0.9
      }"/>
        <text x="14" y="22" font-size="10" font-weight="700" letter-spacing="1.8" font-family="${font}" fill="${c}">LEGENDA</text>
        <line x1="14" y1="28" x2="202" y2="28" stroke="${c}" stroke-width="1" stroke-opacity="0.35"/>
        <rect x="14" y="38" width="16" height="12" fill="#dc2626" fill-opacity="0.25" stroke="#dc2626" stroke-width="1.5"/>
        <text x="38" y="48" font-size="11" font-weight="600" font-family="${font}" fill="${c}">${t1}</text>
        <rect x="14" y="60" width="16" height="12" fill="#2563eb" fill-opacity="0.25" stroke="#2563eb" stroke-width="1.5"/>
        <text x="38" y="70" font-size="11" font-weight="600" font-family="${font}" fill="${c}">${t2}</text>
        <rect x="14" y="82" width="16" height="12" fill="#059669" fill-opacity="0.25" stroke="#059669" stroke-width="1.5"/>
        <text x="38" y="92" font-size="11" font-weight="600" font-family="${font}" fill="${c}">${t3}</text>
      </svg>`;

    case "drawing_title":
      return `<svg viewBox="0 0 264 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <circle cx="30" cy="32" r="22" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <text x="30" y="38" text-anchor="middle" font-size="18" font-weight="600" font-family="${font}" fill="${c}">${t3}</text>
        <line x1="58" y1="32" x2="256" y2="32" stroke="${c}" stroke-width="${sw}"/>
        <text x="64" y="25" font-size="14" font-weight="700" letter-spacing="0.8" font-family="${font}" fill="${c}">${t1}</text>
        <text x="64" y="48" font-size="11" font-weight="500" letter-spacing="0.6" font-family="${font}" fill="${c}">${t2}</text>
      </svg>`;

    case "grid_bubble":
    case "grid_axis":
      return `<svg viewBox="0 0 64 88" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="26" r="21" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <text x="32" y="33" text-anchor="middle" font-size="19" font-weight="600" font-family="${font}" fill="${c}">${t1}</text>
        <line x1="32" y1="47" x2="32" y2="84" stroke="${c}" stroke-width="${sw}" stroke-dasharray="8,4,2,4"/>
      </svg>`;

    case "north_arrow":
      return `<svg viewBox="0 0 72 88" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <text x="36" y="15" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="1.4" font-family="${font}" fill="${c}">${t1}</text>
        <circle cx="36" cy="52" r="26" fill="none" stroke="${c}" stroke-width="${
        sw * 0.9
      }"/>
        <line x1="10" y1="52" x2="62" y2="52" stroke="${c}" stroke-width="${
        sw * 0.8
      }"/>
        <line x1="36" y1="26" x2="36" y2="78" stroke="${c}" stroke-width="${
        sw * 0.8
      }"/>
        <line x1="36" y1="26" x2="36" y2="52" stroke="${c}" stroke-width="${
        sw * 2.2
      }"/>
        <polygon points="36,24 31,34 41,34" fill="${c}"/>
      </svg>`;

    case "centerline":
      return `<svg viewBox="0 0 56 56" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <text x="23" y="35" text-anchor="middle" font-size="28" font-weight="500" font-family="${font}" fill="${c}">C</text>
        <text x="33" y="44" text-anchor="middle" font-size="28" font-weight="500" font-family="${font}" fill="${c}">L</text>
      </svg>`;

    case "elevation_marker":
      return `<svg viewBox="0 0 192 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <line x1="8" y1="32" x2="184" y2="32" stroke="${c}" stroke-width="${sw}"/>
        <circle cx="152" cy="32" r="12" fill="none" stroke="${c}" stroke-width="${
        sw * 0.9
      }"/>
        <path d="M152,32 L152,20 A12,12 0 0,1 164,32 Z" fill="${c}"/>
        <path d="M152,32 L152,44 A12,12 0 0,1 140,32 Z" fill="${c}"/>
        <line x1="152" y1="14" x2="152" y2="50" stroke="${c}" stroke-width="${
        sw * 0.8
      }"/>
        <text x="132" y="24" text-anchor="end" font-size="13" font-weight="700" font-family="${font}" fill="${c}">${t1}</text>
        <text x="132" y="48" text-anchor="end" font-size="12" font-weight="500" font-family="${font}" fill="${c}">${t2}</text>
      </svg>`;

    case "section_callout":
      return `<svg viewBox="0 0 88 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <polygon points="44,6 15,38 73,38" fill="${c}"/>
        <circle cx="44" cy="54" r="30" fill="#ffffff" stroke="${c}" stroke-width="${sw}"/>
        <line x1="14" y1="54" x2="74" y2="54" stroke="${c}" stroke-width="${
        sw * 0.9
      }"/>
        <text x="44" y="46" text-anchor="middle" font-size="15" font-weight="700" font-family="${font}" fill="${c}">${t1}</text>
        <text x="44" y="72" text-anchor="middle" font-size="13" font-weight="600" font-family="${font}" fill="${c}">${t2}</text>
      </svg>`;

    case "section_line_cut":
    case "section_cut":
      return `<svg viewBox="0 0 192 88" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <polyline points="14,34 14,54 180,54" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <rect x="12" y="32" width="5" height="24" fill="${c}"/>
        <polygon points="108,10 80,54 136,54" fill="${c}"/>
        <circle cx="108" cy="54" r="24" fill="#ffffff" stroke="${c}" stroke-width="${sw}"/>
        <line x1="84" y1="54" x2="132" y2="54" stroke="${c}" stroke-width="${
        sw * 0.9
      }"/>
        <text x="108" y="48" text-anchor="middle" font-size="13" font-weight="700" font-family="${font}" fill="${c}">${t1}</text>
        <text x="108" y="69" text-anchor="middle" font-size="11" font-weight="600" font-family="${font}" fill="${c}">${t2}</text>
      </svg>`;

    case "interior_elev":
      return `<svg viewBox="0 0 64 72" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="28" r="20" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <line x1="18" y1="14" x2="46" y2="42" stroke="${c}" stroke-width="${
        sw * 0.8
      }"/>
        <line x1="46" y1="14" x2="18" y2="42" stroke="${c}" stroke-width="${
        sw * 0.8
      }"/>
        <path d="M32,28 L18,42 A20,20 0 0,0 46,42 Z" fill="${c}"/>
        <line x1="16" y1="60" x2="44" y2="60" stroke="${c}" stroke-width="${sw}"/>
        <polygon points="48,60 40,55 40,65" fill="${c}"/>
      </svg>`;

    case "break_line":
      return `<svg viewBox="0 0 48 144" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <polyline points="24,4 24,56 34,64 14,80 24,88 24,140" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linejoin="miter"/>
      </svg>`;

    case "dimension_line":
      return `<svg viewBox="0 0 168 48" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <line x1="18" y1="10" x2="18" y2="38" stroke="${c}" stroke-width="${
        sw * 0.85
      }"/>
        <line x1="150" y1="10" x2="150" y2="38" stroke="${c}" stroke-width="${
        sw * 0.85
      }"/>
        <line x1="10" y1="24" x2="54" y2="24" stroke="${c}" stroke-width="${
        sw * 0.9
      }"/>
        <line x1="114" y1="24" x2="158" y2="24" stroke="${c}" stroke-width="${
        sw * 0.9
      }"/>
        <line x1="12" y1="30" x2="24" y2="18" stroke="${c}" stroke-width="${
        sw * 1.1
      }"/>
        <line x1="144" y1="30" x2="156" y2="18" stroke="${c}" stroke-width="${
        sw * 1.1
      }"/>
        <text x="84" y="29" text-anchor="middle" font-size="14" font-weight="600" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "room_tag":
      return `<svg viewBox="0 0 136 72" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <text x="68" y="24" text-anchor="middle" font-size="13" font-weight="700" letter-spacing="0.8" font-family="${font}" fill="${c}">${t1}</text>
        <rect x="16" y="34" width="104" height="28" fill="none" stroke="${c}" stroke-width="${
        sw * 0.9
      }"/>
        <text x="68" y="53" text-anchor="middle" font-size="12" font-weight="600" font-family="${font}" fill="${c}">${t2}</text>
      </svg>`;

    case "flow_arrow":
      return `<svg viewBox="0 0 144 56" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <line x1="10" y1="36" x2="128" y2="36" stroke="${c}" stroke-width="${
        sw * 1.1
      }" stroke-linecap="round"/>
        <polyline points="116,26 128,36 116,46" fill="none" stroke="${c}" stroke-width="${
        sw * 1.1
      }" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="68" y="20" text-anchor="middle" font-size="11" font-weight="700" letter-spacing="1.2" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "tag_pill":
      return `<svg viewBox="0 0 96 40" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <rect x="4" y="6" width="88" height="28" rx="14" ry="14" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <text x="48" y="25" text-anchor="middle" font-size="13" font-weight="600" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "tag_square":
      return `<svg viewBox="0 0 52 52" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <rect x="6" y="6" width="40" height="40" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <text x="26" y="32" text-anchor="middle" font-size="16" font-weight="600" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "tag_diamond":
      return `<svg viewBox="0 0 60 60" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <polygon points="30,4 56,30 30,56 4,30" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <text x="30" y="35" text-anchor="middle" font-size="14" font-weight="600" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "tag_hexagon":
      return `<svg viewBox="0 0 60 56" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <polygon points="16,6 44,6 56,28 44,50 16,50 4,28" fill="none" stroke="${c}" stroke-width="${sw}"/>
        <text x="30" y="33" text-anchor="middle" font-size="14" font-weight="600" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "tag_triangle":
      return `<svg viewBox="0 0 60 56" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <polygon points="30,6 55,50 5,50" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linejoin="miter"/>
        <text x="30" y="43" text-anchor="middle" font-size="13" font-weight="600" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "elevation_tag":
      return `<svg viewBox="0 0 120 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <line x1="10" y1="42" x2="110" y2="42" stroke="${c}" stroke-width="${sw}"/>
        <polygon points="28,42 16,24 40,24" fill="${c}"/>
        <text x="74" y="34" text-anchor="middle" font-size="13" font-weight="700" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    case "detail_callout":
      return `<svg viewBox="0 0 96 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <circle cx="48" cy="48" r="32" fill="none" stroke="${c}" stroke-width="${sw}" stroke-dasharray="6,4"/>
        <circle cx="48" cy="48" r="20" fill="none" stroke="${c}" stroke-width="${
        sw * 0.85
      }"/>
        <text x="48" y="53" text-anchor="middle" font-size="13" font-weight="700" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;

    default:
      return `<svg viewBox="0 0 120 72" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <polygon points="14,18 66,36 14,54" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linejoin="round"/>
        <line x1="66" y1="36" x2="106" y2="36" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>
        <polyline points="98,29 106,36 98,43" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="27" y="40" text-anchor="middle" font-size="11" font-weight="700" font-family="${font}" fill="${c}">${t1}</text>
      </svg>`;
  }
}

export function ArchSymbolGraphic({
  symId,
  text1,
  text2,
  text3,
  color,
  strokeWidth,
}: {
  symId?: ArchSymbolId;
  text1?: string;
  text2?: string;
  text3?: string;
  color?: string;
  strokeWidth?: number;
}) {
  const def = getSymbolDef(symId);
  const svgMarkup = renderSymbolSvgString(
    def.id,
    text1 !== undefined ? text1 : def.defaultText,
    text2 !== undefined ? text2 : def.defaultText2 || "",
    text3 !== undefined ? text3 : def.defaultText3 || "",
    color || "#171717",
    strokeWidth || 2
  );
  return (
    <div
      className="w-full h-full flex items-center justify-center pointer-events-none"
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}

const SYMBOL_COLOR_SWATCHES = [
  { hex: "#171717", label: "Hitam" },
  { hex: "#dc2626", label: "Merah" },
  { hex: "#ea580c", label: "Oranye (Matahari)" },
  { hex: "#1d4ed8", label: "Biru (Angin/Akses)" },
  { hex: "#047857", label: "Hijau (RTH/View)" },
  { hex: "#ffffff", label: "Putih" },
];

export function SymbolPickerModal({
  initialCategory = "all",
  onInsert,
  onClose,
}: {
  initialCategory?: string;
  onInsert: (
    symId: ArchSymbolId,
    text1: string,
    text2: string,
    text3: string,
    color: string
  ) => Promise<void>;
  onClose: () => void;
}) {
  const [catFilter, setCatFilter] = useState<string>(initialCategory);
  const [color, setColor] = useState<string>("#171717");

  const pickerSymbols = ARCH_SYMBOL_DEFS.filter((s) => s.showInPicker);
  const filtered =
    catFilter === "all"
      ? pickerSymbols
      : pickerSymbols.filter((s) => s.category === catFilter);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 flex justify-between items-center bg-neutral-50 shrink-0">
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
              <Compass size={16} /> Scrapbook Simbol Arsitektur &amp; Analisa
              Site
            </h4>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Klik simbol untuk menempel ke papan — semua teks &amp; warna bisa
              diedit di Panel Properti kanan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-900 p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-neutral-200 flex flex-wrap justify-between items-center gap-2 bg-white shrink-0">
          <div className="flex flex-wrap gap-1">
            {[
              "all",
              "Analisa Site",
              "Judul & Grid",
              "Elevasi & Potongan",
              "Dimensi & Ruang",
              "Keynote Tag",
            ].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-2.5 py-1 text-[10px] uppercase tracking-wider border cursor-pointer ${
                  catFilter === cat
                    ? "bg-neutral-900 text-white border-neutral-900 font-semibold"
                    : "bg-neutral-50 text-neutral-600 border-neutral-300 hover:bg-neutral-100"
                }`}
              >
                {cat === "all" ? "Semua" : cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-neutral-400">
              Warna:
            </span>
            {SYMBOL_COLOR_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                title={sw.label}
                onClick={() => setColor(sw.hex)}
                style={{ backgroundColor: sw.hex }}
                className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                  color === sw.hex
                    ? "border-neutral-900 scale-110 ring-1 ring-neutral-400"
                    : "border-neutral-300"
                }`}
              />
            ))}
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              title="Warna bebas"
              className="w-6 h-6 p-0 border border-neutral-300 bg-white cursor-pointer"
            />
          </div>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3 bg-neutral-50/50">
          {filtered.map((sym) => (
            <button
              key={sym.id}
              type="button"
              onClick={() =>
                void onInsert(
                  sym.id,
                  sym.defaultText,
                  sym.defaultText2 || "",
                  sym.defaultText3 || "",
                  color
                )
              }
              className="p-3 border border-neutral-200 hover:border-neutral-900 bg-white hover:shadow-sm text-left flex flex-col justify-between gap-2 cursor-pointer transition-all"
            >
              <div
                className={`h-16 w-full flex items-center justify-center p-1.5 ${
                  color === "#ffffff" ? "bg-neutral-800" : "bg-neutral-50"
                }`}
              >
                <ArchSymbolGraphic
                  symId={sym.id}
                  text1={sym.defaultText}
                  text2={sym.defaultText2}
                  text3={sym.defaultText3}
                  color={color}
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
  );
}
