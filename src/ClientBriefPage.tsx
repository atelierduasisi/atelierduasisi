import React, { useState, useEffect, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  CheckCircle2,
  Upload,
  Trash2,
  Plus,
  Minus,
  Send,
  AlertCircle,
  ExternalLink,
  Building,
  Briefcase,
  Users,
  FileText,
} from "lucide-react";
import { db } from "./firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";

const DRAFT_STORAGE_KEY = "atelier_duasisi_client_brief_v1";
const STUDIO_WA_NUMBER = "6285121554122";

export type BriefCategoryId = "private_residence" | "commercial" | "pengabdian";

interface BriefPhoto {
  name: string;
  dataUrl: string;
}

interface AreaRow {
  label: string;
  dimNote: string;
  area: string;
}

interface BriefFormState {
  // Tahap 1
  clientName: string;
  whatsapp: string;
  email: string;
  city: string;
  district: string;
  category: BriefCategoryId | "";
  workType: string;
  serviceScope: string;
  landStatus: string;
  needMeasureHelp: boolean;
  landArea: string;
  buildingArea: string;
  levelBreakdown: AreaRow[];

  // Tahap 2 - Private Residence
  resHomeType: string;
  resOccupants: string;
  resBedrooms: number;
  resBathrooms: number;
  resCarport: number;
  resExtraRooms: string[];
  resStyles: string[];
  resSpecialNeeds: string;

  // Tahap 2 - Commercial
  comSubCategory: string;
  comBrandName: string;
  comTargetMarket: string;
  comBrandStatus: string;
  comSeatingPax: string;
  comDineVsTakeaway: string;
  comKitchenStorage: string;
  comHotelUnits: string;
  comHotelFacilities: string;
  comRetailDisplay: string;
  comUtilities: string;
  comTargetOpening: string;

  // Tahap 2 - Pengabdian
  relScope: string;
  relDailyCapacity: string;
  relPeakCapacity: string;
  relFacilities: string[];
  relThermal: string;
  relLandLegal: string;
  relRepresentative: string;
  relExecutionScheme: string;

  // Tahap 3
  photos: BriefPhoto[];
  pdfName: string;
  pdfDataUrl: string;
  driveDocLink: string;
  visualRefLink: string;
  constructionBudget: string;
  additionalNotes: string;
}

const INITIAL_FORM: BriefFormState = {
  clientName: "",
  whatsapp: "",
  email: "",
  city: "",
  district: "",
  category: "",
  workType: "Bangun Baru dari Nol",
  serviceScope: "Arsitektur + Interior",
  landStatus: "Lahan kosong siap bangun",
  needMeasureHelp: false,
  landArea: "",
  buildingArea: "",
  levelBreakdown: [],

  resHomeType: "Rumah tinggal utama",
  resOccupants: "",
  resBedrooms: 3,
  resBathrooms: 2,
  resCarport: 1,
  resExtraRooms: [],
  resStyles: [],
  resSpecialNeeds: "",

  comSubCategory: "Food & Beverage (Cafe, Resto, Coffee Shop)",
  comBrandName: "",
  comTargetMarket: "",
  comBrandStatus: "Belum ada / perlu perumusan konsep",
  comSeatingPax: "",
  comDineVsTakeaway: "",
  comKitchenStorage: "",
  comHotelUnits: "",
  comHotelFacilities: "",
  comRetailDisplay: "",
  comUtilities: "",
  comTargetOpening: "",

  relScope: "Pembangunan baru dari nol",
  relDailyCapacity: "",
  relPeakCapacity: "",
  relFacilities: [],
  relThermal: "Prioritas penghawaan & pencahayaan alami (hemat listrik)",
  relLandLegal: "Tanah Wakaf",
  relRepresentative: "",
  relExecutionScheme: "Dibangun bertahap menyesuaikan penggalangan dana/wakaf",

  photos: [],
  pdfName: "",
  pdfDataUrl: "",
  driveDocLink: "",
  visualRefLink: "",
  constructionBudget: "",
  additionalNotes: "",
};

const RES_EXTRA_ROOM_OPTIONS = [
  "Ruang Kerja (WFH)",
  "Musala",
  "Dapur Bersih",
  "Dapur Kotor",
  "Area Servis & Jemur",
  "Taman Dalam / Courtyard",
  "Akses Ramah Lansia",
  "Ruang Tamu Terpisah",
];

const RES_STYLE_OPTIONS = [
  "Tropis Modern",
  "Minimalis Hangat",
  "Japandi",
  "Industrial",
  "Kontemporer",
  "Terbuka pada rekomendasi arsitek",
];

const COM_SUBCATEGORIES = [
  "Food & Beverage (Cafe, Resto, Coffee Shop)",
  "Mix F&B / Creative Space",
  "Food Stand / Booth / Grab-and-Go",
  "Hotel / Villa / Penginapan",
  "Mini Market / Retail",
];

const REL_FACILITY_OPTIONS = [
  "Area Wudhu & Toilet Terpisah (Pria & Wanita)",
  "Akses Ramah Lansia / Kursi Roda",
  "Ruang Takmir / Marbot",
  "Gudang Perlengkapan",
  "Area Parkir",
  "Ruang Serbaguna / TPA",
];

function getDynamicBudgetOptions(form: BriefFormState): string[] {
  if (
    form.workType === "Renovasi Sebagian (Fasad / Interior)" ||
    form.serviceScope === "Desain Interior Saja"
  ) {
    return [
      "< Rp 100 Juta",
      "Rp 100 – 250 Juta",
      "Rp 250 – 500 Juta",
      "Rp 500 Juta – 1 Miliar",
      "> Rp 1 Miliar",
      "Belum pasti / Butuh estimasi arsitek",
    ];
  }
  if (form.category === "pengabdian") {
    return [
      "< Rp 250 Juta",
      "Rp 250 – 750 Juta",
      "Rp 750 Juta – 2 Miliar",
      "> Rp 2 Miliar",
      "Bertahap sesuai penggalangan dana / wakaf",
      "Belum pasti / Butuh estimasi arsitek",
    ];
  }
  if (form.category === "commercial") {
    if (
      form.comSubCategory === "Hotel / Villa / Penginapan" ||
      form.comSubCategory === "Mix F&B / Creative Space"
    ) {
      return [
        "< Rp 500 Juta",
        "Rp 500 Juta – 1,5 Miliar",
        "Rp 1,5 – 3 Miliar",
        "Rp 3 – 7 Miliar",
        "> Rp 7 Miliar",
        "Belum pasti / Butuh estimasi arsitek",
      ];
    }
    return [
      "< Rp 150 Juta",
      "Rp 150 – 350 Juta",
      "Rp 350 – 750 Juta",
      "Rp 750 Juta – 1,5 Miliar",
      "> Rp 1,5 Miliar",
      "Belum pasti / Butuh estimasi arsitek",
    ];
  }
  return [
    "< Rp 350 Juta",
    "Rp 350 – 700 Juta",
    "Rp 700 Juta – 1,5 Miliar",
    "Rp 1,5 – 3 Miliar",
    "> Rp 3 Miliar",
    "Belum pasti / Butuh estimasi arsitek",
  ];
}

function compressBriefPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file foto"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Format foto tidak didukung"));
      img.onload = () => {
        let w = img.naturalWidth || 800;
        let h = img.naturalHeight || 600;
        const maxSide = 960;
        if (w > maxSide || h > maxSide) {
          if (w >= h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia"));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.72;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length > 180000 && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        resolve(dataUrl);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function ClientBriefPage({ onBack }: { onBack?: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<BriefFormState>(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...INITIAL_FORM,
          ...parsed,
          photos: [],
          pdfDataUrl: "",
          pdfName: "",
        };
      }
    } catch {
      // Abaikan jika storage tidak tersedia
    }
    return INITIAL_FORM;
  });

  const [submitting, setSubmitting] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{
    id: string;
    waUrl: string;
    needsMeetingFirst: boolean;
  } | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-save teks draft di browser agar tidak hilang saat klien ganti tab di HP
  useEffect(() => {
    try {
      const toSave = { ...form, photos: [], pdfDataUrl: "", pdfName: "" };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // Abaikan jika kuota storage penuh
    }
  }, [form]);

  const isRenovation =
    form.workType === "Renovasi Total" ||
    form.workType === "Renovasi Sebagian (Fasad / Interior)";

  const toggleArrayItem = (
    field: "resExtraRooms" | "resStyles" | "relFacilities",
    value: string
  ) => {
    setForm((prev) => {
      const arr = prev[field];
      const exists = arr.indexOf(value) !== -1;
      return {
        ...prev,
        [field]: exists ? arr.filter((v) => v !== value) : [...arr, value],
      };
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remaining = Math.max(0, 3 - form.photos.length);
    if (remaining === 0) {
      alert(
        "Maksimal 3 foto langsung. Untuk foto lebih banyak, tempelkan link Google Drive."
      );
      e.target.value = "";
      return;
    }

    const picked = files.slice(0, remaining);
    const added: BriefPhoto[] = [];
    for (let i = 0; i < picked.length; i++) {
      try {
        const dataUrl = await compressBriefPhoto(picked[i]);
        added.push({ name: picked[i].name, dataUrl });
      } catch (err) {
        console.error(err);
      }
    }
    if (added.length > 0) {
      setForm((prev) => ({ ...prev, photos: [...prev.photos, ...added] }));
    }
    e.target.value = "";
  };

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 350000) {
      alert(
        "Ukuran file PDF melebihi 350 KB. Mohon unggah ke Google Drive lalu tempelkan link-nya di kolom tautan di bawah agar pengiriman tetap lancar."
      );
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        pdfName: file.name,
        pdfDataUrl: String(reader.result || ""),
      }));
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const addLevelRow = () => {
    setForm((prev) => ({
      ...prev,
      levelBreakdown: [
        ...prev.levelBreakdown,
        {
          label: `Level 0${prev.levelBreakdown.length + 1}`,
          dimNote: "",
          area: "",
        },
      ],
    }));
  };

  const updateLevelRow = (idx: number, patch: Partial<AreaRow>) => {
    setForm((prev) => ({
      ...prev,
      levelBreakdown: prev.levelBreakdown.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      ),
    }));
  };

  const removeLevelRow = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      levelBreakdown: prev.levelBreakdown.filter((_, i) => i !== idx),
    }));
  };

  const validateStep1 = (): boolean => {
    if (!form.clientName.trim()) {
      alert("Mohon isi Nama Lengkap Anda.");
      return false;
    }
    if (!form.whatsapp.trim()) {
      alert("Mohon isi Nomor WhatsApp aktif Anda.");
      return false;
    }
    if (!form.city.trim()) {
      alert("Mohon isi Kota/Kabupaten lokasi proyek.");
      return false;
    }
    if (!form.category) {
      alert("Mohon pilih Kategori Bangunan terlebih dahulu.");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (step === 2) {
      setStep(3);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    try {
      setSubmitting(true);
      const needsMeetingFirst =
        isRenovation ||
        form.needMeasureHelp ||
        (!form.buildingArea.trim() && form.levelBreakdown.length === 0);

      const initialStatus = needsMeetingFirst
        ? "Perlu Meeting & Ukur"
        : "Siap Penawaran";

      const categoryLabel =
        form.category === "private_residence"
          ? "Private Residence"
          : form.category === "commercial"
          ? "Commercial"
          : "Pengabdian (Masjid / Rumah Ibadah)";

      const cleanLevels = form.levelBreakdown.filter(
        (r) => r.label.trim() || r.area.trim()
      );

      const now = new Date();
      const docRef = await addDoc(collection(db, "client_briefs"), {
        clientName: form.clientName.trim(),
        whatsapp: form.whatsapp.trim(),
        email: form.email.trim(),
        city: form.city.trim(),
        district: form.district.trim(),
        category: form.category,
        categoryLabel,
        workType: form.workType,
        serviceScope: form.serviceScope,
        landStatus: form.landStatus,
        needMeasureHelp: form.needMeasureHelp,
        landArea: form.landArea.trim(),
        buildingArea: form.buildingArea.trim(),
        levelBreakdown: cleanLevels,

        details:
          form.category === "private_residence"
            ? {
                homeType: form.resHomeType,
                occupants: form.resOccupants.trim(),
                bedrooms: form.resBedrooms,
                bathrooms: form.resBathrooms,
                carport: form.resCarport,
                extraRooms: form.resExtraRooms,
                styles: form.resStyles,
                specialNeeds: form.resSpecialNeeds.trim(),
              }
            : form.category === "commercial"
            ? {
                subCategory: form.comSubCategory,
                brandName: form.comBrandName.trim(),
                targetMarket: form.comTargetMarket.trim(),
                brandStatus: form.comBrandStatus,
                seatingPax: form.comSeatingPax.trim(),
                dineVsTakeaway: form.comDineVsTakeaway.trim(),
                kitchenStorage: form.comKitchenStorage.trim(),
                hotelUnits: form.comHotelUnits.trim(),
                hotelFacilities: form.comHotelFacilities.trim(),
                retailDisplay: form.comRetailDisplay.trim(),
                utilities: form.comUtilities.trim(),
                targetOpening: form.comTargetOpening.trim(),
              }
            : {
                scope: form.relScope,
                dailyCapacity: form.relDailyCapacity.trim(),
                peakCapacity: form.relPeakCapacity.trim(),
                facilities: form.relFacilities,
                thermal: form.relThermal,
                landLegal: form.relLandLegal,
                representative: form.relRepresentative.trim(),
                executionScheme: form.relExecutionScheme,
              },

        photos: form.photos,
        pdfName: form.pdfName,
        pdfDataUrl: form.pdfDataUrl,
        driveDocLink: form.driveDocLink.trim(),
        visualRefLink: form.visualRefLink.trim(),
        constructionBudget:
          form.constructionBudget || "Belum pasti / Butuh estimasi arsitek",
        additionalNotes: form.additionalNotes.trim(),

        needsMeetingFirst,
        meetingCompleted: false,
        status: initialStatus,
        createdAtStr: now.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        createdAtMs: now.getTime(),
        createdAt: serverTimestamp(),
      });

      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Abaikan
      }

      const sizeText = form.needMeasureHelp
        ? "Butuh bantuan arsitek ukur ulang"
        : form.buildingArea.trim()
        ? `± ${form.buildingArea.trim()} m²`
        : "Belum ditentukan";

      const waLines = [
        "Halo Atelier Duasisi, saya baru saja mengisi Kuesioner Proyek di website.",
        "",
        `• Nama: ${form.clientName.trim()}`,
        `• Kategori: ${categoryLabel}`,
        `• Pekerjaan: ${form.workType} (${form.serviceScope})`,
        `• Lokasi: ${form.city.trim()}${
          form.district.trim() ? `, ${form.district.trim()}` : ""
        }`,
        `• Estimasi Luas: ${sizeText}`,
        "",
        "Mohon info jadwal diskusi/tindak lanjut selanjutnya. Terima kasih.",
      ];
      const waUrl = `https://wa.me/${STUDIO_WA_NUMBER}?text=${encodeURIComponent(
        waLines.join("\n")
      )}`;

      setSubmittedInfo({
        id: docRef.id,
        waUrl,
        needsMeetingFirst,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Gagal mengirim kuesioner klien:", err);
      alert(
        "Gagal mengirim kuesioner. Pastikan koneksi internet stabil atau kurangi ukuran lampiran lalu coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================================================
  // HALAMAN KONFIRMASI BERHASIL DIKIRIM
  // ============================================================================
  if (submittedInfo) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-20 text-center space-y-6 select-text">
        <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
          <CheckCircle2 size={32} />
        </div>
        <div className="space-y-2">
          <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400 block">
            Brief Proyek Diterima
          </span>
          <h2 className="text-2xl md:text-3xl font-light text-neutral-900">
            Terima Kasih, {form.clientName}
          </h2>
          <p className="text-sm text-neutral-600 leading-relaxed max-w-lg mx-auto pt-1">
            Data kebutuhan proyek Anda sudah tersimpan aman di sistem{" "}
            <strong>Atelier Duasisi</strong>.
            {submittedInfo.needsMeetingFirst
              ? " Karena proyek Anda melibatkan renovasi / perlu pengukuran ulang, tim arsitek kami akan segera menjadwalkan sesi meeting & survei lokasi terlebih dahulu sebelum menyusun penawaran desain."
              : " Tim Principal Architect kami akan meninjau brief Anda dan segera menghubungi Anda untuk diskusi awal serta pengiriman surat penawaran desain."}
          </p>
        </div>

        <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href={submittedInfo.waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 text-xs uppercase tracking-[0.18em] font-semibold inline-flex items-center justify-center gap-2 transition-all"
          >
            Konfirmasi via WhatsApp <ExternalLink size={14} />
          </a>
          <button
            type="button"
            onClick={() => {
              setSubmittedInfo(null);
              setForm(INITIAL_FORM);
              setStep(1);
              if (onBack) onBack();
            }}
            className="w-full sm:w-auto border border-neutral-300 hover:border-neutral-900 text-neutral-800 px-6 py-3 text-xs uppercase tracking-[0.18em] font-medium cursor-pointer"
          >
            Kembali ke Beranda
          </button>
        </div>
      </div>
    );
  }

  const budgetOptions = getDynamicBudgetOptions(form);
  const isFnBType =
    form.comSubCategory === "Food & Beverage (Cafe, Resto, Coffee Shop)" ||
    form.comSubCategory === "Mix F&B / Creative Space" ||
    form.comSubCategory === "Food Stand / Booth / Grab-and-Go";

  return (
    <div className="max-w-4xl mx-auto px-5 md:px-10 py-12 md:py-16 select-text">
      {/* HEADER KUESIONER */}
      <div className="border-b border-neutral-200 pb-8 mb-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400">
            Client Project Brief — Atelier Duasisi
          </span>
          <span className="text-[11px] text-neutral-500 bg-neutral-100 px-2.5 py-1 border border-neutral-200">
            Langkah {step} dari 3 • Estimasi ± 3 Menit
          </span>
        </div>
        <h2 className="text-2xl md:text-4xl font-light text-neutral-900 tracking-tight">
          Kuesioner Perencanaan Proyek
        </h2>
        <p className="text-xs md:text-sm text-neutral-500 font-light max-w-2xl leading-relaxed">
          Ceritakan gambaran singkat kebutuhan ruang Anda. Informasi ini
          membantu kami memahami karakter proyek sejak awal agar sesi konsultasi
          pertama berjalan lebih terarah.
        </p>

        {/* STEPPER INDICATOR */}
        <div className="grid grid-cols-3 gap-2 pt-4">
          {[
            { num: 1, title: "Informasi & Lingkup" },
            { num: 2, title: "Detail Kebutuhan" },
            { num: 3, title: "Referensi & Anggaran" },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step) setStep(s.num as 1 | 2 | 3);
              }}
              className={`text-left p-3 border transition-all ${
                step === s.num
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : step > s.num
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 cursor-pointer"
                  : "border-neutral-200 bg-neutral-50 text-neutral-400 cursor-default"
              }`}
            >
              <span className="text-[10px] uppercase tracking-wider block opacity-75">
                Tahap 0{s.num}
              </span>
              <span className="text-xs font-medium mt-0.5 block truncate">
                {s.title}
              </span>
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* ================================================================ */}
        {/* TAHAP 1: INFORMASI DASAR & LINGKUP PROYEK                        */}
        {/* ================================================================ */}
        {step === 1 && (
          <div className="space-y-8">
            {/* DATA KONTAK */}
            <section className="space-y-4">
              <h3 className="text-xs uppercase tracking-[0.2em] font-semibold text-neutral-900 border-b border-neutral-200 pb-2">
                1. Data Kontak & Lokasi Proyek
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-neutral-700 mb-1.5 font-medium">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.clientName}
                    onChange={(e) =>
                      setForm({ ...form, clientName: e.target.value })
                    }
                    placeholder="Contoh: Bpk. Hendri"
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-700 mb-1.5 font-medium">
                    Nomor WhatsApp Aktif *
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.whatsapp}
                    onChange={(e) =>
                      setForm({ ...form, whatsapp: e.target.value })
                    }
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-700 mb-1.5 font-medium">
                    Alamat Email
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    placeholder="nama@email.com"
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-neutral-700 mb-1.5 font-medium">
                    Kota / Kabupaten *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Contoh: Kota Pekanbaru, Riau"
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-700 mb-1.5 font-medium">
                    Area / Kecamatan
                  </label>
                  <input
                    type="text"
                    value={form.district}
                    onChange={(e) =>
                      setForm({ ...form, district: e.target.value })
                    }
                    placeholder="Contoh: Marpoyan Damai / Panam / Sudirman"
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
              </div>
            </section>

            {/* KATEGORI BANGUNAN */}
            <section className="space-y-4">
              <h3 className="text-xs uppercase tracking-[0.2em] font-semibold text-neutral-900 border-b border-neutral-200 pb-2">
                2. Kategori Bangunan *
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    id: "private_residence" as BriefCategoryId,
                    title: "Private Residence",
                    sub: "Rumah tinggal, rumah tumbuh, atau villa pribadi",
                    icon: Building,
                  },
                  {
                    id: "commercial" as BriefCategoryId,
                    title: "Commercial",
                    sub: "Cafe, resto, creative space, booth, hotel, retail",
                    icon: Briefcase,
                  },
                  {
                    id: "pengabdian" as BriefCategoryId,
                    title: "Pengabdian",
                    sub: "Masjid, musholla, atau fasilitas rumah ibadah",
                    icon: Users,
                  },
                ].map((cat) => {
                  const IconComp = cat.icon;
                  const active = form.category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          category: cat.id,
                          constructionBudget: "",
                        })
                      }
                      className={`text-left p-5 border transition-all cursor-pointer space-y-2 ${
                        active
                          ? "border-neutral-900 bg-neutral-900 text-white shadow-md"
                          : "border-neutral-200 bg-white hover:border-neutral-900 text-neutral-900"
                      }`}
                    >
                      <IconComp
                        size={20}
                        className={active ? "text-white" : "text-neutral-500"}
                      />
                      <div className="font-semibold text-sm">{cat.title}</div>
                      <p
                        className={`text-xs leading-relaxed ${
                          active ? "text-neutral-300" : "text-neutral-500"
                        }`}
                      >
                        {cat.sub}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* JENIS PEKERJAAN, LINGKUP JASA & STATUS LAHAN */}
            <section className="space-y-5">
              <h3 className="text-xs uppercase tracking-[0.2em] font-semibold text-neutral-900 border-b border-neutral-200 pb-2">
                3. Lingkup Pekerjaan & Estimasi Ukuran
              </h3>

              <div className="space-y-2">
                <label className="block text-xs text-neutral-700 font-medium">
                  Jenis Pekerjaan
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    "Bangun Baru dari Nol",
                    "Renovasi Total",
                    "Renovasi Sebagian (Fasad / Interior)",
                  ].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setForm({ ...form, workType: opt })}
                      className={`px-3.5 py-2.5 border text-xs font-medium text-left cursor-pointer transition-all ${
                        form.workType === opt
                          ? "bg-neutral-900 text-white border-neutral-900"
                          : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                {isRenovation && (
                  <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2 mt-2">
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                    <span>
                      Untuk pekerjaan <strong>Renovasi</strong>, tim arsitek
                      akan menjadwalkan sesi{" "}
                      <strong>Meeting & Survei Pengukuran Lokasi</strong>{" "}
                      terlebih dahulu sebelum ukuran riil disepakati dan surat
                      penawaran desain diterbitkan.
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-xs text-neutral-700 font-medium">
                    Lingkup Jasa yang Dibutuhkan
                  </label>
                  <div className="flex flex-col gap-2">
                    {[
                      "Desain Arsitektur Saja",
                      "Desain Interior Saja",
                      "Arsitektur + Interior",
                    ].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setForm({ ...form, serviceScope: opt })}
                        className={`px-3.5 py-2.5 border text-xs font-medium text-left cursor-pointer flex items-center justify-between ${
                          form.serviceScope === opt
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                        }`}
                      >
                        <span>{opt}</span>
                        {form.serviceScope === opt && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs text-neutral-700 font-medium">
                    Status Lahan / Bangunan
                  </label>
                  <div className="flex flex-col gap-2">
                    {[
                      "Lahan kosong siap bangun",
                      "Bangunan eksisting milik sendiri",
                      "Bangunan sewa (ruko / lahan)",
                      "Masih tahap survei lokasi",
                    ].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setForm({ ...form, landStatus: opt })}
                        className={`px-3.5 py-2.5 border text-xs font-medium text-left cursor-pointer flex items-center justify-between ${
                          form.landStatus === opt
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                        }`}
                      >
                        <span>{opt}</span>
                        {form.landStatus === opt && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* ESTIMASI LUAS + OPSI RAGU / BUTUH BANTUAN UKUR ULANG */}
              <div className="bg-neutral-50 border border-neutral-200 p-4 md:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-900">
                      Estimasi Luas Lahan & Bangunan (m²)
                    </label>
                    <p className="text-[11px] text-neutral-500">
                      Isi perkiraan ukuran jika sudah ada, atau centang opsi
                      ukur ulang jika belum yakin.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-neutral-300 text-xs font-medium text-neutral-800 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={form.needMeasureHelp}
                      onChange={(e) =>
                        setForm({ ...form, needMeasureHelp: e.target.checked })
                      }
                      className="accent-neutral-900 cursor-pointer"
                    />
                    Ragu ukuran / Butuh bantuan arsitek ukur ulang
                  </label>
                </div>

                {!form.needMeasureHelp ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-neutral-600 mb-1">
                          Perkiraan Luas Lahan (m²)
                        </label>
                        <input
                          type="text"
                          value={form.landArea}
                          onChange={(e) =>
                            setForm({ ...form, landArea: e.target.value })
                          }
                          placeholder="Contoh: 120 atau 8 x 15"
                          className="w-full px-3.5 py-2 bg-white border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-neutral-600 mb-1">
                          Perkiraan Luas Bangunan Direncanakan (m²)
                        </label>
                        <input
                          type="text"
                          value={form.buildingArea}
                          onChange={(e) =>
                            setForm({ ...form, buildingArea: e.target.value })
                          }
                          placeholder="Contoh: 90"
                          className="w-full px-3.5 py-2 bg-white border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                        />
                      </div>
                    </div>

                    {/* Rincian per lantai opsional */}
                    <div className="pt-2 border-t border-neutral-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-neutral-600">
                          Ingin merinci luas per lantai / area? (Opsional)
                        </span>
                        <button
                          type="button"
                          onClick={addLevelRow}
                          className="text-[11px] font-medium text-neutral-900 border border-neutral-300 bg-white hover:bg-neutral-100 px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} /> Tambah Lantai / Area
                        </button>
                      </div>

                      {form.levelBreakdown.map((row, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-12 gap-2 items-center"
                        >
                          <input
                            type="text"
                            value={row.label}
                            onChange={(e) =>
                              updateLevelRow(idx, { label: e.target.value })
                            }
                            placeholder="Level 01"
                            className="col-span-4 px-2.5 py-1.5 bg-white border border-neutral-300 text-xs"
                          />
                          <input
                            type="text"
                            value={row.dimNote}
                            onChange={(e) =>
                              updateLevelRow(idx, { dimNote: e.target.value })
                            }
                            placeholder="Ukuran (mis. 5.3 x 6.3)"
                            className="col-span-4 px-2.5 py-1.5 bg-white border border-neutral-300 text-xs"
                          />
                          <input
                            type="number"
                            step="0.5"
                            value={row.area}
                            onChange={(e) =>
                              updateLevelRow(idx, { area: e.target.value })
                            }
                            placeholder="Luas m²"
                            className="col-span-3 px-2.5 py-1.5 bg-white border border-neutral-300 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => removeLevelRow(idx)}
                            className="col-span-1 text-neutral-400 hover:text-rose-600 flex justify-center cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-neutral-600 bg-white border border-neutral-200 p-3">
                    Baik, bagian ukuran dilewati. Tim kami akan menjadwalkan
                    bantuan pengukuran ulang di lokasi bersama Anda.
                  </p>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAHAP 2: PERTANYAAN SPESIFIK PER KATEGORI                        */}
        {/* ================================================================ */}
        {step === 2 && form.category === "private_residence" && (
          <div className="space-y-6">
            <h3 className="text-xs uppercase tracking-[0.2em] font-semibold text-neutral-900 border-b border-neutral-200 pb-2">
              Detail Kebutuhan — Private Residence
            </h3>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                Tipe Hunian
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  "Rumah tinggal utama",
                  "Rumah singgah / villa pribadi",
                  "Konsep rumah tumbuh (dibangun bertahap)",
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setForm({ ...form, resHomeType: opt })}
                    className={`px-3.5 py-2.5 border text-xs font-medium text-left cursor-pointer ${
                      form.resHomeType === opt
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Profil Penghuni (Saat ini & Rencana ke Depan)
              </label>
              <input
                type="text"
                value={form.resOccupants}
                onChange={(e) =>
                  setForm({ ...form, resOccupants: e.target.value })
                }
                placeholder="Contoh: Suami-istri, 2 anak (usia 5 & 2 tahun), orang tua sesekali menginap, 1 ART"
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
              />
            </div>

            {/* COUNTER RUANG UTAMA */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  key: "resBedrooms" as const,
                  label: "Kamar Tidur",
                  val: form.resBedrooms,
                },
                {
                  key: "resBathrooms" as const,
                  label: "Kamar Mandi",
                  val: form.resBathrooms,
                },
                {
                  key: "resCarport" as const,
                  label: "Kapasitas Carport (Mobil)",
                  val: form.resCarport,
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="p-3.5 border border-neutral-200 bg-neutral-50 flex items-center justify-between"
                >
                  <span className="text-xs font-medium text-neutral-800">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          [item.key]: Math.max(0, prev[item.key] - 1),
                        }))
                      }
                      className="w-7 h-7 border border-neutral-300 bg-white flex items-center justify-center cursor-pointer hover:bg-neutral-100"
                    >
                      <Minus size={13} />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold">
                      {item.val}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          [item.key]: Math.min(20, prev[item.key] + 1),
                        }))
                      }
                      className="w-7 h-7 border border-neutral-900 bg-neutral-900 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* CHIPS RUANG TAMBAHAN */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                Ruang Penunjang yang Dibutuhkan (Pilih semua yang sesuai)
              </label>
              <div className="flex flex-wrap gap-2">
                {RES_EXTRA_ROOM_OPTIONS.map((room) => {
                  const active = form.resExtraRooms.indexOf(room) !== -1;
                  return (
                    <button
                      key={room}
                      type="button"
                      onClick={() => toggleArrayItem("resExtraRooms", room)}
                      className={`px-3 py-1.5 text-xs border cursor-pointer transition-all ${
                        active
                          ? "bg-neutral-900 text-white border-neutral-900"
                          : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {room}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* GAYA DESAIN */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                Gaya Desain & Suasana yang Disukai
              </label>
              <div className="flex flex-wrap gap-2">
                {RES_STYLE_OPTIONS.map((st) => {
                  const active = form.resStyles.indexOf(st) !== -1;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => toggleArrayItem("resStyles", st)}
                      className={`px-3 py-1.5 text-xs border cursor-pointer transition-all ${
                        active
                          ? "bg-neutral-900 text-white border-neutral-900"
                          : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Kebiasaan & Kebutuhan Khusus
              </label>
              <textarea
                rows={3}
                value={form.resSpecialNeeds}
                onChange={(e) =>
                  setForm({ ...form, resSpecialNeeds: e.target.value })
                }
                placeholder="Contoh: Sering menerima tamu keluarga besar, koleksi sepeda/motor, butuh akses tanpa banyak tangga, atau prioritas privasi tinggi dari jalan..."
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
              />
            </div>
          </div>
        )}

        {step === 2 && form.category === "commercial" && (
          <div className="space-y-6">
            <h3 className="text-xs uppercase tracking-[0.2em] font-semibold text-neutral-900 border-b border-neutral-200 pb-2">
              Detail Kebutuhan — Commercial Space
            </h3>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                Sub-Kategori Usaha
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {COM_SUBCATEGORIES.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        comSubCategory: sub,
                        constructionBudget: "",
                      })
                    }
                    className={`px-3.5 py-2.5 border text-xs font-medium text-left cursor-pointer ${
                      form.comSubCategory === sub
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Nama Usaha / Brand
                </label>
                <input
                  type="text"
                  value={form.comBrandName}
                  onChange={(e) =>
                    setForm({ ...form, comBrandName: e.target.value })
                  }
                  placeholder="Contoh: Kopi Nusantara"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Target Pasar Utama
                </label>
                <input
                  type="text"
                  value={form.comTargetMarket}
                  onChange={(e) =>
                    setForm({ ...form, comTargetMarket: e.target.value })
                  }
                  placeholder="Contoh: Mahasiswa, pekerja WFC, keluarga muda"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                Status Identitas / Brand Guideline
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  "Sudah punya brand guideline lengkap",
                  "Baru ada logo & palet warna",
                  "Belum ada / perlu perumusan konsep",
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setForm({ ...form, comBrandStatus: opt })}
                    className={`px-3 py-2 border text-xs font-medium text-left cursor-pointer ${
                      form.comBrandStatus === opt
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {/* ALUR OPERASIONAL DINAMIS PER SUB-KATEGORI */}
            {isFnBType && (
              <div className="bg-neutral-50 border border-neutral-200 p-4 space-y-4">
                <p className="text-xs font-semibold text-neutral-900">
                  Kapasitas & Alur Operasional ({form.comSubCategory})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Target Kapasitas Duduk (Pax)
                    </label>
                    <input
                      type="text"
                      value={form.comSeatingPax}
                      onChange={(e) =>
                        setForm({ ...form, comSeatingPax: e.target.value })
                      }
                      placeholder="Contoh: 40–60 orang (indoor & outdoor)"
                      className="w-full px-3 py-2 bg-white border border-neutral-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Proporsi Dine-in vs Takeaway / Ojek Online
                    </label>
                    <input
                      type="text"
                      value={form.comDineVsTakeaway}
                      onChange={(e) =>
                        setForm({ ...form, comDineVsTakeaway: e.target.value })
                      }
                      placeholder="Contoh: 70% dine-in, 30% takeaway/ojol"
                      className="w-full px-3 py-2 bg-white border border-neutral-300 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Kebutuhan Dapur / Bar (Back of House) & Penyimpanan Stok
                  </label>
                  <input
                    type="text"
                    value={form.comKitchenStorage}
                    onChange={(e) =>
                      setForm({ ...form, comKitchenStorage: e.target.value })
                    }
                    placeholder="Contoh: Slow bar + mesin espresso, dapur ringan, gudang kering & freezer"
                    className="w-full px-3 py-2 bg-white border border-neutral-300 text-sm"
                  />
                </div>
              </div>
            )}

            {form.comSubCategory === "Hotel / Villa / Penginapan" && (
              <div className="bg-neutral-50 border border-neutral-200 p-4 space-y-4">
                <p className="text-xs font-semibold text-neutral-900">
                  Kapasitas & Fasilitas (Hotel / Villa / Penginapan)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Jumlah Unit & Tipe Kamar
                    </label>
                    <input
                      type="text"
                      value={form.comHotelUnits}
                      onChange={(e) =>
                        setForm({ ...form, comHotelUnits: e.target.value })
                      }
                      placeholder="Contoh: 12 kamar (8 Deluxe, 4 Suite)"
                      className="w-full px-3 py-2 bg-white border border-neutral-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Fasilitas Bersama
                    </label>
                    <input
                      type="text"
                      value={form.comHotelFacilities}
                      onChange={(e) =>
                        setForm({ ...form, comHotelFacilities: e.target.value })
                      }
                      placeholder="Contoh: Resepsionis, kolam renang, area makan, parkir"
                      className="w-full px-3 py-2 bg-white border border-neutral-300 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {form.comSubCategory === "Mini Market / Retail" && (
              <div className="bg-neutral-50 border border-neutral-200 p-4 space-y-3">
                <p className="text-xs font-semibold text-neutral-900">
                  Tata Ruang Operasional (Mini Market / Retail)
                </p>
                <textarea
                  rows={2}
                  value={form.comRetailDisplay}
                  onChange={(e) =>
                    setForm({ ...form, comRetailDisplay: e.target.value })
                  }
                  placeholder="Jelaskan perkiraan luas area rak display, posisi kasir, ruang gudang stok, dan akses bongkar muat barang..."
                  className="w-full px-3 py-2 bg-white border border-neutral-300 text-sm"
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Kebutuhan Teknis & Utilitas
                </label>
                <input
                  type="text"
                  value={form.comUtilities}
                  onChange={(e) =>
                    setForm({ ...form, comUtilities: e.target.value })
                  }
                  placeholder="Daya listrik, air, IPAL / grease trap, aturan pemilik ruko..."
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Target Waktu Operasional / Soft Opening
                </label>
                <input
                  type="text"
                  value={form.comTargetOpening}
                  onChange={(e) =>
                    setForm({ ...form, comTargetOpening: e.target.value })
                  }
                  placeholder="Contoh: 4 bulan lagi / Bulan Oktober 2027"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && form.category === "pengabdian" && (
          <div className="space-y-6">
            <h3 className="text-xs uppercase tracking-[0.2em] font-semibold text-neutral-900 border-b border-neutral-200 pb-2">
              Detail Kebutuhan — Pengabdian (Masjid / Musholla / Rumah Ibadah)
            </h3>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Skala & Lingkup Pekerjaan
              </label>
              <input
                type="text"
                value={form.relScope}
                onChange={(e) => setForm({ ...form, relScope: e.target.value })}
                placeholder="Contoh: Pembangunan baru atau renovasi ruang salat utama, fasad, menara, area wudhu"
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Perkiraan Jamaah Harian
                </label>
                <input
                  type="text"
                  value={form.relDailyCapacity}
                  onChange={(e) =>
                    setForm({ ...form, relDailyCapacity: e.target.value })
                  }
                  placeholder="Contoh: 50 – 100 jamaah"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Kapasitas Puncak (Salat Jumat / Hari Raya)
                </label>
                <input
                  type="text"
                  value={form.relPeakCapacity}
                  onChange={(e) =>
                    setForm({ ...form, relPeakCapacity: e.target.value })
                  }
                  placeholder="Contoh: 300 – 500 jamaah"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                Fasilitas Penunjang yang Dibutuhkan
              </label>
              <div className="flex flex-wrap gap-2">
                {REL_FACILITY_OPTIONS.map((fac) => {
                  const active = form.relFacilities.indexOf(fac) !== -1;
                  return (
                    <button
                      key={fac}
                      type="button"
                      onClick={() => toggleArrayItem("relFacilities", fac)}
                      className={`px-3 py-1.5 text-xs border cursor-pointer transition-all ${
                        active
                          ? "bg-neutral-900 text-white border-neutral-900"
                          : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {fac}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                Pendekatan Kenyamanan Termal & Pencahayaan
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  "Prioritas penghawaan & pencahayaan alami (hemat listrik)",
                  "Kombinasi bukaan alami + AC",
                  "Full pendingin ruangan (AC)",
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setForm({ ...form, relThermal: opt })}
                    className={`px-3 py-2 border text-xs font-medium text-left cursor-pointer ${
                      form.relThermal === opt
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Status Legalitas Lahan
                </label>
                <select
                  value={form.relLandLegal}
                  onChange={(e) =>
                    setForm({ ...form, relLandLegal: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm bg-white"
                >
                  <option value="Tanah Wakaf">Tanah Wakaf</option>
                  <option value="Tanah Hibah">Tanah Hibah</option>
                  <option value="Milik Yayasan">Milik Yayasan</option>
                  <option value="Milik Pribadi / Keluarga">
                    Milik Pribadi / Keluarga
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Perwakilan Utama (Ketua Panitia / Donatur)
                </label>
                <input
                  type="text"
                  value={form.relRepresentative}
                  onChange={(e) =>
                    setForm({ ...form, relRepresentative: e.target.value })
                  }
                  placeholder="Nama & jabatan penanggung jawab asistensi desain"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700">
                Skema Pelaksanaan Pembangunan
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  "Dibangun sekaligus (dana siap pakai)",
                  "Dibangun bertahap menyesuaikan penggalangan dana/wakaf",
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setForm({ ...form, relExecutionScheme: opt })
                    }
                    className={`px-3.5 py-2.5 border text-xs font-medium text-left cursor-pointer ${
                      form.relExecutionScheme === opt
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAHAP 3: REFERENSI, DOKUMEN & ANGGARAN KONSTRUKSI                */}
        {/* ================================================================ */}
        {step === 3 && (
          <div className="space-y-7">
            <h3 className="text-xs uppercase tracking-[0.2em] font-semibold text-neutral-900 border-b border-neutral-200 pb-2">
              Referensi Visual, Dokumen & Estimasi Anggaran Konstruksi
            </h3>

            {/* UPLOAD FOTO LOKASI / SKETSA & PDF */}
            <div className="bg-neutral-50 border border-neutral-200 p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-900">
                  Unggah Foto Kondisi Lokasi / Sketsa Ukuran (Opsional)
                </label>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Maksimal 3 foto (JPG/PNG) atau 1 file PDF ukuran kecil. Untuk
                  file lengkap / banyak foto, tempelkan link Google Drive di
                  bawah.
                </p>
              </div>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handlePhotoUpload}
              />
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={handlePdfUpload}
              />

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="px-4 py-2 bg-white border border-neutral-900 text-neutral-900 hover:bg-neutral-900 hover:text-white text-xs uppercase tracking-wider font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <Upload size={14} /> Upload Foto ({form.photos.length}/3)
                </button>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="px-4 py-2 bg-white border border-neutral-300 text-neutral-700 hover:border-neutral-900 text-xs uppercase tracking-wider font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={14} /> Upload PDF Denah (≤ 350KB)
                </button>
              </div>

              {form.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-3 pt-1">
                  {form.photos.map((ph, i) => (
                    <div
                      key={i}
                      className="relative border border-neutral-300 bg-white p-1"
                    >
                      <img
                        src={ph.dataUrl}
                        alt={ph.name}
                        className="w-full h-24 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            photos: prev.photos.filter((_, idx) => idx !== i),
                          }))
                        }
                        className="absolute top-1.5 right-1.5 bg-neutral-900/80 text-white p-1 cursor-pointer hover:bg-rose-600"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {form.pdfName && (
                <div className="flex items-center justify-between bg-white border border-neutral-300 px-3 py-2 text-xs">
                  <span className="truncate font-medium text-neutral-800">
                    PDF terlampir: {form.pdfName}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, pdfName: "", pdfDataUrl: "" })
                    }
                    className="text-rose-600 hover:underline ml-2 cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Tautan Folder Dokumen / Foto Lokasi (Google Drive)
                  </label>
                  <input
                    type="url"
                    value={form.driveDocLink}
                    onChange={(e) =>
                      setForm({ ...form, driveDocLink: e.target.value })
                    }
                    placeholder="https://drive.google.com/..."
                    className="w-full px-3.5 py-2 bg-white border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Tautan Referensi Visual (Pinterest / Instagram / Drive)
                  </label>
                  <input
                    type="url"
                    value={form.visualRefLink}
                    onChange={(e) =>
                      setForm({ ...form, visualRefLink: e.target.value })
                    }
                    placeholder="https://pin.it/... atau https://instagram.com/..."
                    className="w-full px-3.5 py-2 bg-white border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                  />
                </div>
              </div>
            </div>

            {/* ESTIMASI ANGGARAN KONSTRUKSI (DINAMIS PER KATEGORI) */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-900">
                  Estimasi Anggaran Konstruksi (Build / Pembangunan Fisik)
                </label>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Ini adalah perkiraan dana pembangunan fisik/kontraktor (bukan
                  biaya jasa desain) agar kami dapat menyesuaikan spesifikasi
                  material dan struktur sejak awal.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {budgetOptions.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setForm({ ...form, constructionBudget: opt })
                    }
                    className={`px-3.5 py-2.5 border text-xs font-medium text-left cursor-pointer transition-all ${
                      form.constructionBudget === opt
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                Catatan Tambahan Sebelum Konsultasi Pertama
              </label>
              <textarea
                rows={3}
                value={form.additionalNotes}
                onChange={(e) =>
                  setForm({ ...form, additionalNotes: e.target.value })
                }
                placeholder="Hal lain yang ingin Anda sampaikan (target mulai bangun, preferensi jadwal meeting, dll)..."
                className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
              />
            </div>
          </div>
        )}

        {/* NAVIGASI BAWAH FORM */}
        <div className="pt-6 border-t border-neutral-200 flex justify-between items-center gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setStep((step - 1) as 1 | 2);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="px-5 py-3 border border-neutral-300 hover:border-neutral-900 text-neutral-800 text-xs uppercase tracking-[0.18em] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft size={15} /> Sebelumnya
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-6 py-3 bg-neutral-900 hover:bg-neutral-800 text-white text-xs uppercase tracking-[0.18em] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              Lanjut ke Tahap 0{step + 1} <ChevronRight size={15} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="px-7 py-3 bg-neutral-900 hover:bg-neutral-800 text-white text-xs uppercase tracking-[0.18em] font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send size={14} />
              {submitting ? "Mengirim Brief..." : "Kirim Brief Proyek"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
