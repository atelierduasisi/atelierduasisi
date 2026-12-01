import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Send,
  MessageSquare,
  CheckCircle2,
  Clock,
  ExternalLink,
  Trash2,
  Link2,
  Image as ImageIcon,
  Video,
  Eye,
  Users,
  Plus,
  Minus,
  Layers,
  Reply,
  Settings,
  Check,
  Info,
  RotateCcw,
  AlertCircle,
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

// ============================================================================
// 7 FASE ALUR KERJA STUDIO (KANBAN COLUMNS)
// ============================================================================
export type WorkflowPhaseId =
  | "pra_desain"
  | "konsep"
  | "pengembangan"
  | "ded"
  | "tender_rab"
  | "serah_terima"
  | "done";

export interface WorkflowPhaseDef {
  id: WorkflowPhaseId;
  step: string;
  title: string;
  shortTitle: string;
  duration: string;
  dotColor: string;
  badgeClass: string;
  deliverables: string[];
}

export const WORKFLOW_PHASES: WorkflowPhaseDef[] = [
  {
    id: "pra_desain",
    step: "01",
    title: "Pra-Desain & Kontrak",
    shortTitle: "Pra-Desain",
    duration: "Minggu 1–2",
    dotColor: "#525252",
    badgeClass: "bg-neutral-200 text-neutral-800 border-neutral-300",
    deliverables: [
      "Pertemuan awal & briefing (kebutuhan ruang, karakter/gaya, target waktu, budget konstruksi)",
      "Penawaran & kontrak kerja (fee, lingkup kerja, batas revisi, termin DP)",
      "Survei & data tapak (pengukuran eksisting, kontur, matahari, akses, regulasi KDB/KLB/GSB)",
    ],
  },
  {
    id: "konsep",
    step: "02",
    title: "Konsep Desain (Schematic)",
    shortTitle: "Konsep / Schematic",
    duration: "Minggu 3–6",
    dotColor: "#2563eb",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
    deliverables: [
      "Riset & studi massa, sirkulasi udara/cahaya, serta moodboard material & suasana ruang",
      "Denah skematik & model 3D massa bangunan awal untuk proporsi",
      "Presentasi & persetujuan konsep (sign-off kunci denah besar)",
    ],
  },
  {
    id: "pengembangan",
    step: "03",
    title: "Pengembangan Desain (DD)",
    shortTitle: "Pengembangan (DD)",
    duration: "Minggu 7–12",
    dotColor: "#7c3aed",
    badgeClass: "bg-violet-100 text-violet-800 border-violet-200",
    deliverables: [
      "Pemodelan 3D detail & rendering eksterior/interior realistis dengan material & pencahayaan",
      "Pemilihan material, fixture, lantai, dinding, plafon, sanitair & loose furniture",
      "Koordinasi konsultan ahli (perhitungan awal struktur & MEP)",
    ],
  },
  {
    id: "ded",
    step: "04",
    title: "Gambar Kerja (DED)",
    shortTitle: "Gambar Kerja (DED)",
    duration: "Minggu 13–20",
    dotColor: "#d97706",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
    deliverables: [
      "Gambar kerja arsitektur & interior (denah presisi, tampak, potongan, kusen, plafon, pola lantai, furnitur custom)",
      "Gambar kerja struktur (pondasi, kolom, balok, pembesian) & MEP (lampu, pipa, AC)",
      "Rencana Kerja dan Syarat-syarat (RKS) spesifikasi teknis untuk kontraktor",
    ],
  },
  {
    id: "tender_rab",
    step: "05",
    title: "Dokumen Tender & RAB",
    shortTitle: "Tender & RAB",
    duration: "Minggu 21–22",
    dotColor: "#ea580c",
    badgeClass: "bg-orange-100 text-orange-900 border-orange-200",
    deliverables: [
      "Penyusunan RAB & BoQ (Owner's Estimate / OE) rincian volume & estimasi biaya konstruksi",
      "Penyerahan dokumen tender (bundel DED + RKS + BoQ kosong) ke calon kontraktor",
      "Bantuan evaluasi tender & perbandingan teknis penawaran kontraktor",
    ],
  },
  {
    id: "serah_terima",
    step: "06",
    title: "Serah Terima & Pengawasan",
    shortTitle: "Serah Terima",
    duration: "Final & Berkala",
    dotColor: "#0891b2",
    badgeClass: "bg-cyan-100 text-cyan-900 border-cyan-200",
    deliverables: [
      "Penyerahan Final Documents (Hardcopy A3/A2 + Softcopy PDF/CAD dari DED, RKS, RAB, 3D Final)",
      "Pengawasan berkala lapangan (2–4x/bulan) selama masa bangun memastikan kesesuaian DED",
    ],
  },
  {
    id: "done",
    step: "✓",
    title: "Finish Project / Done",
    shortTitle: "Finish / Done",
    duration: "Selesai",
    dotColor: "#059669",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-200",
    deliverables: [
      "Seluruh tahap pekerjaan selesai 100% & pelunasan/serah terima final tuntas",
      "Arsip dokumentasi akhir proyek & materi portofolio Atelier Duasisi",
    ],
  },
];

export function getWorkflowPhaseDef(phaseId?: string): WorkflowPhaseDef {
  const found = WORKFLOW_PHASES.find((p) => p.id === phaseId);
  return found || WORKFLOW_PHASES[0];
}

export function inferWorkflowPhase(project: any): WorkflowPhaseId {
  if (
    project &&
    project.workflowPhase &&
    WORKFLOW_PHASES.some((p) => p.id === project.workflowPhase)
  ) {
    return project.workflowPhase as WorkflowPhaseId;
  }
  const prog = Number(project?.progress || 0);
  if (prog >= 100) return "done";
  if (prog >= 90) return "serah_terima";
  if (prog >= 80) return "tender_rab";
  if (prog >= 60) return "ded";
  if (prog >= 35) return "pengembangan";
  if (prog >= 15) return "konsep";
  return "pra_desain";
}

// ============================================================================
// DEFINISI JENIS PAKET DESAIN (TANPA ANGKA HARGA)
// ============================================================================
export type PackageId =
  | "arch_basic"
  | "arch_pro"
  | "arch_premium"
  | "int_basic"
  | "int_pro"
  | "int_premium"
  | "combo_basic"
  | "combo_pro"
  | "combo_premium";

export type TaskStatus = "todo" | "in_progress" | "done";

export interface ProjectTask {
  id: string;
  label: string;
  group?: string;
  phaseId?: WorkflowPhaseId;
  weight: number;
  status: TaskStatus;
  updatedBy?: string;
  updatedAtStr?: string;
}

interface PackageBlueprint {
  id: PackageId;
  label: string;
  shortGroup: string;
  maxRevisions: number;
  prioritySupport: boolean;
  tasks: {
    id: string;
    label: string;
    group: string;
    phaseId: WorkflowPhaseId;
    weight: number;
  }[];
}

const ARCH_BASIC_TASKS: PackageBlueprint["tasks"] = [
  {
    id: "ab1",
    label: "Concept Design",
    group: "Architecture",
    phaseId: "konsep",
    weight: 15,
  },
  {
    id: "ab2",
    label: "Floor Plan",
    group: "Architecture",
    phaseId: "konsep",
    weight: 20,
  },
  {
    id: "ab3",
    label: "Elevation & Section",
    group: "Architecture",
    phaseId: "pengembangan",
    weight: 20,
  },
  {
    id: "ab4",
    label: "3D Exterior Rendering",
    group: "Architecture",
    phaseId: "pengembangan",
    weight: 25,
  },
  {
    id: "ab5",
    label: "Basic DED (PDF)",
    group: "Architecture",
    phaseId: "ded",
    weight: 20,
  },
];

const ARCH_PRO_TASKS: PackageBlueprint["tasks"] = [
  {
    id: "ap1",
    label: "Concept Design",
    group: "Architecture",
    phaseId: "konsep",
    weight: 10,
  },
  {
    id: "ap2",
    label: "Floor Plan",
    group: "Architecture",
    phaseId: "konsep",
    weight: 15,
  },
  {
    id: "ap3",
    label: "Elevation & Section",
    group: "Architecture",
    phaseId: "pengembangan",
    weight: 15,
  },
  {
    id: "ap4",
    label: "3D Exterior Rendering",
    group: "Architecture",
    phaseId: "pengembangan",
    weight: 20,
  },
  {
    id: "ap5",
    label: "Detailed DED",
    group: "Architecture",
    phaseId: "ded",
    weight: 25,
  },
  {
    id: "ap6",
    label: "Hardcopy Drawing Set",
    group: "Architecture",
    phaseId: "serah_terima",
    weight: 10,
  },
  {
    id: "ap7",
    label: "Coordination with Contractor (1x)",
    group: "Architecture",
    phaseId: "serah_terima",
    weight: 5,
  },
];

const ARCH_PREMIUM_TASKS: PackageBlueprint["tasks"] = [
  {
    id: "ax1",
    label: "Concept Design",
    group: "Architecture",
    phaseId: "konsep",
    weight: 10,
  },
  {
    id: "ax2",
    label: "Floor Plan",
    group: "Architecture",
    phaseId: "konsep",
    weight: 10,
  },
  {
    id: "ax3",
    label: "Elevation & Section",
    group: "Architecture",
    phaseId: "pengembangan",
    weight: 10,
  },
  {
    id: "ax4",
    label: "3D Exterior Rendering",
    group: "Architecture",
    phaseId: "pengembangan",
    weight: 15,
  },
  {
    id: "ax5",
    label: "Detailed DED",
    group: "Architecture",
    phaseId: "ded",
    weight: 20,
  },
  {
    id: "ax6",
    label: "Material Recommendation",
    group: "Architecture",
    phaseId: "pengembangan",
    weight: 5,
  },
  {
    id: "ax7",
    label: "Detailed Cost Estimate (RAB)",
    group: "Architecture",
    phaseId: "tender_rab",
    weight: 15,
  },
  {
    id: "ax8",
    label: "Hardcopy Drawing Set",
    group: "Architecture",
    phaseId: "serah_terima",
    weight: 5,
  },
  {
    id: "ax9",
    label: "Coordination with Contractor (1x)",
    group: "Architecture",
    phaseId: "serah_terima",
    weight: 5,
  },
  {
    id: "ax10",
    label: "Construction Consultation",
    group: "Architecture",
    phaseId: "serah_terima",
    weight: 5,
  },
];

const INT_BASIC_TASKS: PackageBlueprint["tasks"] = [
  {
    id: "ib1",
    label: "Space Planning",
    group: "Interior",
    phaseId: "konsep",
    weight: 15,
  },
  {
    id: "ib2",
    label: "Moodboard",
    group: "Interior",
    phaseId: "konsep",
    weight: 15,
  },
  {
    id: "ib3",
    label: "Furniture Layout",
    group: "Interior",
    phaseId: "konsep",
    weight: 20,
  },
  {
    id: "ib4",
    label: "3D Interior Rendering",
    group: "Interior",
    phaseId: "pengembangan",
    weight: 30,
  },
  {
    id: "ib5",
    label: "Basic DED",
    group: "Interior",
    phaseId: "ded",
    weight: 20,
  },
];

const INT_PRO_TASKS: PackageBlueprint["tasks"] = [
  {
    id: "ip1",
    label: "Space Planning",
    group: "Interior",
    phaseId: "konsep",
    weight: 10,
  },
  {
    id: "ip2",
    label: "Moodboard",
    group: "Interior",
    phaseId: "konsep",
    weight: 10,
  },
  {
    id: "ip3",
    label: "Furniture Layout",
    group: "Interior",
    phaseId: "konsep",
    weight: 10,
  },
  {
    id: "ip4",
    label: "3D Interior Rendering",
    group: "Interior",
    phaseId: "pengembangan",
    weight: 20,
  },
  {
    id: "ip5",
    label: "Ceiling Layout",
    group: "Interior",
    phaseId: "ded",
    weight: 10,
  },
  {
    id: "ip6",
    label: "Lighting Layout",
    group: "Interior",
    phaseId: "ded",
    weight: 10,
  },
  {
    id: "ip7",
    label: "Material Specification",
    group: "Interior",
    phaseId: "pengembangan",
    weight: 10,
  },
  {
    id: "ip8",
    label: "Basic & Working DED",
    group: "Interior",
    phaseId: "ded",
    weight: 15,
  },
  {
    id: "ip9",
    label: "Hardcopy Drawing",
    group: "Interior",
    phaseId: "serah_terima",
    weight: 5,
  },
];

const INT_PREMIUM_TASKS: PackageBlueprint["tasks"] = [
  {
    id: "ix1",
    label: "Space Planning",
    group: "Interior",
    phaseId: "konsep",
    weight: 5,
  },
  {
    id: "ix2",
    label: "Moodboard",
    group: "Interior",
    phaseId: "konsep",
    weight: 5,
  },
  {
    id: "ix3",
    label: "Furniture Layout",
    group: "Interior",
    phaseId: "konsep",
    weight: 10,
  },
  {
    id: "ix4",
    label: "3D Interior Rendering",
    group: "Interior",
    phaseId: "pengembangan",
    weight: 15,
  },
  {
    id: "ix5",
    label: "Ceiling Layout",
    group: "Interior",
    phaseId: "ded",
    weight: 5,
  },
  {
    id: "ix6",
    label: "Lighting Layout",
    group: "Interior",
    phaseId: "ded",
    weight: 5,
  },
  {
    id: "ix7",
    label: "Material Specification",
    group: "Interior",
    phaseId: "pengembangan",
    weight: 5,
  },
  {
    id: "ix8",
    label: "Material Recommendation",
    group: "Interior",
    phaseId: "pengembangan",
    weight: 5,
  },
  {
    id: "ix9",
    label: "Detailed Furniture Drawing",
    group: "Interior",
    phaseId: "ded",
    weight: 20,
  },
  {
    id: "ix10",
    label: "Cost Estimate (RAB)",
    group: "Interior",
    phaseId: "tender_rab",
    weight: 10,
  },
  {
    id: "ix11",
    label: "Shopping List",
    group: "Interior",
    phaseId: "tender_rab",
    weight: 5,
  },
  {
    id: "ix12",
    label: "Hardcopy Drawing",
    group: "Interior",
    phaseId: "serah_terima",
    weight: 5,
  },
  {
    id: "ix13",
    label: "Construction Consultation",
    group: "Interior",
    phaseId: "serah_terima",
    weight: 5,
  },
];

export const PACKAGE_OPTIONS: PackageBlueprint[] = [
  {
    id: "arch_basic",
    label: "Architecture — Basic",
    shortGroup: "Architecture Design",
    maxRevisions: 2,
    prioritySupport: false,
    tasks: ARCH_BASIC_TASKS,
  },
  {
    id: "arch_pro",
    label: "Architecture — Professional",
    shortGroup: "Architecture Design",
    maxRevisions: 4,
    prioritySupport: false,
    tasks: ARCH_PRO_TASKS,
  },
  {
    id: "arch_premium",
    label: "Architecture — Premium",
    shortGroup: "Architecture Design",
    maxRevisions: 6,
    prioritySupport: true,
    tasks: ARCH_PREMIUM_TASKS,
  },
  {
    id: "int_basic",
    label: "Interior — Basic",
    shortGroup: "Interior Design",
    maxRevisions: 2,
    prioritySupport: false,
    tasks: INT_BASIC_TASKS,
  },
  {
    id: "int_pro",
    label: "Interior — Professional",
    shortGroup: "Interior Design",
    maxRevisions: 4,
    prioritySupport: false,
    tasks: INT_PRO_TASKS,
  },
  {
    id: "int_premium",
    label: "Interior — Premium",
    shortGroup: "Interior Design",
    maxRevisions: 6,
    prioritySupport: true,
    tasks: INT_PREMIUM_TASKS,
  },
  {
    id: "combo_basic",
    label: "Architecture + Interior — Basic",
    shortGroup: "Architecture & Interior",
    maxRevisions: 2,
    prioritySupport: false,
    tasks: [...ARCH_BASIC_TASKS, ...INT_BASIC_TASKS],
  },
  {
    id: "combo_pro",
    label: "Architecture + Interior — Professional",
    shortGroup: "Architecture & Interior",
    maxRevisions: 4,
    prioritySupport: false,
    tasks: [...ARCH_PRO_TASKS, ...INT_PRO_TASKS],
  },
  {
    id: "combo_premium",
    label: "Architecture + Interior — Premium",
    shortGroup: "Architecture & Interior",
    maxRevisions: 6,
    prioritySupport: true,
    tasks: [...ARCH_PREMIUM_TASKS, ...INT_PREMIUM_TASKS],
  },
];

export function getPackageBlueprint(packageId?: string): PackageBlueprint {
  const found = PACKAGE_OPTIONS.find((p) => p.id === packageId);
  return found || PACKAGE_OPTIONS[1];
}

export function buildPackagePayload(
  packageId: PackageId,
  initialPhase: WorkflowPhaseId = "pra_desain"
) {
  const bp = getPackageBlueprint(packageId);
  const tasks: ProjectTask[] = bp.tasks.map((t) => ({
    id: t.id,
    label: t.label,
    group: t.group,
    phaseId: t.phaseId,
    weight: t.weight,
    status: "todo",
  }));
  return {
    packageId: bp.id,
    packageLabel: bp.label,
    workflowPhase: initialPhase,
    maxRevisions: bp.maxRevisions,
    revisionsUsed: 0,
    prioritySupport: bp.prioritySupport,
    tasks,
  };
}

export function calculateTasksProgress(tasks: ProjectTask[]): {
  progress: number;
  statusLabel: string;
  suggestedPhase?: WorkflowPhaseId;
} {
  if (!tasks || tasks.length === 0) {
    return { progress: 0, statusLabel: "Pra-Desain & Kontrak" };
  }
  let totalWeight = 0;
  let earnedWeight = 0;
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    totalWeight += t.weight;
    if (t.status === "done") {
      earnedWeight += t.weight;
    } else if (t.status === "in_progress") {
      earnedWeight += t.weight * 0.5;
    }
  }
  const progress =
    totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  if (progress >= 100) {
    return {
      progress: 100,
      statusLabel: "Finish Project / Done",
      suggestedPhase: "done",
    };
  }

  const inProgress = tasks.find((t) => t.status === "in_progress");
  if (inProgress) {
    return {
      progress,
      statusLabel: `Proses: ${inProgress.label}`,
      suggestedPhase: inProgress.phaseId,
    };
  }

  const anyDone = tasks.some((t) => t.status === "done");
  if (anyDone) {
    const nextTodo = tasks.find((t) => t.status === "todo");
    return {
      progress,
      statusLabel: nextTodo ? `Lanjut: ${nextTodo.label}` : "Serah Terima",
      suggestedPhase: nextTodo ? nextTodo.phaseId : "serah_terima",
    };
  }

  return {
    progress,
    statusLabel: "Pra-Desain & Kontrak",
    suggestedPhase: "pra_desain",
  };
}

// Kompres foto dari galeri HP/PC agar ringan & aman masuk Firestore (< 420 KB)
function compressChatImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca foto"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Format foto tidak didukung"));
      img.onload = () => {
        let w = img.naturalWidth || 800;
        let h = img.naturalHeight || 600;
        const maxSide = 1080;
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

        let quality = 0.78;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length > 420000 && quality > 0.35) {
          quality -= 0.15;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        resolve(dataUrl);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

// Ubah link Google Drive / YouTube / MP4 menjadi informasi embed video di dalam chat
function parseVideoEmbed(rawUrl: string): {
  kind: "iframe" | "video" | "link";
  embedUrl: string;
} {
  const url = (rawUrl || "").trim();
  const driveD = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveD && driveD[1]) {
    return {
      kind: "iframe",
      embedUrl: `https://drive.google.com/file/d/${driveD[1]}/preview`,
    };
  }
  const driveId = url.match(/drive\.google\.com\/.*[?&]id=([a-zA-Z0-9_-]+)/);
  if (driveId && driveId[1]) {
    return {
      kind: "iframe",
      embedUrl: `https://drive.google.com/file/d/${driveId[1]}/preview`,
    };
  }
  const ytWatch = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{6,})/
  );
  if (ytWatch && ytWatch[1]) {
    return {
      kind: "iframe",
      embedUrl: `https://www.youtube.com/embed/${ytWatch[1]}`,
    };
  }
  if (/\.(mp4|webm|mov)(\?.*)?$/i.test(url)) {
    return { kind: "video", embedUrl: url };
  }
  return { kind: "link", embedUrl: url };
}

interface ProjectHubModalProps {
  project: any;
  currentUser: any;
  senderName: string;
  isPrincipal: boolean;
  teamList: { id: any; name: string; email: string; role: string }[];
  onClose: () => void;
  onRefreshProjects: () => void;
}

export default function ProjectHubModal({
  project,
  currentUser,
  senderName,
  isPrincipal,
  teamList,
  onClose,
  onRefreshProjects,
}: ProjectHubModalProps) {
  const [innerTab, setInnerTab] = useState<"chat" | "progress" | "settings">(
    "chat"
  );

  // State Chat WA
  const [messages, setMessages] = useState<any[]>([]);
  const [loadingChat, setLoadingChat] = useState(true);
  const [messageText, setMessageText] = useState("");
  const [stageTag, setStageTag] = useState("Update");
  const [pendingPhoto, setPendingPhoto] = useState<string>("");
  const [videoLinkInput, setVideoLinkInput] = useState("");
  const [showVideoInput, setShowVideoInput] = useState(false);
  const [attachLink, setAttachLink] = useState("");
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [replyTarget, setReplyTarget] = useState<any | null>(null);
  const [sending, setSending] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  // State Checklist Paket, Fase Kanban & Update Harian
  const [draftTasks, setDraftTasks] = useState<ProjectTask[]>([]);
  const [draftPhase, setDraftPhase] = useState<WorkflowPhaseId>(
    inferWorkflowPhase(project)
  );
  const [dailyNote, setDailyNote] = useState("");
  const [savingProgress, setSavingProgress] = useState(false);

  // State Pengaturan Paket, Pemegang Proyek & Hapus Proyek (Khusus Principal)
  const [selectedPkgId, setSelectedPkgId] = useState<PackageId>(
    (project.packageId as PackageId) || "arch_pro"
  );
  const [assignedEmails, setAssignedEmails] = useState<string[]>(
    Array.isArray(project.assignedEmails) ? project.assignedEmails : []
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const myEmail = (currentUser?.email || "").toLowerCase();
  const projectAssignedEmails: string[] = Array.isArray(project.assignedEmails)
    ? project.assignedEmails.map((em: string) => (em || "").toLowerCase())
    : [];

  const isAssignedMember =
    projectAssignedEmails.length === 0 ||
    projectAssignedEmails.indexOf(myEmail) !== -1;
  const canEditAndChat = isPrincipal || isAssignedMember;

  useEffect(() => {
    if (Array.isArray(project.tasks) && project.tasks.length > 0) {
      setDraftTasks(project.tasks);
    } else {
      const bp = getPackageBlueprint(project.packageId);
      setDraftTasks(
        bp.tasks.map((t) => ({
          id: t.id,
          label: t.label,
          group: t.group,
          phaseId: t.phaseId,
          weight: t.weight,
          status: "todo" as TaskStatus,
        }))
      );
    }
    setDraftPhase(inferWorkflowPhase(project));
    setSelectedPkgId((project.packageId as PackageId) || "arch_pro");
    setAssignedEmails(
      Array.isArray(project.assignedEmails)
        ? project.assignedEmails.map((em: string) => (em || "").toLowerCase())
        : []
    );
  }, [project]);

  useEffect(() => {
    setLoadingChat(true);
    const q = query(
      collection(db, "project_assistance"),
      where("projectId", "==", project.id)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: any[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() });
        });
        list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
        setMessages(list);
        setLoadingChat(false);
      },
      (err) => {
        console.error("Gagal memuat chat proyek:", err);
        setLoadingChat(false);
      }
    );
    return () => unsub();
  }, [project.id]);

  useEffect(() => {
    if (innerTab === "chat" && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, innerTab]);

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const compressed = await compressChatImage(file);
      setPendingPhoto(compressed);
    } catch (err) {
      console.error(err);
      alert("Gagal memproses foto. Pastikan format JPG, PNG, atau WEBP.");
    }
    e.target.value = "";
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditAndChat) return;
    if (
      !messageText.trim() &&
      !pendingPhoto &&
      !videoLinkInput.trim() &&
      !attachLink.trim()
    ) {
      return;
    }

    try {
      setSending(true);
      const now = new Date();
      await addDoc(collection(db, "project_assistance"), {
        projectId: project.id,
        projectName: project.name,
        senderEmail: myEmail,
        senderName,
        senderRole: isPrincipal ? "Principal" : "Pemegang Proyek",
        stageTag,
        text: messageText.trim(),
        imageData: pendingPhoto || "",
        videoUrl: videoLinkInput.trim(),
        link: attachLink.trim(),
        replyToName: replyTarget ? replyTarget.senderName : "",
        replyToText: replyTarget
          ? (replyTarget.text || "Media foto/video").slice(0, 90)
          : "",
        dateStr: now.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
        timeStr: now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        createdAtMs: now.getTime(),
        createdAt: serverTimestamp(),
      });
      setMessageText("");
      setPendingPhoto("");
      setVideoLinkInput("");
      setShowVideoInput(false);
      setAttachLink("");
      setShowLinkInput(false);
      setReplyTarget(null);
    } catch (error) {
      console.error("Gagal mengirim pesan:", error);
      alert("Gagal mengirim pesan. Coba lagi.");
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!window.confirm("Hapus pesan ini?")) return;
    try {
      await deleteDoc(doc(db, "project_assistance", msgId));
    } catch (err) {
      console.error("Gagal menghapus pesan:", err);
    }
  };

  const handleSetTaskStatus = (taskId: string, nextStatus: TaskStatus) => {
    if (!canEditAndChat) return;
    const nowStr = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
    });
    const nextTasks = draftTasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            status: nextStatus,
            updatedBy: senderName,
            updatedAtStr: nowStr,
          }
        : t
    );
    setDraftTasks(nextTasks);

    const calc = calculateTasksProgress(nextTasks);
    if (calc.suggestedPhase) {
      setDraftPhase(calc.suggestedPhase);
    }
  };

  const handleSubmitDailyProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditAndChat) return;
    try {
      setSavingProgress(true);
      const prevProgress = Number(project.progress || 0);
      const calc = calculateTasksProgress(draftTasks);
      const bp = getPackageBlueprint(project.packageId);
      const phaseObj = getWorkflowPhaseDef(draftPhase);

      await updateDoc(doc(db, "projects", project.id), {
        packageId: project.packageId || bp.id,
        packageLabel: project.packageLabel || bp.label,
        workflowPhase: draftPhase,
        maxRevisions: project.maxRevisions || bp.maxRevisions,
        prioritySupport:
          typeof project.prioritySupport === "boolean"
            ? project.prioritySupport
            : bp.prioritySupport,
        tasks: draftTasks,
        progress: draftPhase === "done" ? 100 : calc.progress,
        status:
          draftPhase === "done" ? "Finish Project / Done" : calc.statusLabel,
      });

      const finalProgress = draftPhase === "done" ? 100 : calc.progress;
      const doneLabels = draftTasks
        .filter((t) => t.status === "done")
        .map((t) => t.label);
      const activeLabels = draftTasks
        .filter((t) => t.status === "in_progress")
        .map((t) => t.label);

      const summaryParts: string[] = [];
      if (dailyNote.trim()) summaryParts.push(dailyNote.trim());
      summaryParts.push(`Fase Kanban: ${phaseObj.step} — ${phaseObj.title}`);
      if (activeLabels.length > 0) {
        summaryParts.push(`Sedang dikerjakan: ${activeLabels.join(", ")}`);
      }
      if (doneLabels.length > 0) {
        summaryParts.push(
          `Tahap selesai (${doneLabels.length}/${
            draftTasks.length
          }): ${doneLabels.join(", ")}`
        );
      }
      const summaryText = summaryParts.join("\n");

      const now = new Date();

      await addDoc(collection(db, "daily_reports"), {
        name: senderName,
        project: project.name,
        description: `[Progres ${prevProgress}% → ${finalProgress}% | Fase: ${phaseObj.title}]\n${summaryText}`,
        date: now.toLocaleDateString(),
        timestamp: now.toLocaleTimeString(),
        createdAt: serverTimestamp(),
      });

      await addDoc(collection(db, "project_assistance"), {
        projectId: project.id,
        projectName: project.name,
        senderEmail: myEmail,
        senderName,
        senderRole: isPrincipal ? "Principal" : "Pemegang Proyek",
        stageTag: "Auto Progress",
        isProgressUpdate: true,
        prevProgress,
        newProgress: finalProgress,
        newStatusLabel: `${phaseObj.title} — ${calc.statusLabel}`,
        text: summaryText,
        dateStr: now.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
        timeStr: now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        createdAtMs: now.getTime(),
        createdAt: serverTimestamp(),
      });

      setDailyNote("");
      onRefreshProjects();
      alert(
        `Progres tersimpan! Proyek berada di fase "${phaseObj.title}" (${finalProgress}%).`
      );
      setInnerTab("chat");
    } catch (err) {
      console.error("Gagal menyimpan update progres harian:", err);
      alert("Gagal menyimpan update progres harian.");
    } finally {
      setSavingProgress(false);
    }
  };

  const handleUpdateRevisions = async (delta: number) => {
    if (!isPrincipal) return;
    const maxRev =
      project.maxRevisions ||
      getPackageBlueprint(project.packageId).maxRevisions;
    const cur = Number(project.revisionsUsed || 0);
    const next = Math.max(0, Math.min(maxRev + 10, cur + delta));
    try {
      await updateDoc(doc(db, "projects", project.id), {
        revisionsUsed: next,
        maxRevisions: maxRev,
      });
      onRefreshProjects();
    } catch (err) {
      console.error("Gagal update jumlah revisi:", err);
    }
  };

  // RESET TIM LANGSUNG KE TIM STUDIO UTAMA (KOSONGKAN ANGGOTA)
  const handleResetTeamToMain = async () => {
    if (!isPrincipal) return;
    try {
      setSavingSettings(true);
      setAssignedEmails([]);
      await updateDoc(doc(db, "projects", project.id), {
        assignedEmails: [],
        team: "Tim Studio Utama",
      });
      onRefreshProjects();
      alert(
        `Tim proyek "${project.name}" dikosongkan dan dikembalikan ke "Tim Studio Utama".`
      );
    } catch (err) {
      console.error("Gagal reset tim proyek:", err);
      alert("Gagal mengosongkan tim proyek.");
    } finally {
      setSavingSettings(false);
    }
  };

  // HAPUS PROYEK PERMANEN (KHUSUS PRINCIPAL)
  const handleDeleteProject = async () => {
    if (!isPrincipal) return;
    const ok = window.confirm(
      `Yakin ingin menghapus proyek "${project.name}" secara permanen dari Ruang Proyek / Papan Kanban?\n\nTindakan ini tidak dapat dibatalkan.`
    );
    if (!ok) return;

    try {
      setDeletingProject(true);
      await deleteDoc(doc(db, "projects", project.id));
      alert(`Proyek "${project.name}" berhasil dihapus.`);
      onClose();
      onRefreshProjects();
    } catch (err) {
      console.error("Gagal menghapus proyek:", err);
      alert("Gagal menghapus proyek. Coba lagi.");
    } finally {
      setDeletingProject(false);
    }
  };

  const handleSaveProjectSettings = async () => {
    if (!isPrincipal) return;
    const pkgChanged = selectedPkgId !== project.packageId;
    if (
      pkgChanged &&
      Array.isArray(project.tasks) &&
      project.tasks.length > 0 &&
      !window.confirm(
        "Mengganti jenis paket akan menyesuaikan daftar tahapan checklist sesuai paket baru. Lanjutkan?"
      )
    ) {
      return;
    }

    try {
      setSavingSettings(true);
      const selectedMembers = teamList.filter(
        (m) => assignedEmails.indexOf(m.email.toLowerCase()) !== -1
      );
      // Jika tidak ada anggota dicentang, otomatis kembali menjadi "Tim Studio Utama"
      const teamText =
        selectedMembers.length > 0
          ? selectedMembers.map((m) => m.name).join(", ")
          : "Tim Studio Utama";

      const updatePayload: any = {
        assignedEmails,
        team: teamText,
        workflowPhase: draftPhase,
      };

      if (
        pkgChanged ||
        !Array.isArray(project.tasks) ||
        project.tasks.length === 0
      ) {
        const pkgData = buildPackagePayload(selectedPkgId, draftPhase);
        const existingTasks: ProjectTask[] = Array.isArray(project.tasks)
          ? project.tasks
          : [];
        const mergedTasks = pkgData.tasks.map((newTask) => {
          const prev = existingTasks.find((et) => et.label === newTask.label);
          return prev
            ? {
                ...newTask,
                status: prev.status,
                updatedBy: prev.updatedBy || "",
                updatedAtStr: prev.updatedAtStr || "",
              }
            : newTask;
        });
        const calc = calculateTasksProgress(mergedTasks);
        updatePayload.packageId = pkgData.packageId;
        updatePayload.packageLabel = pkgData.packageLabel;
        updatePayload.maxRevisions = pkgData.maxRevisions;
        updatePayload.prioritySupport = pkgData.prioritySupport;
        updatePayload.tasks = mergedTasks;
        updatePayload.progress = draftPhase === "done" ? 100 : calc.progress;
        updatePayload.status =
          draftPhase === "done" ? "Finish Project / Done" : calc.statusLabel;
      }

      await updateDoc(doc(db, "projects", project.id), updatePayload);
      onRefreshProjects();
      alert("Pengaturan paket, fase & pemegang proyek berhasil disimpan!");
      setInnerTab("progress");
    } catch (err) {
      console.error("Gagal menyimpan pengaturan proyek:", err);
      alert("Gagal menyimpan pengaturan proyek.");
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleAssignEmail = (email: string) => {
    const lower = email.toLowerCase();
    setAssignedEmails((prev) =>
      prev.indexOf(lower) !== -1
        ? prev.filter((em) => em !== lower)
        : [...prev, lower]
    );
  };

  const previewCalc = calculateTasksProgress(draftTasks);
  const bpActive = getPackageBlueprint(project.packageId);
  const currentPhaseDef = getWorkflowPhaseDef(inferWorkflowPhase(project));
  const draftPhaseDef = getWorkflowPhaseDef(draftPhase);
  const currentPkgLabel = project.packageLabel || bpActive.label;
  const maxRevisions = project.maxRevisions || bpActive.maxRevisions;
  const revisionsUsed = Number(project.revisionsUsed || 0);
  const isPriority =
    typeof project.prioritySupport === "boolean"
      ? project.prioritySupport
      : bpActive.prioritySupport;

  const tagStyle = (tag: string) => {
    if (tag === "Revisi") return "bg-rose-100 text-rose-800 border-rose-200";
    if (tag === "ACC / Final")
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    if (tag === "Auto Progress")
      return "bg-emerald-700 text-white border-emerald-700";
    if (tag === "DED") return "bg-amber-100 text-amber-800 border-amber-200";
    if (tag === "3D Visual") return "bg-sky-100 text-sky-800 border-sky-200";
    return "bg-neutral-200 text-neutral-800 border-neutral-300";
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-2 md:p-5">
      <div className="bg-white border border-neutral-300 w-full max-w-4xl h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* HEADER PROYEK, FASE KANBAN & BAR PROGRES OTOMATIS */}
        <div className="p-4 md:p-5 border-b border-neutral-200 bg-neutral-50 space-y-3 shrink-0">
          <div className="flex justify-between items-start gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="text-[10px] uppercase tracking-[0.16em] px-2 py-0.5 bg-neutral-900 text-white font-medium">
                  {currentPkgLabel}
                </span>
                <span
                  className={`text-[10px] uppercase tracking-wider px-2 py-0.5 border font-semibold ${currentPhaseDef.badgeClass}`}
                >
                  Fase {currentPhaseDef.step}: {currentPhaseDef.shortTitle}
                </span>
                {isPriority && (
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 font-semibold">
                    Priority Support
                  </span>
                )}
                {!canEditAndChat && (
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-sky-100 text-sky-900 border border-sky-200 inline-flex items-center gap-1">
                    <Eye size={11} /> Mode Pantau
                  </span>
                )}
              </div>
              <h3 className="text-lg font-semibold text-neutral-900">
                {project.name}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Pemegang Proyek:{" "}
                <span className="text-neutral-800 font-medium">
                  {project.team || "Tim Studio Utama"}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={project.driveLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] uppercase tracking-wider px-2.5 py-1.5 border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 inline-flex items-center gap-1"
              >
                Drive <ExternalLink size={12} />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* BAR PROGRES & TRACKER REVISI */}
          <div className="bg-white border border-neutral-200 p-3 space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
              <span className="text-neutral-700">
                Status:{" "}
                <strong className="text-neutral-900">{project.status}</strong>
              </span>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 text-[11px] text-neutral-600 border border-neutral-200 bg-neutral-50 px-2 py-0.5">
                  <span>
                    Revisi:{" "}
                    <strong
                      className={
                        revisionsUsed > maxRevisions
                          ? "text-rose-600"
                          : "text-neutral-900"
                      }
                    >
                      {revisionsUsed} / {maxRevisions}x
                    </strong>
                  </span>
                  {isPrincipal && (
                    <span className="inline-flex items-center gap-0.5 ml-1">
                      <button
                        type="button"
                        onClick={() => handleUpdateRevisions(-1)}
                        className="p-0.5 hover:bg-neutral-200 cursor-pointer"
                        title="Kurangi hitungan revisi"
                      >
                        <Minus size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateRevisions(1)}
                        className="p-0.5 hover:bg-neutral-200 cursor-pointer"
                        title="Tambah hitungan revisi"
                      >
                        <Plus size={11} />
                      </button>
                    </span>
                  )}
                </div>
                <span className="font-bold text-neutral-900 text-sm">
                  {project.progress || 0}%
                </span>
              </div>
            </div>
            <div className="w-full bg-neutral-200 h-2 overflow-hidden">
              <div
                className="bg-neutral-900 h-full transition-all duration-500"
                style={{ width: `${project.progress || 0}%` }}
              />
            </div>
          </div>

          {/* SUB-TAB NAVIGASI */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setInnerTab("chat")}
              className={`px-3.5 py-2 text-[11px] uppercase tracking-wider font-medium inline-flex items-center gap-1.5 cursor-pointer border ${
                innerTab === "chat"
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
              }`}
            >
              <MessageSquare size={13} /> Chat & Media ({messages.length})
            </button>
            <button
              type="button"
              onClick={() => setInnerTab("progress")}
              className={`px-3.5 py-2 text-[11px] uppercase tracking-wider font-medium inline-flex items-center gap-1.5 cursor-pointer border ${
                innerTab === "progress"
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
              }`}
            >
              <Layers size={13} /> Fase & Progres
            </button>
            {isPrincipal && (
              <button
                type="button"
                onClick={() => setInnerTab("settings")}
                className={`px-3.5 py-2 text-[11px] uppercase tracking-wider font-medium inline-flex items-center gap-1.5 cursor-pointer border ${
                  innerTab === "settings"
                    ? "bg-neutral-900 text-white border-neutral-900"
                    : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
                }`}
              >
                <Settings size={13} /> Paket & Tim
              </button>
            )}
          </div>
        </div>

        {/* ================================================================ */}
        {/* TAB 1: CHAT PROYEK GAYA WA (FOTO, VIDEO, REPLY & AUTO-UPDATE)    */}
        {/* ================================================================ */}
        {innerTab === "chat" && (
          <>
            <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-3.5 bg-[#efeae2]">
              {loadingChat ? (
                <div className="text-center py-12 text-xs text-neutral-500">
                  Memuat ruang obrolan proyek...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-16 text-xs text-neutral-600 space-y-1 bg-white/80 max-w-md mx-auto p-6 border border-neutral-200">
                  <MessageSquare
                    size={24}
                    className="mx-auto text-neutral-400 mb-2"
                  />
                  <p className="font-medium text-neutral-800">
                    Belum ada obrolan di proyek ini.
                  </p>
                  <p>
                    Gunakan ruang ini untuk koordinasi tim, kirim foto/video
                    progres, dan asistensi desain.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderEmail === myEmail;
                  const isMsgPrincipal = msg.senderRole === "Principal";
                  const videoInfo = msg.videoUrl
                    ? parseVideoEmbed(msg.videoUrl)
                    : null;

                  if (msg.isProgressUpdate) {
                    return (
                      <div key={msg.id} className="flex justify-center">
                        <div className="w-full max-w-xl bg-white border-l-4 border-emerald-600 border border-neutral-200 p-3.5 shadow-sm space-y-1.5">
                          <div className="flex flex-wrap justify-between items-center gap-2">
                            <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-700 inline-flex items-center gap-1">
                              <CheckCircle2 size={13} /> Update Progres —{" "}
                              {msg.senderName}
                            </span>
                            <span className="text-[11px] font-bold px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {msg.prevProgress ?? 0}% → {msg.newProgress ?? 0}%
                            </span>
                          </div>
                          {msg.newStatusLabel && (
                            <p className="text-[11px] font-semibold text-neutral-800">
                              {msg.newStatusLabel}
                            </p>
                          )}
                          <p className="text-xs text-neutral-600 whitespace-pre-wrap leading-relaxed">
                            {msg.text}
                          </p>
                          <div className="flex justify-between items-center pt-1 text-[10px] text-neutral-400">
                            <span>
                              {msg.dateStr} • {msg.timeStr}
                            </span>
                            {isPrincipal && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(msg.id)}
                                className="hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`max-w-[90%] sm:max-w-[78%] rounded-sm border p-3 space-y-2 shadow-sm ${
                          isMine
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-900 border-neutral-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold">
                              {msg.senderName}
                            </span>
                            {isMsgPrincipal && (
                              <span
                                className={`px-1.5 py-0.5 uppercase tracking-wider text-[9px] ${
                                  isMine
                                    ? "bg-white/20 text-white"
                                    : "bg-neutral-900 text-white"
                                }`}
                              >
                                Principal
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-1.5 py-0.5 border text-[9px] uppercase tracking-wider font-medium ${tagStyle(
                              msg.stageTag || "Update"
                            )}`}
                          >
                            {msg.stageTag || "Update"}
                          </span>
                        </div>

                        {msg.replyToName && (
                          <div
                            className={`text-[11px] px-2.5 py-1.5 border-l-2 ${
                              isMine
                                ? "bg-white/10 border-white/60 text-neutral-200"
                                : "bg-neutral-100 border-neutral-900 text-neutral-600"
                            }`}
                          >
                            <span className="font-semibold block text-[10px]">
                              Membalas {msg.replyToName}
                            </span>
                            <span className="line-clamp-2">
                              {msg.replyToText}
                            </span>
                          </div>
                        )}

                        {msg.imageData && (
                          <div
                            onClick={() => setLightboxImg(msg.imageData)}
                            className="cursor-pointer overflow-hidden border border-black/15 bg-black/5"
                          >
                            <img
                              src={msg.imageData}
                              alt="Lampiran Foto"
                              className="max-h-64 w-full object-contain hover:opacity-95 transition-opacity"
                            />
                          </div>
                        )}

                        {videoInfo && (
                          <div className="space-y-1">
                            {videoInfo.kind === "iframe" && (
                              <div className="aspect-video w-full min-w-[240px] sm:min-w-[320px] bg-black overflow-hidden border border-black/20">
                                <iframe
                                  src={videoInfo.embedUrl}
                                  title="Video Progres"
                                  allow="autoplay; fullscreen"
                                  allowFullScreen
                                  className="w-full h-full border-0"
                                />
                              </div>
                            )}
                            {videoInfo.kind === "video" && (
                              <video
                                controls
                                src={videoInfo.embedUrl}
                                className="max-h-64 w-full bg-black"
                              />
                            )}
                            <a
                              href={msg.videoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1 text-[10px] underline ${
                                isMine ? "text-neutral-300" : "text-neutral-600"
                              }`}
                            >
                              <Video size={11} /> Buka Video di Tab Baru
                            </a>
                          </div>
                        )}

                        {msg.text && (
                          <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                            {msg.text}
                          </p>
                        )}

                        {msg.link && (
                          <a
                            href={msg.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1.5 text-[11px] underline break-all ${
                              isMine
                                ? "text-neutral-200 hover:text-white"
                                : "text-neutral-700 hover:text-neutral-900"
                            }`}
                          >
                            <Link2 size={12} className="shrink-0" /> Buka
                            Lampiran / Drive
                          </a>
                        )}

                        <div className="flex items-center justify-between gap-4 pt-1 text-[10px] text-neutral-400">
                          <span>
                            {msg.dateStr} • {msg.timeStr}
                          </span>
                          <div className="flex items-center gap-2">
                            {canEditAndChat && (
                              <button
                                type="button"
                                onClick={() => setReplyTarget(msg)}
                                title="Balas pesan ini"
                                className="hover:text-emerald-400 cursor-pointer"
                              >
                                <Reply size={12} />
                              </button>
                            )}
                            {(isMine || isPrincipal) && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(msg.id)}
                                title="Hapus pesan"
                                className="hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {canEditAndChat ? (
              <form
                onSubmit={handleSendMessage}
                className="p-3.5 border-t border-neutral-200 bg-white space-y-2 shrink-0"
              >
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleSelectPhoto}
                />

                {replyTarget && (
                  <div className="flex justify-between items-center bg-neutral-100 border-l-2 border-neutral-900 px-3 py-1.5 text-xs">
                    <div className="truncate">
                      <span className="font-semibold text-neutral-800">
                        Membalas {replyTarget.senderName}:{" "}
                      </span>
                      <span className="text-neutral-600">
                        {replyTarget.text || "Foto/Video"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      className="text-neutral-500 hover:text-neutral-900 ml-2 cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {pendingPhoto && (
                  <div className="flex items-center gap-3 bg-neutral-50 border border-neutral-200 p-2">
                    <img
                      src={pendingPhoto}
                      alt="Preview"
                      className="h-14 w-20 object-cover border border-neutral-300"
                    />
                    <span className="text-xs text-neutral-600 flex-1">
                      Foto siap dikirim ke chat proyek
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingPhoto("")}
                      className="text-rose-600 hover:text-rose-800 text-xs px-2 py-1 cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={stageTag}
                    onChange={(e) => setStageTag(e.target.value)}
                    className="px-2 py-1.5 border border-neutral-300 text-xs bg-neutral-50 focus:outline-none focus:border-neutral-900"
                  >
                    <option value="Update">Label: Update</option>
                    <option value="Konsep">Label: Konsep</option>
                    <option value="3D Visual">Label: 3D Visual</option>
                    <option value="DED">Label: DED</option>
                    <option value="Revisi">Label: Revisi</option>
                    <option value="ACC / Final">Label: ACC / Final</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className={`px-2.5 py-1.5 border text-xs inline-flex items-center gap-1 cursor-pointer ${
                      pendingPhoto
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                    }`}
                  >
                    <ImageIcon size={13} /> Kirim Foto
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowVideoInput(!showVideoInput)}
                    className={`px-2.5 py-1.5 border text-xs inline-flex items-center gap-1 cursor-pointer ${
                      showVideoInput || videoLinkInput
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                    }`}
                  >
                    <Video size={13} /> Kirim Video
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowLinkInput(!showLinkInput)}
                    className={`px-2.5 py-1.5 border text-xs inline-flex items-center gap-1 cursor-pointer ${
                      showLinkInput || attachLink
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                    }`}
                  >
                    <Link2 size={13} /> Link File
                  </button>
                </div>

                {showVideoInput && (
                  <input
                    type="url"
                    value={videoLinkInput}
                    onChange={(e) => setVideoLinkInput(e.target.value)}
                    placeholder="Tempel link video Google Drive / YouTube (otomatis jadi player di chat)"
                    className="w-full px-3 py-2 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                  />
                )}

                {showLinkInput && (
                  <input
                    type="url"
                    value={attachLink}
                    onChange={(e) => setAttachLink(e.target.value)}
                    placeholder="Tempel link folder Google Drive / PDF referensi..."
                    className="w-full px-3 py-2 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                  />
                )}

                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendMessage(e as any);
                      }
                    }}
                    placeholder="Tulis pesan obrolan, update revisi, atau keterangan foto/video... (Enter untuk kirim)"
                    className="flex-1 px-3 py-2 border border-neutral-300 text-xs sm:text-sm focus:outline-none focus:border-neutral-900 resize-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      sending ||
                      (!messageText.trim() &&
                        !pendingPhoto &&
                        !videoLinkInput.trim() &&
                        !attachLink.trim())
                    }
                    className="bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-2 text-xs uppercase tracking-wider font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-stretch"
                  >
                    <Send size={14} /> {sending ? "..." : "Kirim"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-3.5 border-t border-neutral-200 bg-sky-50 text-sky-900 text-xs flex items-center justify-between gap-2 shrink-0">
                <span className="inline-flex items-center gap-2">
                  <Eye size={15} className="shrink-0" />
                  <span>
                    <strong>Mode Pantau:</strong> Proyek ini dikerjakan oleh{" "}
                    <strong>{project.team}</strong>. Kamu dapat melihat seluruh
                    perkembangan, foto, dan video di sini.
                  </span>
                </span>
              </div>
            )}
          </>
        )}

        {/* ================================================================ */}
        {/* TAB 2: FASE KANBAN + PROGRES HARIAN & CHECKLIST PAKET            */}
        {/* ================================================================ */}
        {innerTab === "progress" && (
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 bg-neutral-50">
            <div className="bg-white border border-neutral-200 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-neutral-400 block">
                    Posisi Kolom Kanban Saat Ini
                  </span>
                  <h4 className="text-sm font-semibold text-neutral-900">
                    Fase {draftPhaseDef.step}: {draftPhaseDef.title} (
                    {draftPhaseDef.duration})
                  </h4>
                </div>
                {canEditAndChat && (
                  <select
                    value={draftPhase}
                    onChange={(e) =>
                      setDraftPhase(e.target.value as WorkflowPhaseId)
                    }
                    className="px-3 py-1.5 border border-neutral-300 text-xs bg-neutral-50 focus:outline-none focus:border-neutral-900 cursor-pointer"
                  >
                    {WORKFLOW_PHASES.map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        {ph.step} — {ph.title} ({ph.duration})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="bg-neutral-50 border border-neutral-200 p-3 space-y-1">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-neutral-500 flex items-center gap-1">
                  <Info size={12} /> Lingkup Kerja Fase {draftPhaseDef.step}
                </p>
                <ul className="list-disc pl-4 space-y-1 text-xs text-neutral-600">
                  {draftPhaseDef.deliverables.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                  Checklist Otomatis Berdasarkan Paket
                </p>
                <h4 className="text-sm font-semibold text-neutral-900 mt-0.5">
                  {currentPkgLabel}
                </h4>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Status item: <strong>Belum (0%)</strong> •{" "}
                  <strong>Proses (50% bobot)</strong> •{" "}
                  <strong>Selesai (100% bobot)</strong>
                </p>
              </div>
              <div className="text-left sm:text-right bg-neutral-900 text-white px-4 py-2 shrink-0">
                <span className="text-[9px] uppercase tracking-wider text-neutral-300 block">
                  Kalkulasi Progres
                </span>
                <span className="text-xl font-semibold">
                  {draftPhase === "done" ? 100 : previewCalc.progress}%
                </span>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 divide-y divide-neutral-200">
              {draftTasks.map((task, idx) => (
                <div
                  key={task.id}
                  className="p-3.5 px-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 hover:bg-neutral-50"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-neutral-400">
                        {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                      </span>
                      {task.group && (
                        <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 bg-neutral-100 text-neutral-600 border border-neutral-200">
                          {task.group}
                        </span>
                      )}
                      <span
                        className={`text-sm font-medium ${
                          task.status === "done"
                            ? "text-emerald-800 line-through"
                            : "text-neutral-900"
                        }`}
                      >
                        {task.label}
                      </span>
                    </div>
                    {task.updatedBy && (
                      <p className="text-[10px] text-neutral-400 pl-6">
                        Terakhir diubah oleh {task.updatedBy}{" "}
                        {task.updatedAtStr ? `• ${task.updatedAtStr}` : ""}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={!canEditAndChat}
                      onClick={() => handleSetTaskStatus(task.id, "todo")}
                      className={`px-2.5 py-1 text-[10px] uppercase tracking-wider border cursor-pointer disabled:cursor-default ${
                        task.status === "todo"
                          ? "bg-neutral-800 text-white border-neutral-800 font-semibold"
                          : "bg-white text-neutral-500 border-neutral-300 hover:bg-neutral-100"
                      }`}
                    >
                      Belum
                    </button>
                    <button
                      type="button"
                      disabled={!canEditAndChat}
                      onClick={() =>
                        handleSetTaskStatus(task.id, "in_progress")
                      }
                      className={`px-2.5 py-1 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer disabled:cursor-default ${
                        task.status === "in_progress"
                          ? "bg-amber-500 text-white border-amber-500 font-semibold"
                          : "bg-white text-neutral-500 border-neutral-300 hover:bg-amber-50"
                      }`}
                    >
                      <Clock size={11} /> Proses
                    </button>
                    <button
                      type="button"
                      disabled={!canEditAndChat}
                      onClick={() => handleSetTaskStatus(task.id, "done")}
                      className={`px-2.5 py-1 text-[10px] uppercase tracking-wider border inline-flex items-center gap-1 cursor-pointer disabled:cursor-default ${
                        task.status === "done"
                          ? "bg-emerald-600 text-white border-emerald-600 font-semibold"
                          : "bg-white text-neutral-500 border-neutral-300 hover:bg-emerald-50"
                      }`}
                    >
                      <Check size={11} /> Selesai
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {canEditAndChat ? (
              <form
                onSubmit={handleSubmitDailyProgress}
                className="bg-white border border-neutral-200 p-4 space-y-3"
              >
                <label className="block text-xs font-semibold text-neutral-900">
                  Catatan Progres Harian (Otomatis masuk ke Chat Proyek &
                  Laporan Desain)
                </label>
                <textarea
                  rows={3}
                  value={dailyNote}
                  onChange={(e) => setDailyNote(e.target.value)}
                  placeholder="Tuliskan pekerjaan hari ini, tahapan yang diselesaikan, atau kendala desain..."
                  className="w-full px-3 py-2 border border-neutral-300 text-xs sm:text-sm focus:outline-none focus:border-neutral-900"
                />
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <p className="text-[11px] text-neutral-500">
                    Hasil baru:{" "}
                    <strong className="text-neutral-900">
                      {draftPhase === "done" ? 100 : previewCalc.progress}% •{" "}
                      {draftPhaseDef.title}
                    </strong>
                  </p>
                  <button
                    type="submit"
                    disabled={savingProgress}
                    className="bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 size={14} />
                    {savingProgress
                      ? "Menyimpan..."
                      : "Simpan & Update Progres Otomatis"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="bg-sky-50 border border-sky-200 p-3.5 text-xs text-sky-900 flex items-center gap-2">
                <Eye size={15} />
                Hanya tim pemegang proyek ({project.team}) dan Principal yang
                dapat mengubah fase & status tahapan.
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: PENGATURAN PAKET, TIM & HAPUS PROYEK (KHUSUS PRINCIPAL)   */}
        {/* ================================================================ */}
        {innerTab === "settings" && isPrincipal && (
          <div className="flex-1 overflow-y-auto p-5 space-y-6 bg-neutral-50">
            <div className="bg-white border border-neutral-200 p-5 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                  <Layers size={16} /> Jenis Paket & Fase Alur Kerja
                </h4>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Daftar tahapan & bobot persentase otomatis mengikuti jenis
                  paket (tanpa menampilkan angka harga).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Jenis Paket Desain
                  </label>
                  <select
                    value={selectedPkgId}
                    onChange={(e) =>
                      setSelectedPkgId(e.target.value as PackageId)
                    }
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm bg-white focus:outline-none focus:border-neutral-900"
                  >
                    {PACKAGE_OPTIONS.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.label} (Kuota Revisi {pkg.maxRevisions}x)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Kolom Fase Kanban
                  </label>
                  <select
                    value={draftPhase}
                    onChange={(e) =>
                      setDraftPhase(e.target.value as WorkflowPhaseId)
                    }
                    className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm bg-white focus:outline-none focus:border-neutral-900"
                  >
                    {WORKFLOW_PHASES.map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        {ph.step} — {ph.title} ({ph.duration})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 p-5 space-y-3">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                    <Users size={16} /> Tetapkan Anggota Pemegang Proyek
                  </h4>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Kosongkan semua centang (atau klik tombol reset) jika proyek
                    ingin dikembalikan ke <strong>Tim Studio Utama</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={handleResetTeamToMain}
                  className="px-3 py-1.5 text-[11px] uppercase tracking-wider border border-neutral-900 bg-white hover:bg-neutral-900 hover:text-white text-neutral-900 font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors disabled:opacity-50"
                >
                  <RotateCcw size={12} /> Reset ke Tim Studio Utama
                </button>
              </div>

              <div className="text-xs bg-neutral-50 border border-neutral-200 px-3 py-2 text-neutral-700">
                Status tim yang akan disimpan:{" "}
                <strong className="text-neutral-900">
                  {assignedEmails.length > 0
                    ? teamList
                        .filter(
                          (m) =>
                            assignedEmails.indexOf(m.email.toLowerCase()) !== -1
                        )
                        .map((m) => m.name)
                        .join(", ") || "Tim Studio Utama"
                    : "Tim Studio Utama"}
                </strong>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {teamList.map((member) => {
                  const lower = member.email.toLowerCase();
                  const checked = assignedEmails.indexOf(lower) !== -1;
                  return (
                    <label
                      key={member.email}
                      className={`flex items-center gap-2.5 p-2.5 border cursor-pointer transition-all ${
                        checked
                          ? "bg-neutral-900 text-white border-neutral-900"
                          : "bg-neutral-50 text-neutral-800 border-neutral-200 hover:bg-neutral-100"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAssignEmail(member.email)}
                        className="accent-emerald-500 cursor-pointer"
                      />
                      <div className="overflow-hidden">
                        <p className="text-xs font-medium truncate">
                          {member.name}
                        </p>
                        <p
                          className={`text-[10px] truncate ${
                            checked ? "text-neutral-300" : "text-neutral-500"
                          }`}
                        >
                          {member.role}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingSettings}
                onClick={handleSaveProjectSettings}
                className="bg-neutral-900 hover:bg-neutral-800 text-white px-6 py-2.5 text-xs uppercase tracking-wider font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingSettings ? "Menyimpan..." : "Simpan Paket, Fase & Tim"}
              </button>
            </div>

            {/* ZONA HAPUS PROYEK (KHUSUS PRINCIPAL) */}
            <div className="bg-rose-50/60 border border-rose-200 p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="space-y-1">
                <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
                  <AlertCircle size={15} /> Hapus Proyek (Pending / Batal)
                </h4>
                <p className="text-xs text-rose-700">
                  Menghapus <strong>{project.name}</strong> akan menghilangkan
                  kartu proyek ini dari Papan Kanban dan daftar proyek aktif.
                </p>
              </div>
              <button
                type="button"
                disabled={deletingProject}
                onClick={handleDeleteProject}
                className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 text-xs uppercase tracking-wider font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Trash2 size={14} />
                {deletingProject ? "Menghapus..." : "Hapus Proyek Ini"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* LIGHTBOX FULLSCREEN FOTO DI CHAT */}
      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            className="absolute top-4 right-4 text-white/80 hover:text-white p-2 cursor-pointer"
          >
            <X size={26} />
          </button>
          <img
            src={lightboxImg}
            alt="Zoom Foto"
            className="max-h-[90vh] max-w-[92vw] object-contain"
          />
        </div>
      )}
    </div>
  );
}
