import React, { useState, useEffect } from "react";
import {
  FileText,
  Printer,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
  Copy,
  Plus,
  Trash2,
  X,
  PlusCircle,
  Eye,
} from "lucide-react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import {
  PACKAGE_OPTIONS,
  PackageId,
  buildPackagePayload,
} from "./ProjectHubModal";

const KOP_SURAT_BG_URL =
  "https://lh3.googleusercontent.com/d/1kLyI9xBrZ-4FN47TF1iOfvB400aPSTom";

const PACKAGE_PROPOSAL_DEFAULTS: {
  [key in PackageId]: { rate: number; scopes: string[] };
} = {
  arch_basic: {
    rate: 180000,
    scopes: [
      "Concept Design",
      "Floor Plan",
      "Elevation & Section",
      "3D Exterior Rendering",
      "Basic DED (PDF)",
      "2x Design Revision",
    ],
  },
  arch_pro: {
    rate: 250000,
    scopes: [
      "Concept Design & Floor Plan",
      "Elevation & Section",
      "3D Exterior Rendering",
      "Detailed DED",
      "Hardcopy Drawing Set",
      "4x Design Revision",
      "Coordination with Contractor (1x)",
    ],
  },
  arch_premium: {
    rate: 350000,
    scopes: [
      "Concept Design, Floor Plan, Elevation & Section",
      "3D Exterior Rendering & Material Recommendation",
      "Detailed DED & Hardcopy Drawing Set",
      "Detailed Cost Estimate (RAB)",
      "6x Design Revision",
      "Coordination with Contractor & Construction Consultation",
    ],
  },
  int_basic: {
    rate: 180000,
    scopes: [
      "Space Planning & Moodboard",
      "Furniture Layout",
      "3D Interior Rendering",
      "Basic DED (PDF)",
      "2x Revision",
    ],
  },
  int_pro: {
    rate: 220000,
    scopes: [
      "Space Planning, Moodboard & Furniture Layout",
      "3D Interior Rendering",
      "Ceiling Layout, Lighting Layout & Material Specification",
      "Basic & Working DED + Hardcopy Drawing",
      "4x Revision",
    ],
  },
  int_premium: {
    rate: 300000,
    scopes: [
      "Space Planning, Moodboard & Furniture Layout",
      "3D Interior Rendering, Ceiling & Lighting Layout",
      "Material Specification, Recommendation & Shopping List",
      "Detailed Furniture Drawing & Hardcopy Drawing",
      "Cost Estimate (RAB) & Construction Consultation",
      "6x Revision",
    ],
  },
  combo_basic: {
    rate: 200000,
    scopes: [
      "Concept Design & Moodboard",
      "Floor Plan, Elevation & Section",
      "3D Exterior + Interior Rendering",
      "Basic DED (PDF)",
      "2x Revision",
    ],
  },
  combo_pro: {
    rate: 250000,
    scopes: [
      "Concept Design, Moodboard & Space Planning",
      "Floor Plan, Elevation, Section, Ceiling & Lighting Layout",
      "3D Exterior + Interior Rendering",
      "Detailed DED & Material Specification",
      "Hardcopy Drawing Set & Contractor Coordination (1x)",
      "4x Revision",
    ],
  },
  combo_premium: {
    rate: 350000,
    scopes: [
      "Concept Design, Moodboard & Space Planning",
      "3D Exterior + Interior Rendering",
      "Detailed Architectural & Interior Furniture DED",
      "Material Recommendation, Shopping List & Hardcopy Drawing Set",
      "Detailed Cost Estimate (RAB) & Construction Consultation",
      "6x Revision & Priority Support",
    ],
  },
};

function formatRupiah(num: number): string {
  const clean = Math.round(Number(num) || 0);
  return clean.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getRomanMonth(monthZeroIdx: number): string {
  const romans = [
    "I",
    "II",
    "III",
    "IV",
    "V",
    "VI",
    "VII",
    "VIII",
    "IX",
    "X",
    "XI",
    "XII",
  ];
  return romans[monthZeroIdx] || "I";
}

function suggestPackageFromScope(scope?: string): PackageId {
  if (scope === "Desain Arsitektur Saja") return "arch_pro";
  if (scope === "Desain Interior Saja") return "int_pro";
  return "combo_basic";
}

function makeProjectCode(name: string): string {
  const words = (name || "PRJ")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return (words[0] || "PR").slice(0, 2).toUpperCase();
}

interface ProposalRow {
  name: string;
  dimNote: string;
  area: number;
  pricePerM2: number;
}

interface ClientBriefsAdminProps {
  isPrincipal: boolean;
  onProjectCreated: () => void;
}

export default function ClientBriefsAdmin({
  isPrincipal,
  onProjectCreated,
}: ClientBriefsAdminProps) {
  const [briefs, setBriefs] = useState<any[]>([]);
  const [proposalsMap, setProposalsMap] = useState<{ [briefId: string]: any }>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedBriefId, setSelectedBriefId] = useState<string | null>(null);
  const [proposalModalBrief, setProposalModalBrief] = useState<any | null>(
    null
  );
  const [convertModalBrief, setConvertModalBrief] = useState<any | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Kunci keamanan lapis UI: jangan pernah render data finansial/brief untuk non-Admin
  if (!isPrincipal) {
    return null;
  }

  useEffect(() => {
    setLoading(true);
    const unsubBriefs = onSnapshot(
      collection(db, "client_briefs"),
      (snap) => {
        const list: any[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setBriefs(list);
        setLoading(false);
      },
      (err) => {
        console.error("Gagal memuat brief klien:", err);
        setLoading(false);
      }
    );

    const unsubProps = onSnapshot(
      collection(db, "client_proposals"),
      (snap) => {
        const map: { [briefId: string]: any } = {};
        snap.forEach((d) => {
          const data = d.data() as any;
          if (data.briefId) {
            const existing = map[data.briefId];
            if (
              !existing ||
              (data.updatedAtMs || 0) >= (existing.updatedAtMs || 0)
            ) {
              map[data.briefId] = { id: d.id, ...data };
            }
          }
        });
        setProposalsMap(map);
      },
      (err) => {
        console.error("Gagal memuat data penawaran:", err);
      }
    );

    return () => {
      unsubBriefs();
      unsubProps();
    };
  }, []);

  const handleCopyBriefLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?brief`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(url);
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleUpdateBriefStatus = async (
    briefId: string,
    nextStatus: string
  ) => {
    try {
      await updateDoc(doc(db, "client_briefs", briefId), {
        status: nextStatus,
      });
    } catch (err) {
      console.error("Gagal update status brief:", err);
    }
  };

  const handleConfirmMeetingDone = async (brief: any) => {
    try {
      await updateDoc(doc(db, "client_briefs", brief.id), {
        meetingCompleted: true,
        status: "Siap Penawaran",
      });
      setProposalModalBrief({
        ...brief,
        meetingCompleted: true,
        status: "Siap Penawaran",
      });
    } catch (err) {
      console.error("Gagal konfirmasi meeting:", err);
    }
  };

  const handleDeleteBrief = async (briefId: string) => {
    if (!window.confirm("Hapus brief klien ini secara permanen?")) return;
    try {
      await deleteDoc(doc(db, "client_briefs", briefId));
      if (selectedBriefId === briefId) setSelectedBriefId(null);
    } catch (err) {
      console.error("Gagal menghapus brief:", err);
    }
  };

  const filteredBriefs =
    statusFilter === "all"
      ? briefs
      : briefs.filter((b) => (b.status || "Siap Penawaran") === statusFilter);

  const selectedBrief = selectedBriefId
    ? briefs.find((b) => b.id === selectedBriefId) || null
    : filteredBriefs[0] || null;

  const badgeClass = (status: string) => {
    if (status === "Perlu Meeting & Ukur")
      return "bg-amber-50 text-amber-800 border-amber-200";
    if (status === "Siap Penawaran")
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    if (status === "Penawaran Terkirim")
      return "bg-sky-50 text-sky-800 border-sky-200";
    if (status === "Deal / Jadi Proyek")
      return "bg-neutral-900 text-white border-neutral-900";
    return "bg-neutral-100 text-neutral-600 border-neutral-300";
  };

  return (
    <div className="space-y-6">
      {/* HEADER PANEL ADMIN */}
      <div className="bg-white border border-neutral-200 p-5 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <span className="text-[10px] uppercase tracking-[0.2em] text-rose-600 font-semibold block">
            Khusus Admin / Principal (Tersembunyi dari Staff & Magang)
          </span>
          <h3 className="text-base font-semibold text-neutral-900 mt-0.5">
            Brief Klien Masuk & Generator Penawaran Fee Desain
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Kelola kuesioner calon klien, buat surat penawaran PDF di atas kop
            surat studio, lalu kirim ke Papan Kanban tanpa menyertakan angka
            finansial.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyBriefLink}
          className="bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-2.5 text-xs uppercase tracking-wider font-medium inline-flex items-center gap-2 cursor-pointer shrink-0"
        >
          <Copy size={14} />
          {copiedLink ? "Link Kuesioner Tersalin!" : "Salin Link Kuesioner"}
        </button>
      </div>

      {/* FILTER STATUS */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: "all", label: `Semua (${briefs.length})` },
          {
            id: "Siap Penawaran",
            label: `Siap Penawaran (${
              briefs.filter((b) => b.status === "Siap Penawaran").length
            })`,
          },
          {
            id: "Perlu Meeting & Ukur",
            label: `Perlu Meeting & Ukur (${
              briefs.filter((b) => b.status === "Perlu Meeting & Ukur").length
            })`,
          },
          {
            id: "Penawaran Terkirim",
            label: `Penawaran Terkirim (${
              briefs.filter((b) => b.status === "Penawaran Terkirim").length
            })`,
          },
          {
            id: "Deal / Jadi Proyek",
            label: `Deal / Proyek (${
              briefs.filter((b) => b.status === "Deal / Jadi Proyek").length
            })`,
          },
          {
            id: "Arsip",
            label: `Arsip (${
              briefs.filter((b) => b.status === "Arsip").length
            })`,
          },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setStatusFilter(f.id)}
            className={`px-3 py-1.5 text-[11px] border cursor-pointer transition-all ${
              statusFilter === f.id
                ? "bg-neutral-900 text-white border-neutral-900 font-medium"
                : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white border border-neutral-200 p-12 text-center text-xs text-neutral-400">
          Memuat daftar brief klien...
        </div>
      ) : filteredBriefs.length === 0 ? (
        <div className="bg-white border border-neutral-200 p-12 text-center space-y-2">
          <p className="text-sm font-medium text-neutral-700">
            Belum ada brief klien pada filter ini.
          </p>
          <p className="text-xs text-neutral-400">
            Bagikan link kuesioner ke calon klien melalui tombol "Salin Link
            Kuesioner" di atas.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* KOLOM KIRI: DAFTAR BRIEF MASUK */}
          <div className="lg:col-span-4 bg-white border border-neutral-200 divide-y divide-neutral-200 max-h-[75vh] overflow-y-auto">
            {filteredBriefs.map((b) => {
              const isSelected = selectedBrief && selectedBrief.id === b.id;
              const existingProp = proposalsMap[b.id];
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBriefId(b.id)}
                  className={`w-full text-left p-4 space-y-1.5 transition-all cursor-pointer ${
                    isSelected
                      ? "bg-neutral-900 text-white"
                      : "bg-white hover:bg-neutral-50 text-neutral-900"
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-semibold text-sm truncate">
                      {b.clientName}
                    </span>
                    <span
                      className={`text-[9px] uppercase tracking-wider px-1.5 py-0.5 border shrink-0 ${
                        isSelected
                          ? "bg-white/15 text-white border-white/30"
                          : badgeClass(b.status)
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <p
                    className={`text-xs truncate ${
                      isSelected ? "text-neutral-300" : "text-neutral-500"
                    }`}
                  >
                    {b.categoryLabel} • {b.serviceScope}
                  </p>
                  <div
                    className={`flex justify-between items-center text-[10px] pt-1 ${
                      isSelected ? "text-neutral-400" : "text-neutral-400"
                    }`}
                  >
                    <span>
                      {b.city} • {b.createdAtStr}
                    </span>
                    {existingProp && (
                      <span className="font-semibold text-emerald-500">
                        Rp {formatRupiah(existingProp.finalTotal || 0)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* KOLOM KANAN: DETAIL BRIEF & AKSI PENAWARAN / KANBAN */}
          {selectedBrief && (
            <div className="lg:col-span-8 bg-white border border-neutral-200 p-5 md:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start gap-3 border-b border-neutral-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span
                      className={`text-[10px] uppercase tracking-wider px-2 py-0.5 border font-semibold ${badgeClass(
                        selectedBrief.status
                      )}`}
                    >
                      {selectedBrief.status}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-neutral-100 border border-neutral-200 text-neutral-700">
                      {selectedBrief.categoryLabel}
                    </span>
                    <span className="text-[10px] text-neutral-400">
                      Masuk: {selectedBrief.createdAtStr}
                    </span>
                  </div>
                  <h4 className="text-xl font-semibold text-neutral-900">
                    {selectedBrief.clientName}
                  </h4>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {selectedBrief.city}
                    {selectedBrief.district
                      ? `, ${selectedBrief.district}`
                      : ""}{" "}
                    • WA: {selectedBrief.whatsapp}
                    {selectedBrief.email ? ` • ${selectedBrief.email}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={selectedBrief.status || "Siap Penawaran"}
                    onChange={(e) =>
                      void handleUpdateBriefStatus(
                        selectedBrief.id,
                        e.target.value
                      )
                    }
                    className="px-2.5 py-1.5 border border-neutral-300 text-xs bg-neutral-50 cursor-pointer"
                  >
                    <option value="Perlu Meeting & Ukur">
                      Perlu Meeting & Ukur
                    </option>
                    <option value="Siap Penawaran">Siap Penawaran</option>
                    <option value="Penawaran Terkirim">
                      Penawaran Terkirim
                    </option>
                    <option value="Deal / Jadi Proyek">
                      Deal / Jadi Proyek
                    </option>
                    <option value="Arsip">Arsip</option>
                  </select>
                  <a
                    href={`https://wa.me/${(selectedBrief.whatsapp || "")
                      .replace(/[^0-9]/g, "")
                      .replace(/^0/, "62")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] uppercase tracking-wider font-medium inline-flex items-center gap-1"
                  >
                    Chat WA <ExternalLink size={12} />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBrief(selectedBrief.id)}
                    title="Hapus Brief"
                    className="p-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {/* BANNER KHUSUS RENOVASI / BUTUH UKUR ULANG */}
              {selectedBrief.needsMeetingFirst &&
                !selectedBrief.meetingCompleted && (
                  <div className="bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                        <AlertCircle size={15} /> Tahap Meeting & Ukur Ulang
                        Diperlukan
                      </p>
                      <p className="text-xs text-amber-800">
                        {selectedBrief.workType !== "Bangun Baru dari Nol"
                          ? `Jenis pekerjaan adalah "${selectedBrief.workType}". `
                          : ""}
                        {selectedBrief.needMeasureHelp
                          ? "Klien meminta bantuan arsitek untuk ukur ulang di lokasi. "
                          : ""}
                        Selesaikan meeting & kesepakatan ukuran terlebih dahulu
                        sebelum membuat surat penawaran final.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleConfirmMeetingDone(selectedBrief)
                      }
                      className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] uppercase tracking-wider font-semibold shrink-0 cursor-pointer"
                    >
                      Meeting Selesai → Input Ukuran & Buat Penawaran
                    </button>
                  </div>
                )}

              {/* TOMBOL AKSI UTAMA PENAWARAN & KANBAN */}
              <div className="flex flex-wrap items-center gap-2.5 bg-neutral-50 border border-neutral-200 p-4">
                {(!selectedBrief.needsMeetingFirst ||
                  selectedBrief.meetingCompleted) && (
                  <button
                    type="button"
                    onClick={() => setProposalModalBrief(selectedBrief)}
                    className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs uppercase tracking-wider font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer size={14} />
                    {proposalsMap[selectedBrief.id]
                      ? "Edit / Cetak Ulang Penawaran A4"
                      : "Buat Penawaran Desain A4"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setConvertModalBrief(selectedBrief)}
                  className="px-4 py-2.5 border border-neutral-900 bg-white hover:bg-neutral-900 hover:text-white text-neutral-900 text-xs uppercase tracking-wider font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <PlusCircle size={14} /> Jadikan Proyek di Kanban
                </button>

                {proposalsMap[selectedBrief.id] && (
                  <span className="ml-auto text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-1.5 font-medium">
                    Penawaran terakhir:{" "}
                    <strong>
                      Rp{" "}
                      {formatRupiah(
                        proposalsMap[selectedBrief.id].finalTotal || 0
                      )}
                    </strong>{" "}
                    ({proposalsMap[selectedBrief.id].letterNumber})
                  </span>
                )}
              </div>

              {/* RINGKASAN DATA BRIEF */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 border border-neutral-200 space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold block">
                    Lingkup & Lahan
                  </span>
                  <p>
                    <strong>Jenis Pekerjaan:</strong> {selectedBrief.workType}
                  </p>
                  <p>
                    <strong>Lingkup Jasa:</strong> {selectedBrief.serviceScope}
                  </p>
                  <p>
                    <strong>Status Lahan:</strong> {selectedBrief.landStatus}
                  </p>
                  <p>
                    <strong>Estimasi Luas:</strong>{" "}
                    {selectedBrief.needMeasureHelp
                      ? "Butuh bantuan arsitek ukur ulang"
                      : `Lahan ${selectedBrief.landArea || "-"} m² / Bangunan ${
                          selectedBrief.buildingArea || "-"
                        } m²`}
                  </p>
                </div>

                <div className="p-3.5 border border-rose-200 bg-rose-50/40 space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-rose-700 font-semibold block">
                    Anggaran Konstruksi (Privat Admin)
                  </span>
                  <p className="text-sm font-semibold text-neutral-900">
                    {selectedBrief.constructionBudget || "Belum ditentukan"}
                  </p>
                  {selectedBrief.visualRefLink && (
                    <a
                      href={selectedBrief.visualRefLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-neutral-800 underline break-all"
                    >
                      Referensi Visual <ExternalLink size={11} />
                    </a>
                  )}
                  {selectedBrief.driveDocLink && (
                    <a
                      href={selectedBrief.driveDocLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-neutral-800 underline break-all ml-3"
                    >
                      Folder Dokumen <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>

              {/* DETAIL SPESIFIK KATEGORI */}
              {selectedBrief.details && (
                <div className="p-4 border border-neutral-200 bg-neutral-50 space-y-2 text-xs">
                  <span className="text-[10px] uppercase tracking-wider text-neutral-500 font-semibold block">
                    Detail Kebutuhan ({selectedBrief.categoryLabel})
                  </span>

                  {selectedBrief.category === "private_residence" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <p>
                        <strong>Tipe Hunian:</strong>{" "}
                        {selectedBrief.details.homeType}
                      </p>
                      <p>
                        <strong>Ruang Utama:</strong>{" "}
                        {selectedBrief.details.bedrooms} KT •{" "}
                        {selectedBrief.details.bathrooms} KM •{" "}
                        {selectedBrief.details.carport} Carport
                      </p>
                      <p className="sm:col-span-2">
                        <strong>Penghuni:</strong>{" "}
                        {selectedBrief.details.occupants || "-"}
                      </p>
                      <p className="sm:col-span-2">
                        <strong>Ruang Tambahan:</strong>{" "}
                        {(selectedBrief.details.extraRooms || []).join(", ") ||
                          "-"}
                      </p>
                      <p className="sm:col-span-2">
                        <strong>Gaya Desain:</strong>{" "}
                        {(selectedBrief.details.styles || []).join(", ") || "-"}
                      </p>
                      <p className="sm:col-span-2">
                        <strong>Kebiasaan / Kebutuhan Khusus:</strong>{" "}
                        {selectedBrief.details.specialNeeds || "-"}
                      </p>
                    </div>
                  )}

                  {selectedBrief.category === "commercial" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <p>
                        <strong>Sub-Kategori:</strong>{" "}
                        {selectedBrief.details.subCategory}
                      </p>
                      <p>
                        <strong>Nama Brand:</strong>{" "}
                        {selectedBrief.details.brandName || "-"}
                      </p>
                      <p>
                        <strong>Target Pasar:</strong>{" "}
                        {selectedBrief.details.targetMarket || "-"}
                      </p>
                      <p>
                        <strong>Brand Guideline:</strong>{" "}
                        {selectedBrief.details.brandStatus || "-"}
                      </p>
                      {selectedBrief.details.seatingPax && (
                        <p>
                          <strong>Kapasitas Duduk:</strong>{" "}
                          {selectedBrief.details.seatingPax}
                        </p>
                      )}
                      {selectedBrief.details.dineVsTakeaway && (
                        <p>
                          <strong>Dine-in vs Takeaway:</strong>{" "}
                          {selectedBrief.details.dineVsTakeaway}
                        </p>
                      )}
                      {selectedBrief.details.kitchenStorage && (
                        <p className="sm:col-span-2">
                          <strong>Dapur / Bar & Stok:</strong>{" "}
                          {selectedBrief.details.kitchenStorage}
                        </p>
                      )}
                      {selectedBrief.details.hotelUnits && (
                        <p>
                          <strong>Unit Kamar:</strong>{" "}
                          {selectedBrief.details.hotelUnits}
                        </p>
                      )}
                      {selectedBrief.details.hotelFacilities && (
                        <p>
                          <strong>Fasilitas Hotel:</strong>{" "}
                          {selectedBrief.details.hotelFacilities}
                        </p>
                      )}
                      {selectedBrief.details.retailDisplay && (
                        <p className="sm:col-span-2">
                          <strong>Operasional Retail:</strong>{" "}
                          {selectedBrief.details.retailDisplay}
                        </p>
                      )}
                      <p>
                        <strong>Utilitas / Teknis:</strong>{" "}
                        {selectedBrief.details.utilities || "-"}
                      </p>
                      <p>
                        <strong>Target Soft Opening:</strong>{" "}
                        {selectedBrief.details.targetOpening || "-"}
                      </p>
                    </div>
                  )}

                  {selectedBrief.category === "pengabdian" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <p className="sm:col-span-2">
                        <strong>Lingkup:</strong> {selectedBrief.details.scope}
                      </p>
                      <p>
                        <strong>Jamaah Harian:</strong>{" "}
                        {selectedBrief.details.dailyCapacity || "-"}
                      </p>
                      <p>
                        <strong>Kapasitas Puncak:</strong>{" "}
                        {selectedBrief.details.peakCapacity || "-"}
                      </p>
                      <p className="sm:col-span-2">
                        <strong>Fasilitas Penunjang:</strong>{" "}
                        {(selectedBrief.details.facilities || []).join(", ") ||
                          "-"}
                      </p>
                      <p>
                        <strong>Kenyamanan Termal:</strong>{" "}
                        {selectedBrief.details.thermal}
                      </p>
                      <p>
                        <strong>Status Lahan:</strong>{" "}
                        {selectedBrief.details.landLegal}
                      </p>
                      <p>
                        <strong>Perwakilan Utama:</strong>{" "}
                        {selectedBrief.details.representative || "-"}
                      </p>
                      <p>
                        <strong>Skema Pelaksanaan:</strong>{" "}
                        {selectedBrief.details.executionScheme}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* CATATAN TAMBAHAN & LAMPIRAN FOTO/PDF */}
              {selectedBrief.additionalNotes && (
                <div className="p-3.5 border border-neutral-200 text-xs">
                  <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold block mb-1">
                    Catatan Tambahan Klien
                  </span>
                  <p className="text-neutral-700 whitespace-pre-wrap">
                    {selectedBrief.additionalNotes}
                  </p>
                </div>
              )}

              {((Array.isArray(selectedBrief.photos) &&
                selectedBrief.photos.length > 0) ||
                selectedBrief.pdfDataUrl) && (
                <div className="space-y-2">
                  <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold block">
                    Lampiran Klien
                  </span>
                  {Array.isArray(selectedBrief.photos) &&
                    selectedBrief.photos.length > 0 && (
                      <div className="grid grid-cols-3 gap-3">
                        {selectedBrief.photos.map((ph: any, i: number) => (
                          <div
                            key={i}
                            onClick={() => setLightboxImg(ph.dataUrl)}
                            className="border border-neutral-200 cursor-zoom-in overflow-hidden bg-neutral-100"
                          >
                            <img
                              src={ph.dataUrl}
                              alt={ph.name}
                              className="w-full h-28 object-cover hover:opacity-90"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  {selectedBrief.pdfDataUrl && (
                    <a
                      href={selectedBrief.pdfDataUrl}
                      download={selectedBrief.pdfName || "Dokumen_Klien.pdf"}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-300 bg-neutral-50 text-xs font-medium text-neutral-800 hover:bg-neutral-100"
                    >
                      <FileText size={14} /> Unduh PDF:{" "}
                      {selectedBrief.pdfName || "Lampiran.pdf"}
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL GENERATOR SURAT PENAWARAN A4 (KHUSUS ADMIN) */}
      {proposalModalBrief && (
        <ProposalBuilderModal
          brief={proposalModalBrief}
          existingProposal={proposalsMap[proposalModalBrief.id] || null}
          onClose={() => setProposalModalBrief(null)}
        />
      )}

      {/* MODAL KONVERSI BRIEF KE PROYEK KANBAN (STERIL TANPA DATA UANG) */}
      {convertModalBrief && (
        <ConvertToProjectModal
          brief={convertModalBrief}
          existingProposal={proposalsMap[convertModalBrief.id] || null}
          onClose={() => setConvertModalBrief(null)}
          onConverted={() => {
            setConvertModalBrief(null);
            onProjectCreated();
          }}
        />
      )}

      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={lightboxImg}
            alt="Lampiran"
            className="max-h-[90vh] max-w-[92vw] object-contain"
          />
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MODAL GENERATOR SURAT PENAWARAN A4 OTOMATIS (TEMPLATE MATON HOUSE + KOP 03)
// ============================================================================
function ProposalBuilderModal({
  brief,
  existingProposal,
  onClose,
}: {
  brief: any;
  existingProposal: any | null;
  onClose: () => void;
}) {
  const now = new Date();
  const defaultPkg: PackageId =
    (existingProposal && existingProposal.packageId) ||
    suggestPackageFromScope(brief.serviceScope);
  const pkgDef = PACKAGE_PROPOSAL_DEFAULTS[defaultPkg];

  const defaultServiceCode =
    brief.serviceScope === "Desain Arsitektur Saja"
      ? "AR"
      : brief.serviceScope === "Desain Interior Saja"
      ? "ID"
      : "AR-ID";

  const defaultPerihal =
    brief.serviceScope === "Desain Arsitektur Saja"
      ? "Desain Arsitektur"
      : brief.serviceScope === "Desain Interior Saja"
      ? "Desain Interior"
      : "Desain Arsitektur & Interior";

  const [letterNumber, setLetterNumber] = useState(
    (existingProposal && existingProposal.letterNumber) ||
      `01/${makeProjectCode(
        brief.clientName
      )}/${defaultServiceCode}/${getRomanMonth(
        now.getMonth()
      )}/${now.getFullYear()}`
  );
  const [perihal, setPerihal] = useState(
    (existingProposal && existingProposal.perihal) || defaultPerihal
  );
  const [lampiran, setLampiran] = useState(
    (existingProposal && existingProposal.lampiran) || "1 Berkas"
  );
  const [recipientName, setRecipientName] = useState(
    (existingProposal && existingProposal.recipientName) ||
      brief.clientName ||
      ""
  );
  const [recipientCity, setRecipientCity] = useState(
    (existingProposal && existingProposal.recipientCity) || brief.city || ""
  );
  const [recipientArea, setRecipientArea] = useState(
    (existingProposal && existingProposal.recipientArea) ||
      brief.district ||
      "Riau"
  );
  const [letterDate, setLetterDate] = useState(
    (existingProposal && existingProposal.letterDate) ||
      now.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
  );

  const [packageId, setPackageId] = useState<PackageId>(defaultPkg);
  const [ratePerM2, setRatePerM2] = useState<number>(
    (existingProposal && existingProposal.ratePerM2) || pkgDef.rate
  );
  const [scopeText, setScopeText] = useState<string>(
    (existingProposal && existingProposal.scopeText) || pkgDef.scopes.join("\n")
  );

  const [rows, setRows] = useState<ProposalRow[]>(() => {
    if (
      existingProposal &&
      Array.isArray(existingProposal.rows) &&
      existingProposal.rows.length > 0
    ) {
      return existingProposal.rows;
    }
    if (
      Array.isArray(brief.levelBreakdown) &&
      brief.levelBreakdown.length > 0
    ) {
      return brief.levelBreakdown.map((lv: any, i: number) => ({
        name: lv.label || `Level 0${i + 1}`,
        dimNote: lv.dimNote || "",
        area: Number(lv.area) || 0,
        pricePerM2: pkgDef.rate,
      }));
    }
    const parsedArea =
      parseFloat(String(brief.buildingArea || "").replace(",", ".")) || 0;
    return [
      {
        name: "Level 01",
        dimNote: "",
        area: parsedArea,
        pricePerM2: pkgDef.rate,
      },
    ];
  });

  const [dealTotalInput, setDealTotalInput] = useState<string>(
    existingProposal && existingProposal.dealTotal
      ? String(existingProposal.dealTotal)
      : ""
  );
  const [bankInfo, setBankInfo] = useState<string>(
    (existingProposal && existingProposal.bankInfo) ||
      "BCA 0343308563 / BNI 1993874958 a.n M. Iswandi"
  );
  const [terminMode, setTerminMode] = useState<"2" | "3">(
    (existingProposal && existingProposal.terminMode) || "2"
  );
  const [useKopBg, setUseKopBg] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);

  const handleSelectPackage = (nextPkg: PackageId) => {
    const def = PACKAGE_PROPOSAL_DEFAULTS[nextPkg];
    setPackageId(nextPkg);
    setRatePerM2(def.rate);
    setScopeText(def.scopes.join("\n"));
    setRows((prev) => prev.map((r) => ({ ...r, pricePerM2: def.rate })));
  };

  const handleGlobalRateChange = (val: number) => {
    setRatePerM2(val);
    setRows((prev) => prev.map((r) => ({ ...r, pricePerM2: val })));
  };

  const rawTotal = rows.reduce(
    (acc, r) =>
      acc + Math.round((Number(r.area) || 0) * (Number(r.pricePerM2) || 0)),
    0
  );
  const parsedDeal = Number(dealTotalInput.replace(/[^0-9]/g, "")) || 0;
  const finalTotal = parsedDeal > 0 ? parsedDeal : rawTotal;
  const hasRoundingOrDiscount = parsedDeal > 0 && parsedDeal !== rawTotal;

  const saveProposalToDb = async (markSent: boolean) => {
    const payload = {
      briefId: brief.id,
      clientName: recipientName,
      letterNumber,
      perihal,
      lampiran,
      recipientName,
      recipientCity,
      recipientArea,
      letterDate,
      packageId,
      ratePerM2,
      scopeText,
      rows,
      rawTotal,
      dealTotal: parsedDeal > 0 ? parsedDeal : null,
      finalTotal,
      bankInfo,
      terminMode,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    };

    if (existingProposal && existingProposal.id) {
      await updateDoc(
        doc(db, "client_proposals", existingProposal.id),
        payload
      );
    } else {
      await addDoc(collection(db, "client_proposals"), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    if (markSent) {
      await updateDoc(doc(db, "client_briefs", brief.id), {
        status: "Penawaran Terkirim",
      });
    }
  };

  const openPrintA4Window = () => {
    const scopeBullets = scopeText
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s !== "");

    const rowsHtml = rows
      .map((r, idx) => {
        const sub = Math.round(
          (Number(r.area) || 0) * (Number(r.pricePerM2) || 0)
        );
        const sizeDisplay = r.dimNote.trim()
          ? `${escapeHtml(r.dimNote.trim())} = ${r.area} m²`
          : `${r.area} m²`;
        return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>${escapeHtml(r.name)}</td>
          <td>${sizeDisplay}</td>
          <td style="text-align:right;">${formatRupiah(r.pricePerM2)},-</td>
          <td style="text-align:right;font-weight:600;">${formatRupiah(
            sub
          )},-</td>
        </tr>`;
      })
      .join("");

    const totalCellHtml = hasRoundingOrDiscount
      ? `<div style="text-decoration:line-through;color:#737373;font-size:10px;font-weight:400;">Rp ${formatRupiah(
          rawTotal
        )}</div><div style="font-weight:700;font-size:12px;">Rp ${formatRupiah(
          finalTotal
        )}</div>`
      : `<div style="font-weight:700;font-size:12px;">Rp ${formatRupiah(
          finalTotal
        )}</div>`;

    const terminHtml =
      terminMode === "2"
        ? `
        <div class="termin-item">
          <div><strong>Termin I (50%) = Rp ${formatRupiah(
            Math.round(finalTotal * 0.5)
          )},-</strong></div>
          <div class="termin-desc">[Dibayarkan pada saat Surat Penawaran ini disetujui sebagai Down Payment dan sebelum pekerjaan konsep, layouting, serta Render Image 3D dimulai]</div>
        </div>
        <div class="termin-item">
          <div><strong>Termin II (50%) = Rp ${formatRupiah(
            finalTotal - Math.round(finalTotal * 0.5)
          )},-</strong></div>
          <div class="termin-desc">[Dibayarkan setelah seluruh dokumen Gambar Kerja (DED) selesai dan siap diserahkan (Handover) kepada client]</div>
        </div>`
        : `
        <div class="termin-item">
          <div><strong>Termin I (30%) = Rp ${formatRupiah(
            Math.round(finalTotal * 0.3)
          )},-</strong></div>
          <div class="termin-desc">[Dibayarkan pada saat Surat Penawaran ini disetujui sebagai Down Payment sebelum pekerjaan konsep & denah dimulai]</div>
        </div>
        <div class="termin-item">
          <div><strong>Termin II (40%) = Rp ${formatRupiah(
            Math.round(finalTotal * 0.4)
          )},-</strong></div>
          <div class="termin-desc">[Dibayarkan setelah tahap Konsep & 3D Rendering disetujui sebelum masuk tahap Gambar Kerja (DED)]</div>
        </div>
        <div class="termin-item">
          <div><strong>Termin III (30%) = Rp ${formatRupiah(
            finalTotal -
              Math.round(finalTotal * 0.3) -
              Math.round(finalTotal * 0.4)
          )},-</strong></div>
          <div class="termin-desc">[Dibayarkan setelah seluruh dokumen akhir selesai dan siap diserahkan (Handover) kepada client]</div>
        </div>`;

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<title>Penawaran_Fee_Desain_${escapeHtml(recipientName)}</title>
<style>
  @page {
    size: A4 portrait;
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
    color: #171717;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .toolbar {
    width: 100%;
    background: #171717;
    color: #fff;
    padding: 10px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
  }
  .toolbar button {
    background: #fff;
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
    width: 210mm;
    min-height: 297mm;
    background: #ffffff;
    margin: 16px auto;
    box-shadow: 0 8px 30px rgba(0,0,0,0.2);
    overflow: hidden;
  }
  .kop-bg {
    position: absolute;
    inset: 0;
    width: 210mm;
    height: 297mm;
    object-fit: cover;
    z-index: 0;
    pointer-events: none;
  }
  .content {
    position: relative;
    z-index: 2;
    padding: 40mm 20mm 28mm 20mm;
    font-size: 11px;
    line-height: 1.5;
  }
  .meta-table {
    border-collapse: collapse;
    margin-bottom: 14px;
  }
  .meta-table td {
    padding: 1.5px 6px 1.5px 0;
    vertical-align: top;
  }
  .recipient {
    margin-bottom: 14px;
  }
  .scope-list {
    margin: 6px 0 10px 18px;
    padding: 0;
  }
  .scope-list li {
    margin-bottom: 2px;
  }
  .price-table {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 14px 0;
    font-size: 11px;
  }
  .price-table th, .price-table td {
    border: 1px solid #404040;
    padding: 6px 8px;
  }
  .price-table th {
    background: rgba(23,23,23,0.06);
    font-weight: 700;
    text-align: left;
  }
  .termin-item {
    margin-top: 8px;
  }
  .termin-desc {
    font-size: 9.8px;
    color: #404040;
    margin-top: 2px;
  }
  .sign-block {
    margin-top: 26px;
    display: flex;
    justify-content: flex-end;
  }
  .sign-inner {
    text-align: center;
    min-width: 200px;
  }
  .sign-space {
    height: 76px;
  }
  @media print {
    body { background: #fff; }
    .toolbar { display: none !important; }
    .sheet { margin: 0; box-shadow: none; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div><strong>Pratinjau Penawaran Fee Desain (A4)</strong> — Aktifkan <em>Background graphics</em> saat Simpan sebagai PDF.</div>
    <button onclick="window.print()">Cetak / Simpan PDF</button>
  </div>
  <div class="sheet">
    ${
      useKopBg
        ? `<img src="${KOP_SURAT_BG_URL}" class="kop-bg" alt="Kop Surat Atelier Duasisi" />`
        : ""
    }
    <div class="content">
      <table class="meta-table">
        <tr><td style="width:70px;">No</td><td>: ${escapeHtml(
          letterNumber
        )}</td></tr>
        <tr><td>Perihal</td><td>: ${escapeHtml(perihal)}</td></tr>
        <tr><td>Lampiran</td><td>: ${escapeHtml(lampiran)}</td></tr>
      </table>

      <div class="recipient">
        <div>Kepada Yth,</div>
        <div style="font-weight:700;">${escapeHtml(recipientName)}</div>
        <div>${escapeHtml(recipientCity)}</div>
        <div>${escapeHtml(recipientArea)}</div>
      </div>

      <p style="margin:0 0 8px 0;">Dengan hormat,</p>
      <p style="margin:0 0 6px 0;">Bersama ini kami lampirkan Surat Penawaran Fee Desain dalam lingkup pekerjaan :</p>

      <ul class="scope-list">
        ${scopeBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
      </ul>

      <p style="margin:8px 0 6px 0;"><strong>Harga desain Rp. ${formatRupiah(
        ratePerM2
      )},-/m²</strong></p>

      <table class="price-table">
        <thead>
          <tr>
            <th style="width:36px;text-align:center;">No.</th>
            <th>Nama Ruang</th>
            <th>Ukuran</th>
            <th style="text-align:right;width:95px;">Harga</th>
            <th style="text-align:right;width:115px;">Jumlah</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr>
            <td colspan="4" style="text-align:right;font-weight:700;">Total</td>
            <td style="text-align:right;">${totalCellHtml}</td>
          </tr>
        </tbody>
      </table>

      <p style="margin:10px 0 6px 0;">
        Pembayaran bisa dilakukan melalui Transfer ke Rekening, <strong>${escapeHtml(
          bankInfo
        )}</strong>
      </p>

      ${terminHtml}

      <p style="margin:14px 0 0 0;">
        Demikian penawaran ini kami sampaikan untuk dapat disetujui. Atas perhatian dan kerjasamanya, kami ucapkan terima kasih.
      </p>

      <div class="sign-block">
        <div class="sign-inner">
          <div>Pekanbaru, ${escapeHtml(letterDate)}</div>
          <div style="margin-top:2px;">Hormat kami,</div>
          <div class="sign-space"></div>
          <div style="font-weight:700;text-decoration:underline;">Ar. M. Iswandi, ST., IAI.</div>
          <div style="font-size:9.5px;color:#525252;">Principal Architect — Atelier Duasisi</div>
        </div>
      </div>
    </div>
  </div>
  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); }, 600);
    });
  </script>
</body>
</html>`;

    const win = window.open("", "_blank");
    if (!win) {
      alert(
        "Izinkan pop-up browser agar pratinjau PDF penawaran bisa terbuka."
      );
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleSaveAndPrint = async () => {
    try {
      setSaving(true);
      await saveProposalToDb(true);
      openPrintA4Window();
    } catch (err) {
      console.error("Gagal menyimpan penawaran:", err);
      alert("Gagal menyimpan data penawaran.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 md:p-6">
      <div className="bg-white border border-neutral-300 w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 bg-neutral-50 flex justify-between items-center shrink-0">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-rose-600 font-semibold">
              Privat Admin — Generator Surat Penawaran A4
            </span>
            <h4 className="text-base font-semibold text-neutral-900">
              Penawaran Fee Desain — {brief.clientName}
            </h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-900 p-1 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* BARIS HEADER SURAT */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] text-neutral-600 mb-1">
                Nomor Surat
              </label>
              <input
                type="text"
                value={letterNumber}
                onChange={(e) => setLetterNumber(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Perihal
              </label>
              <input
                type="text"
                value={perihal}
                onChange={(e) => setPerihal(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Tanggal Surat
              </label>
              <input
                type="text"
                value={letterDate}
                onChange={(e) => setLetterDate(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Kepada (Nama Klien)
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Kota / Kabupaten
              </label>
              <input
                type="text"
                value={recipientCity}
                onChange={(e) => setRecipientCity(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Provinsi / Area
              </label>
              <input
                type="text"
                value={recipientArea}
                onChange={(e) => setRecipientArea(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
            </div>
          </div>

          {/* PILIH PAKET & HARGA PER M2 */}
          <div className="bg-neutral-50 border border-neutral-200 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                  Preset Jenis Paket (Otomatis isi lingkup kerja)
                </label>
                <select
                  value={packageId}
                  onChange={(e) =>
                    handleSelectPackage(e.target.value as PackageId)
                  }
                  className="w-full px-3 py-2 border border-neutral-300 text-xs bg-white"
                >
                  {PACKAGE_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} (Revisi {p.maxRevisions}x)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                  Harga Desain per m² (Rp)
                </label>
                <input
                  type="number"
                  step="10000"
                  value={ratePerM2}
                  onChange={(e) =>
                    handleGlobalRateChange(Number(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 border border-neutral-300 text-xs bg-white font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                Lingkup Pekerjaan (1 baris = 1 poin bullet di surat)
              </label>
              <textarea
                rows={4}
                value={scopeText}
                onChange={(e) => setScopeText(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs bg-white"
              />
            </div>
          </div>

          {/* TABEL RINCIAN RUANG / LANTAI */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-neutral-900">
                Rincian Ukuran & Perhitungan Fee Desain
              </label>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    {
                      name: `Level 0${prev.length + 1}`,
                      dimNote: "",
                      area: 0,
                      pricePerM2: ratePerM2,
                    },
                  ])
                }
                className="px-2.5 py-1 text-[11px] border border-neutral-900 bg-white hover:bg-neutral-900 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus size={12} /> Tambah Baris Ruang
              </button>
            </div>

            <div className="border border-neutral-200 divide-y divide-neutral-200">
              {rows.map((r, idx) => {
                const sub = Math.round(
                  (Number(r.area) || 0) * (Number(r.pricePerM2) || 0)
                );
                return (
                  <div
                    key={idx}
                    className="p-2.5 grid grid-cols-12 gap-2 items-center bg-white"
                  >
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Level 01"
                      className="col-span-3 px-2 py-1.5 border border-neutral-300 text-xs"
                    />
                    <input
                      type="text"
                      value={r.dimNote}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, dimNote: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="5.3 x 6.3 (opsional)"
                      className="col-span-3 px-2 py-1.5 border border-neutral-300 text-xs"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={r.area}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, area: Number(e.target.value) || 0 }
                              : item
                          )
                        )
                      }
                      placeholder="Luas m²"
                      className="col-span-2 px-2 py-1.5 border border-neutral-300 text-xs"
                    />
                    <div className="col-span-3 text-right text-xs font-semibold text-neutral-900">
                      Rp {formatRupiah(sub)}
                    </div>
                    <button
                      type="button"
                      disabled={rows.length <= 1}
                      onClick={() =>
                        setRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 text-neutral-400 hover:text-rose-600 flex justify-center cursor-pointer disabled:opacity-30"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* TOTAL & PEMBULATAN / DISKON */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 items-center bg-neutral-50 border border-neutral-200 p-3.5">
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                  Harga Deal / Pembulatan Opsional (Kosongkan jika pakai total
                  asli)
                </label>
                <input
                  type="number"
                  value={dealTotalInput}
                  onChange={(e) => setDealTotalInput(e.target.value)}
                  placeholder={`Contoh: ${
                    Math.floor(rawTotal / 1000000) * 1000000
                  }`}
                  className="w-full px-3 py-1.5 bg-white border border-neutral-300 text-xs"
                />
              </div>
              <div className="text-left md:text-right">
                {hasRoundingOrDiscount && (
                  <p className="text-xs text-neutral-400 line-through">
                    Total Asli: Rp {formatRupiah(rawTotal)}
                  </p>
                )}
                <p className="text-base font-bold text-neutral-900">
                  Total Final: Rp {formatRupiah(finalTotal)},-
                </p>
              </div>
            </div>
          </div>

          {/* REKENING, TERMIN & KOP SURAT */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Rekening Transfer Pembayaran
              </label>
              <input
                type="text"
                value={bankInfo}
                onChange={(e) => setBankInfo(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Skema Termin Pembayaran
              </label>
              <select
                value={terminMode}
                onChange={(e) => setTerminMode(e.target.value as "2" | "3")}
                className="w-full px-3 py-2 border border-neutral-300 text-xs bg-white"
              >
                <option value="2">2 Termin — 50% DP / 50% Handover DED</option>
                <option value="3">
                  3 Termin — 30% DP / 40% ACC 3D / 30% Handover DED
                </option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={useKopBg}
              onChange={(e) => setUseKopBg(e.target.checked)}
              className="accent-neutral-900 cursor-pointer"
            />
            Gunakan Background Kop Surat 03 Atelier Duasisi (A4 Penuh)
          </label>
        </div>

        {/* FOOTER MODAL */}
        <div className="px-5 py-3.5 border-t border-neutral-200 bg-white flex flex-wrap justify-between items-center gap-2 shrink-0">
          <span className="text-[11px] text-neutral-500">
            Ruang tanda tangan & cap dikosongkan di atas nama{" "}
            <strong>Ar. M. Iswandi, ST., IAI.</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAndPrint}
              className="px-5 py-2 text-xs uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer size={14} />
              {saving ? "Menyimpan..." : "Simpan & Export PDF A4"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MODAL KONVERSI BRIEF KE PROYEK KANBAN (STERIL TANPA DATA FINANSIAL)
// ============================================================================
function ConvertToProjectModal({
  brief,
  existingProposal,
  onClose,
  onConverted,
}: {
  brief: any;
  existingProposal: any | null;
  onClose: () => void;
  onConverted: () => void;
}) {
  const [projName, setProjName] = useState(
    brief.category === "commercial" && brief.details && brief.details.brandName
      ? brief.details.brandName
      : `${brief.clientName} — ${brief.city}`
  );
  const [pkgId, setPkgId] = useState<PackageId>(
    (existingProposal && existingProposal.packageId) ||
      suggestPackageFromScope(brief.serviceScope)
  );
  const [driveLink, setDriveLink] = useState(brief.driveDocLink || "");
  const [saving, setSaving] = useState(false);

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    try {
      setSaving(true);
      const pkgPayload = buildPackagePayload(pkgId, "pra_desain");
      const pkgMeta = PACKAGE_OPTIONS.find((p) => p.id === pkgId);

      // Ringkasan teknis BERSIH — tidak menyertakan anggaran, harga/m2, atau total fee
      const techLines: string[] = [
        `${brief.categoryLabel} • ${brief.workType} (${brief.serviceScope})`,
        `Lokasi: ${brief.city}${brief.district ? `, ${brief.district}` : ""}`,
      ];
      if (!brief.needMeasureHelp && brief.buildingArea) {
        techLines.push(`Luas rencana: ± ${brief.buildingArea} m²`);
      }
      if (
        brief.details &&
        brief.details.styles &&
        brief.details.styles.length > 0
      ) {
        techLines.push(`Gaya: ${brief.details.styles.join(", ")}`);
      }
      if (brief.visualRefLink) {
        techLines.push(`Referensi: ${brief.visualRefLink}`);
      }

      await addDoc(collection(db, "projects"), {
        name: projName.trim(),
        titleColor: "#171717",
        category: pkgMeta ? pkgMeta.shortGroup : "Architecture & Interior",
        ...pkgPayload,
        status: "Fase 01: Pra-Desain",
        progress: 0,
        team: "Tim Studio Utama",
        assignedEmails: [],
        driveLink: driveLink.trim() || "https://drive.google.com",
        desc: techLines.join(" | "),
        sourceBriefId: brief.id,
      });

      await updateDoc(doc(db, "client_briefs", brief.id), {
        status: "Deal / Jadi Proyek",
      });

      alert(
        `Proyek "${projName.trim()}" berhasil ditambahkan ke Papan Kanban (Fase 01: Pra-Desain) tanpa menyertakan data harga/anggaran.`
      );
      onConverted();
    } catch (err) {
      console.error("Gagal membuat proyek dari brief:", err);
      alert("Gagal membuat proyek. Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-300 w-full max-w-md p-6 space-y-4 shadow-2xl">
        <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
          <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900">
            Jadikan Proyek di Kanban
          </h4>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-neutral-600 bg-emerald-50 border border-emerald-200 p-3">
          Hanya informasi teknis (nama proyek, paket, lokasi, gaya, referensi)
          yang masuk ke Papan Kanban. Anggaran klien, harga/m², dan surat
          penawaran <strong>tidak disalin</strong> agar tetap privat untuk
          Admin.
        </p>

        <form onSubmit={handleConvert} className="space-y-4">
          <div>
            <label className="block text-xs text-neutral-600 mb-1">
              Nama Proyek di Kanban
            </label>
            <input
              type="text"
              required
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-600 mb-1">
              Jenis Paket Desain (Checklist % Otomatis)
            </label>
            <select
              value={pkgId}
              onChange={(e) => setPkgId(e.target.value as PackageId)}
              className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white"
            >
              {PACKAGE_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} (Revisi {p.maxRevisions}x)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-neutral-600 mb-1">
              Link Folder Google Drive Proyek (Opsional)
            </label>
            <input
              type="url"
              value={driveLink}
              onChange={(e) => setDriveLink(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/..."
              className="w-full px-3 py-2 border border-neutral-300 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? "Memproses..." : "Buat Proyek di Kanban"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
