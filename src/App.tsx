import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  FolderKanban,
  FileText,
  Users,
  Clock,
  ExternalLink,
  Building,
  CheckCircle2,
  UserCheck,
  Briefcase,
  Send,
  PlusCircle,
  Settings,
  Save,
  LogOut,
  ShieldCheck,
  Globe,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  GripVertical,
  ArrowUpRight,
  MessageSquare,
  PenTool,
  Eye,
  LayoutGrid,
  Plus,
  Info,
  Menu,
  Palette,
  Camera,
  Edit2,
  AlertCircle,
  RotateCcw,
  Upload,
  Lock,
  X,
} from "lucide-react";
import { db } from "./firebase";
import IntroLoader from "./IntroLoader";
import StudioMusicPlayer from "./StudioMusicPlayer";
import FloatingChatDock, {
  ChatMemberItem,
  DirectChatMessage,
} from "./FloatingChatDock";
import InternshipManager from "./InternshipManager";
import StaffStudioManager from "./StaffStudioManager";
import ProjectWhiteboard from "./ProjectWhiteboard";
import ClientBriefPage from "./ClientBriefPage";
import ClientBriefsAdmin from "./ClientBriefsAdmin";
import MemberDetailModal from "./MemberDetailModal";
import ProjectHubModal, {
  PACKAGE_OPTIONS,
  PackageId,
  buildPackagePayload,
  WORKFLOW_PHASES,
  WorkflowPhaseId,
  inferWorkflowPhase,
  getWorkflowPhaseDef,
} from "./ProjectHubModal";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
} from "firebase/auth";
import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  setDoc,
  doc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  deleteDoc,
} from "firebase/firestore";

const auth = getAuth();

const PROJECT_TITLE_COLORS = [
  { hex: "#171717", label: "Hitam (Default)" },
  { hex: "#b91c1c", label: "Merah" },
  { hex: "#9a3412", label: "Cokelat Bata" },
  { hex: "#a16207", label: "Oker / Emas" },
  { hex: "#047857", label: "Hijau Emerald" },
  { hex: "#0f766e", label: "Teal" },
  { hex: "#1d4ed8", label: "Biru" },
  { hex: "#6d28d9", label: "Ungu" },
  { hex: "#be185d", label: "Magenta" },
];

function getInitials(name: string): string {
  const parts = (name || "").trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "TM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getTodayDateStr(): string {
  const d = new Date();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${d.getFullYear()}-${m < 10 ? "0" + m : m}-${
    day < 10 ? "0" + day : day
  }`;
}

// Crop kotak tengah & kompres foto profil agar ringan (< 60 KB) dan aman disimpan di Firestore
function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file foto"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Format foto tidak didukung"));
      img.onload = () => {
        const size = 256;
        const srcW = img.naturalWidth || 256;
        const srcH = img.naturalHeight || 256;
        const minSide = Math.min(srcW, srcH);
        const sx = Math.floor((srcW - minSide) / 2);
        const sy = Math.floor((srcH - minSide) / 2);

        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia"));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function UserAvatar({
  name,
  photoUrl,
  sizeClass = "w-9 h-9 text-xs",
}: {
  name: string;
  photoUrl?: string;
  sizeClass?: string;
}) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [photoUrl]);

  if (photoUrl && !imgErr) {
    return (
      <img
        src={photoUrl}
        alt={name}
        onError={() => setImgErr(true)}
        className={`${sizeClass} rounded-full object-cover border border-neutral-300 shrink-0 bg-neutral-100`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} rounded-full bg-neutral-900 text-white font-semibold flex items-center justify-center border border-neutral-300 shrink-0`}
    >
      {getInitials(name)}
    </span>
  );
}

export default function App() {
  useEffect(() => {
    document.title = "Atelier Duasisi — Architecture & Interior Design Studio";
  }, []);
  const [showIntro, setShowIntro] = useState(true);
  const [currentView, setCurrentView] = useState<
    "landing" | "login" | "portal"
  >("landing");
  const [landingTab, setLandingTab] = useState<
    "home" | "about" | "portfolio" | "competition" | "contact" | "brief"
  >(() => {
    const search = (window.location.search || "").toLowerCase();
    return search.indexOf("brief") !== -1 || search.indexOf("kuesioner") !== -1
      ? "brief"
      : "home";
  });
  const [portfolioSubCategory, setPortfolioSubCategory] = useState<
    "all" | "commercial" | "residential" | "social" | "competition"
  >("all");

  // State untuk Hero Slider & Modal Galeri Proyek
  const [currentSlide, setCurrentSlide] = useState(0);
  const [selectedProjectModal, setSelectedProjectModal] = useState<any | null>(
    null
  );
  const [modalImageIndex, setModalImageIndex] = useState(0);

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userEmailInput, setUserEmailInput] = useState("");
  const [userPasswordInput, setUserPasswordInput] = useState("");
  const [isPrincipal, setIsPrincipal] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // ==========================================
  // STATE ABSENSI HARIAN, IZIN & STATUS TIM
  // ==========================================
  const [attendanceStatus, setAttendanceStatus] = useState<
    "Belum Absen" | "Hadir" | "Selesai" | "Izin"
  >("Belum Absen");
  const [attendanceDocId, setAttendanceDocId] = useState<string | null>(null);
  const [attendanceReason, setAttendanceReason] = useState("");
  const [showLeaveTab, setShowLeaveTab] = useState(false);
  const [leaveReasonInput, setLeaveReasonInput] = useState("");
  const [todayAttendanceMap, setTodayAttendanceMap] = useState<{
    [email: string]: any;
  }>({});
  const [teamStatusFilter, setTeamStatusFilter] = useState<
    "all" | "Hadir" | "Izin" | "Selesai" | "Belum Absen"
  >("all");
  const [loading, setLoading] = useState(false);

  // ==========================================
  // STATE PROFIL MANDIRI (GANTI FOTO & NAMA)
  // ==========================================
  const [userProfilesMap, setUserProfilesMap] = useState<{
    [email: string]: {
      displayName?: string;
      photoUrl?: string;
      authPhotoUrl?: string;
    };
  }>({});
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editProfileName, setEditProfileName] = useState("");
  const [editProfilePhoto, setEditProfilePhoto] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  // ==========================================
  // STATE UNTUK CMS WEB PUBLIK
  // ==========================================
  const [publicPortfolio, setPublicPortfolio] = useState<any[]>([]);
  const [cmsTitle, setCmsTitle] = useState("");
  const [cmsCategory, setCmsCategory] = useState("commercial");
  const [cmsLocation, setCmsLocation] = useState("");
  const [cmsYear, setCmsYear] = useState(new Date().getFullYear().toString());
  const [cmsDesc, setCmsDesc] = useState("");
  const [cmsCover, setCmsCover] = useState("");
  const [cmsGallery, setCmsGallery] = useState("");
  const [cmsSubmitting, setCmsSubmitting] = useState(false);
  const [editingCmsId, setEditingCmsId] = useState<string | null>(null);
  const [draggedCmsIndex, setDraggedCmsIndex] = useState<number | null>(null);
  const [cmsReordering, setCmsReordering] = useState(false);

  // ==========================================
  // STATE KANBAN, HUB CHAT/PROGRES, WHITEBOARD & DETAIL ANGGOTA
  // ==========================================
  const [assistanceProjectId, setAssistanceProjectId] = useState<string | null>(
    null
  );
  const [whiteboardProjectId, setWhiteboardProjectId] = useState<string | null>(
    null
  );
  const [assistanceCounts, setAssistanceCounts] = useState<{
    [projectId: string]: number;
  }>({});
  const [projectViewMode, setProjectViewMode] = useState<"kanban" | "grid">(
    "kanban"
  );
  const [projectFilter, setProjectFilter] = useState<
    "all" | "mine" | "active" | "done"
  >("all");
  const [projectSearch, setProjectSearch] = useState("");
  const [draggedProjectId, setDraggedProjectId] = useState<string | null>(null);
  const [dragOverPhase, setDragOverPhase] = useState<WorkflowPhaseId | null>(
    null
  );
  const [openPhaseInfoId, setOpenPhaseInfoId] =
    useState<WorkflowPhaseId | null>(null);
  const [quickAddPhaseModal, setQuickAddPhaseModal] =
    useState<WorkflowPhaseId | null>(null);
  const [colorPickerProjectId, setColorPickerProjectId] = useState<
    string | null
  >(null);
  const [selectedMemberDetail, setSelectedMemberDetail] = useState<{
    member: any;
    initialTab: "attendance" | "progress" | "chat";
  } | null>(null);
  const [privateChatCounts, setPrivateChatCounts] = useState<{
    [email: string]: number;
  }>({});

  const studioLogoUrl =
    "https://lh3.googleusercontent.com/d/1vvDEhKNalvn0WCR1JI_FBV3C2FjdnQvF";
  const headerLogoUrl =
    "https://lh3.googleusercontent.com/d/1WjLwdz_iVip-E7usGaZrrOkPkxMkAmKh";

  const aksenPhotos = [
    "https://lh3.googleusercontent.com/d/1_gPK7dqfht2VeTRqCyTL-SvL60TfwtzG",
    "https://lh3.googleusercontent.com/d/1lGZjxAR42fHw2lOPF23Xlstkhg6yNQrE",
    "https://lh3.googleusercontent.com/d/1AhCha2Yokhcw_RYmNdu0FbRPB6FrP2Ey",
    "https://lh3.googleusercontent.com/d/1bQtdkkngNx_Pp8cR6kM3WctJ0S-hr1T1",
    "https://lh3.googleusercontent.com/d/1hGgsjQ2Gqgrd0pSirnjqRn_s1-VqZcHP",
    "https://lh3.googleusercontent.com/d/10DMTkXoBSdo60Gdpeur5WphuwJAwj8dI",
    "https://lh3.googleusercontent.com/d/1yxYUGNFwWCwMxFLApEm5cHWtPf94RpQB",
  ];

  const aksenBackyardPhotos = [
    "https://lh3.googleusercontent.com/d/1beP9BpKz-nJRWWe0EqUtZjllgtV6eNRo",
    "https://lh3.googleusercontent.com/d/1_eizZ4A05OirrD_hwUNhlB3rO7PaYsgW",
    "https://lh3.googleusercontent.com/d/19pSNrGGjrJwktWIrjWd-K37vNe_CaBb0",
    "https://lh3.googleusercontent.com/d/1E6gStdKhdQv3KR04AmHo889QPexBnnAu",
    "https://lh3.googleusercontent.com/d/17fMXoFGN5LR6dF90Ii4mITeZpvialRYi",
    "https://lh3.googleusercontent.com/d/1JZt6RrdH7b2CoCIqceEXpoRw6QDi17B5",
    "https://lh3.googleusercontent.com/d/1J2vJBgq9kVVi4Pa5XsL5ZA45NxIH8Q8V",
    "https://lh3.googleusercontent.com/d/1g2SeKh5DH3ssDbFx1yclBrfo-H9yW55K",
    "https://lh3.googleusercontent.com/d/1S24cpL8TTb7ZnikGMhgxpO2Wxc2TdNdR",
  ];

  const sanamaBatamPhotos = [
    "https://lh3.googleusercontent.com/d/1LJxQe96gcUni2smPriqkqATfpyF7q4ki",
    "https://lh3.googleusercontent.com/d/1bCPvpMbVOGxBBNA-XnfwjkHIJQui7y98",
    "https://lh3.googleusercontent.com/d/1JGmzmYfaNwjEIWki67dgaKd3B2MvtWaD",
    "https://lh3.googleusercontent.com/d/1fX2zStx7OyoQWSjXICAQ7GaHkT9AsGvH",
    "https://lh3.googleusercontent.com/d/1F0PiyeamRRdXgMmMD16YsBjOiirIwPNn",
    "https://lh3.googleusercontent.com/d/1cD9kfEVp7C2UGlM8i1PEVv7uBC7wxb07",
  ];

  const heroSlides = [
    ...aksenPhotos.map((img, i) => ({
      title: "Aksén Coffee — Private Slow Bar",
      location: "Pekanbaru, Riau",
      category: "Commercial Interior",
      year: "2026",
      image: img,
      slideNumber: `0${i + 1}`,
    })),
    ...aksenBackyardPhotos.map((img) => ({
      title: "Aksén Coffee Backyard",
      location: "Pekanbaru, Riau",
      category: "Commercial & Outdoor Space",
      year: "2026",
      image: img,
    })),
    ...sanamaBatamPhotos.map((img, i) => ({
      title: "Sanama+ Batam",
      location: "Batam, Kepulauan Riau",
      category: "Commercial & Millwork",
      year: "2026",
      image: img,
      slideNumber: `${i + 8 < 10 ? "0" : ""}${i + 8}`,
    })),
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
    }, 8500);
    return () => clearInterval(timer);
  }, [heroSlides.length, currentSlide]);

  const nextSlide = () =>
    setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
  const prevSlide = () =>
    setCurrentSlide(
      (prev) => (prev - 1 + heroSlides.length) % heroSlides.length
    );

  const allPortfolioProjects = [
    {
      id: "aksen-coffee",
      name: "Aksén Coffee — Private Slow Bar",
      category: "commercial",
      categoryLabel: "Commercial",
      location: "Pekanbaru",
      year: "2026",
      desc: "Perancangan ruang slow bar kopi dengan eksplorasi material kayu hangat, pencahayaan intim, dan detail meja bar yang memfokuskan interaksi antara penyeduh dan penikmat kopi.",
      cover: aksenPhotos[0],
      gallery: aksenPhotos,
    },
    {
      id: "aksen-backyard",
      name: "Aksén Coffee — Backyard",
      category: "commercial",
      categoryLabel: "Commercial & Outdoor",
      location: "Pekanbaru",
      year: "2026",
      desc: "Perancangan tata letak area komersial luar ruang (outdoor) dengan elemen lanskap tropis untuk menciptakan ruang komunal komersial yang santai dan menyatu dengan alam.",
      cover: aksenBackyardPhotos[0],
      gallery: aksenBackyardPhotos,
    },
    {
      id: "sanama-batam",
      name: "Sanama+ Batam",
      category: "commercial",
      categoryLabel: "Commercial",
      location: "Batam",
      year: "2026",
      desc: "Perencanaan desain interior ruang komersial dan kedai kopi dengan pendekatan fungsional, skema material HPL kontemporer, serta eksekusi detail millwork presisi.",
      cover: sanamaBatamPhotos[0],
      gallery: sanamaBatamPhotos,
    },
    {
      id: "sanama-delima",
      name: "Sanama Delima",
      category: "commercial",
      categoryLabel: "Commercial",
      location: "Pekanbaru",
      year: "2026",
      desc: "Renovasi arsitektur fasad bangunan eksisting dan penataan ulang tata ruang interior komersial dengan sentuhan identitas visual baru.",
      cover: sanamaBatamPhotos[2],
      gallery: [sanamaBatamPhotos[2], sanamaBatamPhotos[3]],
    },
    {
      id: "grande-house",
      name: "Grande House",
      category: "residential",
      categoryLabel: "Private Residence",
      location: "Jl. Siak, Pekanbaru",
      year: "2026",
      desc: "Perancangan interior hunian privat dan pengerjaan furnitur kustom (millwork) dengan pendekatan ruang modern yang hangat dan abadi.",
      cover:
        "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=1200&auto=format&fit=crop",
      gallery: [
        "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=1200&auto=format&fit=crop",
      ],
    },
  ];

  const displayPortfolio =
    publicPortfolio.length > 0 ? publicPortfolio : allPortfolioProjects;

  const filteredPortfolio =
    portfolioSubCategory === "all"
      ? displayPortfolio
      : displayPortfolio.filter((p) => p.category === portfolioSubCategory);

  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);

  const [newProjName, setNewProjName] = useState("");
  const [newProjTitleColor, setNewProjTitleColor] = useState("#171717");
  const [newProjPackage, setNewProjPackage] = useState<PackageId>("arch_pro");
  const [newProjPhase, setNewProjPhase] =
    useState<WorkflowPhaseId>("pra_desain");
  const [newProjAssignedEmails, setNewProjAssignedEmails] = useState<string[]>(
    []
  );
  const [newProjDesc, setNewProjDesc] = useState("");
  const [newProjDrive, setNewProjDrive] = useState("");

  const [reportName, setReportName] = useState("");
  const [reportProject, setReportProject] = useState("KH House");
  const [reportDesc, setReportDesc] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportsList, setReportsList] = useState<any[]>([]);

  const staffList = [
    {
      id: 1,
      name: "Muhammad Gusman",
      role: "Tim Studio / Karyawan",
      project: "Proyek Utama",
      email: "muhammadgusman12@gmail.com",
    },
    {
      id: 2,
      name: "Ruqayyah",
      role: "Tim Studio / Karyawan",
      project: "Proyek Utama",
      email: "02ruqayyahr@gmail.com",
    },
    {
      id: 3,
      name: "Saifani Nabilah",
      role: "Magang Arsitektur",
      project: "KH House",
      email: "nabilahsaifani0@gmail.com",
    },
    {
      id: 4,
      name: "Aurelia Juandina Keysa",
      role: "Magang Arsitektur",
      project: "KH House",
      email: "aurelliajuandinakeysa@gmail.com",
    },
    {
      id: 5,
      name: "Muhammad Alfikri Nofrianda",
      role: "Magang Arsitektur",
      project: "Sanama Delima",
      email: "muhammad.alfikri6609@student.unri.ac.id",
    },
    {
      id: 6,
      name: "Nailah Amorita Azza",
      role: "Magang Arsitektur",
      project: "Sanama Delima",
      email: "amoritanailah@gmail.com",
    },
    {
      id: 7,
      name: "Amelia Febrilla",
      role: "Magang Interior",
      project: "Sanama+ Sudirman 02",
      email: "ameliafebrilla0217@gmail.com",
    },
    {
      id: 8,
      name: "Alifia Zafira",
      role: "Magang Interior",
      project: "Sanama+ Sudirman 02",
      email: "alifiazafira53@gmail.com",
    },
  ];

  // ============================================================================
  // SINKRONISASI PROFIL ANGGOTA (FOTO & NAMA MANDIRI) SECARA REAL-TIME
  // ============================================================================
  useEffect(() => {
    if (!currentUser) return;
    const unsub = onSnapshot(
      collection(db, "user_profiles"),
      (snapshot) => {
        const map: {
          [email: string]: {
            displayName?: string;
            photoUrl?: string;
            authPhotoUrl?: string;
          };
        } = {};
        snapshot.forEach((d) => {
          const data = d.data() as any;
          const key = (data.email || d.id || "").toLowerCase();
          if (key) {
            map[key] = {
              displayName: data.displayName || "",
              photoUrl: data.photoUrl || "",
              authPhotoUrl: data.authPhotoUrl || "",
            };
          }
        });
        setUserProfilesMap(map);
      },
      (error) => {
        console.error("Gagal memuat profil pengguna:", error);
      }
    );
    return () => unsub();
  }, [currentUser]);

  // Simpan foto bawaan email (Firebase Auth photoURL) ke user_profiles agar terlihat anggota lain
  useEffect(() => {
    if (!currentUser || !currentUser.email) return;
    const emailLower = currentUser.email.toLowerCase();
    if (currentUser.photoURL) {
      void setDoc(
        doc(db, "user_profiles", emailLower),
        {
          email: emailLower,
          authPhotoUrl: currentUser.photoURL,
        },
        { merge: true }
      ).catch((err) => console.error("Gagal sinkron foto bawaan email:", err));
    }
  }, [currentUser]);

  // ============================================================================
  // SINKRONISASI DATA STAFF STUDIO DARI FIRESTORE
  // ============================================================================
  const [firestoreStaff, setFirestoreStaff] = useState<any[]>([]);

  const fetchFirestoreStaff = async () => {
    try {
      const snap = await getDocs(collection(db, "studio_staff"));
      const list: any[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      setFirestoreStaff(list);
    } catch (error) {
      console.error("Gagal memuat data staff studio:", error);
    }
  };

  useEffect(() => {
    if (
      currentUser &&
      (activeTab === "admin" ||
        activeTab === "dashboard" ||
        activeTab === "reports" ||
        activeTab === "projects" ||
        activeTab === "manage")
    ) {
      fetchFirestoreStaff();
    }
  }, [currentUser, activeTab]);

  const firestoreEmails = firestoreStaff.map((s) =>
    (s.email || "").toLowerCase()
  );
  const activeFirestoreStaff = firestoreStaff
    .filter((s) => s.status !== "resigned")
    .map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role || "Tim Studio",
      project:
        Array.isArray(s.projects) && s.projects.length > 0
          ? s.projects.join(", ")
          : "Proyek Utama",
      email: (s.email || "").toLowerCase(),
    }));

  const rawCombinedTeamList = [
    ...activeFirestoreStaff,
    ...staffList.filter(
      (s) => firestoreEmails.indexOf(s.email.toLowerCase()) === -1
    ),
  ];

  // Gabungkan nama & foto profil terbaru (prioritas: foto custom -> foto bawaan email -> inisial)
  const combinedTeamList = rawCombinedTeamList.map((member) => {
    const emailLower = (member.email || "").toLowerCase();
    const prof = userProfilesMap[emailLower];
    const resolvedPhoto =
      (prof && prof.photoUrl) ||
      (prof && prof.authPhotoUrl) ||
      (currentUser &&
      (currentUser.email || "").toLowerCase() === emailLower &&
      currentUser.photoURL
        ? currentUser.photoURL
        : "");
    return {
      ...member,
      name: (prof && prof.displayName) || member.name,
      photoUrl: resolvedPhoto,
    };
  });

  const currentEmailLower = (currentUser?.email || "").toLowerCase();
  const currentUserProfile = userProfilesMap[currentEmailLower];
  const currentUserPhoto =
    (currentUserProfile && currentUserProfile.photoUrl) ||
    (currentUserProfile && currentUserProfile.authPhotoUrl) ||
    (currentUser && currentUser.photoURL ? currentUser.photoURL : "");

  // Perbarui nama aktif saat profil mandiri / data staff berubah
  useEffect(() => {
    if (!currentUser) return;
    const email = (currentUser.email || "").toLowerCase();
    const prof = userProfilesMap[email];
    if (prof && prof.displayName) {
      setReportName(prof.displayName);
      return;
    }
    if (isPrincipal) {
      setReportName("Ar. M. Iswandi, ST., IAI. (Principal)");
      return;
    }
    const matched = rawCombinedTeamList.find(
      (s) => s.email.toLowerCase() === email
    );
    setReportName(
      matched
        ? matched.name
        : currentUser.displayName || currentUser.email || ""
    );
  }, [currentUser, isPrincipal, firestoreStaff, userProfilesMap]);

  // ============================================================================
  // MONITOR REAL-TIME ABSENSI & IZIN SELURUH TIM HARI INI
  // ============================================================================
  useEffect(() => {
    if (!currentUser) return;
    const todayStr = getTodayDateStr();
    const q = query(
      collection(db, "attendance"),
      where("date", "==", todayStr)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const map: { [email: string]: any } = {};
        snapshot.forEach((dItem) => {
          const data = dItem.data() as any;
          const em = (data.email || "").toLowerCase();
          if (!em) return;
          const itemTime =
            data.updatedAtMs ||
            data.createdAtMs ||
            (data.createdAt && data.createdAt.seconds
              ? data.createdAt.seconds * 1000
              : 0);
          const existing = map[em];
          if (!existing || itemTime >= (existing._sortMs || 0)) {
            map[em] = { id: dItem.id, ...data, _sortMs: itemTime };
          }
        });

        setTodayAttendanceMap(map);

        const myRec = map[currentEmailLower];
        if (myRec) {
          setAttendanceStatus((myRec.status as any) || "Belum Absen");
          setAttendanceDocId(myRec.id);
          setAttendanceReason(myRec.reason || "");
        } else {
          setAttendanceStatus("Belum Absen");
          setAttendanceDocId(null);
          setAttendanceReason("");
        }
      },
      (error) => {
        console.error("Gagal memantau absensi harian:", error);
      }
    );
    return () => unsub();
  }, [currentUser, currentEmailLower]);

  // ============================================================================
  // HITUNG JUMLAH PESAN CHAT PER PROYEK (REAL-TIME)
  // ============================================================================
  useEffect(() => {
    if (!currentUser) return;
    const unsub = onSnapshot(
      collection(db, "project_assistance"),
      (snapshot) => {
        const counts: { [key: string]: number } = {};
        snapshot.forEach((d) => {
          const data = d.data();
          if (data.projectId) {
            counts[data.projectId] = (counts[data.projectId] || 0) + 1;
          }
        });
        setAssistanceCounts(counts);
      },
      (error) => {
        console.error("Gagal memuat ringkasan chat:", error);
      }
    );
    return () => unsub();
  }, [currentUser]);

  // ============================================================================
  // STATE & SINKRONISASI REAL-TIME FLOATING CHAT PRIBADI (ALA INSTAGRAM WEB)
  // ============================================================================
  const [chatDockOpen, setChatDockOpen] = useState(false);
  const [activeChatMember, setActiveChatMember] =
    useState<ChatMemberItem | null>(null);
  const [privateChatsMap, setPrivateChatsMap] = useState<{
    [email: string]: DirectChatMessage[];
  }>({});

  // Simpan timestamp terakhir chat dibuka per akun agar notif hilang setelah dibaca
  const readStorageKey = `atelier_chat_last_read_${currentEmailLower}`;
  const [lastReadChatMap, setLastReadChatMap] = useState<{
    [threadKey: string]: number;
  }>(() => {
    try {
      const saved = window.localStorage.getItem(
        `atelier_chat_last_read_${(currentUser?.email || "").toLowerCase()}`
      );
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (!currentEmailLower) return;
    try {
      const saved = window.localStorage.getItem(readStorageKey);
      setLastReadChatMap(saved ? JSON.parse(saved) : {});
    } catch {
      setLastReadChatMap({});
    }
  }, [currentEmailLower, readStorageKey]);

  const markChatThreadAsRead = (threadEmail: string) => {
    const key = (threadEmail || "").toLowerCase();
    if (!key) return;
    const nowMs = Date.now();
    setLastReadChatMap((prev) => {
      const updated = { ...prev, [key]: nowMs };
      try {
        window.localStorage.setItem(readStorageKey, JSON.stringify(updated));
      } catch {
        // Abaikan jika storage penuh
      }
      return updated;
    });
    setPrivateChatCounts((prev) => ({ ...prev, [key]: 0 }));
  };

  // Jika kotak chat sedang terbuka pada seseorang, otomatis tandai terbaca setiap ada pesan masuk
  useEffect(() => {
    if (!chatDockOpen || !activeChatMember) return;
    const threadKey = isPrincipal
      ? activeChatMember.id.toLowerCase()
      : currentEmailLower;
    if (threadKey) {
      markChatThreadAsRead(threadKey);
    }
  }, [chatDockOpen, activeChatMember, privateChatsMap]);

  useEffect(() => {
    if (!currentUser) return;
    const q = isPrincipal
      ? collection(db, "private_chats")
      : query(
          collection(db, "private_chats"),
          where("memberEmail", "==", currentEmailLower)
        );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const unreadCounts: { [key: string]: number } = {};
        const grouped: {
          [key: string]: (DirectChatMessage & { _sortMs: number })[];
        } = {};

        const activeThreadOpen =
          chatDockOpen && activeChatMember
            ? isPrincipal
              ? activeChatMember.id.toLowerCase()
              : currentEmailLower
            : "";

        snapshot.forEach((d) => {
          const data = d.data() as any;
          if (!data.memberEmail) return;
          const em = String(data.memberEmail).toLowerCase();

          const rawSender = String(
            data.senderEmail || data.senderId || ""
          ).toLowerCase();
          const senderIsPrincipal =
            rawSender === "askstudio2sisi@gmail.com" ||
            rawSender === "miswandi.lubis2@gmail.com" ||
            data.senderRole === "Principal";

          const normalizedSenderId =
            isPrincipal && senderIsPrincipal ? currentEmailLower : rawSender;

          const sortMs =
            data.createdAtMs ||
            (data.createdAt && data.createdAt.seconds
              ? data.createdAt.seconds * 1000
              : 0);

          // Hitung sebagai BELUM DIBACA hanya jika:
          // 1. Pesan bukan dikirim oleh diri sendiri
          // 2. Waktu pesan lebih baru dari terakhir kali thread dibuka
          // 3. Thread tersebut tidak sedang terbuka di layar sekarang
          const isFromOther = normalizedSenderId !== currentEmailLower;
          const lastReadMs = lastReadChatMap[em] || 0;
          if (isFromOther && sortMs > lastReadMs && activeThreadOpen !== em) {
            unreadCounts[em] = (unreadCounts[em] || 0) + 1;
          }

          if (!grouped[em]) grouped[em] = [];
          grouped[em].push({
            id: d.id,
            senderId: normalizedSenderId,
            text: data.text || data.message || "",
            timestampLabel:
              data.dateStr && data.timeStr
                ? `${data.dateStr} • ${data.timeStr}`
                : data.timeStr || data.timestamp || "",
            _sortMs: sortMs,
          });
        });

        const sortedMap: { [key: string]: DirectChatMessage[] } = {};
        Object.keys(grouped).forEach((em) => {
          grouped[em].sort((a, b) => a._sortMs - b._sortMs);
          sortedMap[em] = grouped[em].map(({ _sortMs, ...rest }) => rest);
        });

        setPrivateChatCounts(unreadCounts);
        setPrivateChatsMap(sortedMap);
      },
      (error) => {
        console.error("Gagal memuat ringkasan chat pribadi:", error);
      }
    );
    return () => unsub();
  }, [
    currentUser,
    isPrincipal,
    currentEmailLower,
    lastReadChatMap,
    chatDockOpen,
    activeChatMember,
  ]);

  const openFloatingChatWithMember = (member: any) => {
    const emailLower = (member.email || "").toLowerCase();
    if (isPrincipal) {
      markChatThreadAsRead(emailLower);
      setActiveChatMember({
        id: emailLower,
        name: member.name || emailLower,
        role: member.role || "Tim Studio",
        avatar: member.photoUrl || "",
        unreadCount: 0,
      });
    } else {
      markChatThreadAsRead(currentEmailLower);
      const principalAvatar =
        (userProfilesMap["miswandi.lubis2@gmail.com"] &&
          userProfilesMap["miswandi.lubis2@gmail.com"].photoUrl) ||
        (userProfilesMap["askstudio2sisi@gmail.com"] &&
          userProfilesMap["askstudio2sisi@gmail.com"].photoUrl) ||
        studioLogoUrl;
      setActiveChatMember({
        id: "principal",
        name: "Ar. M. Iswandi, ST., IAI.",
        role: "Principal Architect",
        avatar: principalAvatar,
        unreadCount: 0,
      });
    }
    setChatDockOpen(true);
  };

  const handleSendFloatingChat = async (receiverId: string, text: string) => {
    if (!currentUser || !currentEmailLower) return;
    const targetMemberEmail = isPrincipal
      ? receiverId.toLowerCase()
      : currentEmailLower;
    if (!targetMemberEmail) return;

    const matchedMember = combinedTeamList.find(
      (m) => (m.email || "").toLowerCase() === targetMemberEmail
    );
    const now = new Date();

    await addDoc(collection(db, "private_chats"), {
      memberEmail: targetMemberEmail,
      memberName: matchedMember ? matchedMember.name : targetMemberEmail,
      senderEmail: currentEmailLower,
      senderName: reportName || currentUser.email || "Tim Studio",
      senderRole: isPrincipal ? "Principal" : "Anggota Studio",
      text: text,
      message: text,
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
  };

  useEffect(() => {
    if (selectedMemberDetail && selectedMemberDetail.initialTab === "chat") {
      openFloatingChatWithMember(selectedMemberDetail.member);
      setSelectedMemberDetail(null);
    }
  }, [selectedMemberDetail]);
  useEffect(() => {
    fetchPublicPortfolio();
  }, []);

  const fetchPublicPortfolio = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "public_portfolio"));
      const list: any[] = [];
      querySnapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() });
      });
      list.sort((a, b) => {
        const orderA = typeof a.order === "number" ? a.order : 9999;
        const orderB = typeof b.order === "number" ? b.order : 9999;
        return orderA - orderB;
      });
      setPublicPortfolio(list);
    } catch (error) {
      console.error("Gagal memuat public portfolio:", error);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        const email = user.email ? user.email.toLowerCase() : "";
        if (
          email === "askstudio2sisi@gmail.com" ||
          email === "miswandi.lubis2@gmail.com"
        ) {
          setIsPrincipal(true);
        } else {
          setIsPrincipal(false);
        }
      } else {
        setCurrentUser(null);
        setIsPrincipal(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = userEmailInput.trim().toLowerCase();
    const cleanPass = userPasswordInput.trim();

    if (!cleanEmail || !cleanPass) {
      alert("Email dan Password wajib diisi!");
      return;
    }

    try {
      setAuthLoading(true);
      await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
      setCurrentView("portal");
    } catch (error: any) {
      console.error("Gagal login:", error);
      alert("Gagal masuk: Periksa kembali email dan password Anda.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setUserEmailInput("");
      setUserPasswordInput("");
      setCurrentView("landing");
    } catch (error) {
      console.error("Gagal keluar:", error);
    }
  };

  // ============================================================================
  // FUNGSI EDIT PROFIL MANDIRI (GANTI NAMA & FOTO PROFIL)
  // ============================================================================
  const openEditProfileModal = () => {
    setEditProfileName(reportName || currentUser?.email || "");
    setEditProfilePhoto(
      (currentUserProfile && currentUserProfile.photoUrl) || ""
    );
    setShowProfileModal(true);
  };

  const handleUploadAvatarFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const compressed = await compressAvatarImage(file);
      setEditProfilePhoto(compressed);
    } catch (err) {
      console.error(err);
      alert("Gagal memproses foto profil. Gunakan format JPG, PNG, atau WEBP.");
    }
    e.target.value = "";
  };

  const handleSaveOwnProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentEmailLower) return;
    const trimmedName = editProfileName.trim();
    if (!trimmedName) {
      alert("Nama tampilan tidak boleh kosong.");
      return;
    }
    try {
      setSavingProfile(true);
      await setDoc(
        doc(db, "user_profiles", currentEmailLower),
        {
          email: currentEmailLower,
          displayName: trimmedName,
          photoUrl: editProfilePhoto.trim(),
          authPhotoUrl:
            currentUser.photoURL ||
            (currentUserProfile && currentUserProfile.authPhotoUrl) ||
            "",
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Sinkronkan displayName ke Firebase Auth
      try {
        await updateProfile(currentUser, { displayName: trimmedName });
      } catch (authErr) {
        console.error("Info sinkron displayName Auth:", authErr);
      }

      // Jika anggota sudah ada di koleksi studio_staff, ikut perbarui namanya
      const staffDoc = firestoreStaff.find(
        (s) => (s.email || "").toLowerCase() === currentEmailLower
      );
      if (staffDoc && staffDoc.id) {
        try {
          await updateDoc(doc(db, "studio_staff", staffDoc.id), {
            name: trimmedName,
          });
        } catch (staffErr) {
          console.error("Info sinkron nama studio_staff:", staffErr);
        }
      }

      setReportName(trimmedName);
      setShowProfileModal(false);
      alert("Profil & foto berhasil diperbarui!");
    } catch (err) {
      console.error("Gagal menyimpan profil:", err);
      alert("Gagal menyimpan perubahan profil. Coba lagi.");
    } finally {
      setSavingProfile(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchProjects();
    }
  }, [currentUser]);

  useEffect(() => {
    if (activeTab === "reports" && currentUser) {
      fetchReports();
    }
  }, [activeTab, currentUser]);

  const fetchProjects = async () => {
    try {
      setProjectsLoading(true);
      const querySnapshot = await getDocs(collection(db, "projects"));
      const list: any[] = [];
      querySnapshot.forEach((document) => {
        list.push({ id: document.id, ...document.data() });
      });

      if (list.length === 0) {
        const initialProjects = [
          {
            name: "Aksén Coffee Backyard",
            titleColor: "#171717",
            category: "Interior Design",
            ...buildPackagePayload("int_pro", "done"),
            status: "Finish Project / Done",
            progress: 100,
            team: "Tim Studio Utama",
            driveLink: "https://drive.google.com/",
            desc: "Perancangan dan tata letak area komersial luar ruang (outdoor).",
          },
          {
            name: "KH House",
            titleColor: "#171717",
            category: "Architecture & Interior",
            ...buildPackagePayload("combo_pro", "ded"),
            status: "Gambar Kerja (DED)",
            progress: 65,
            team: "Saifani & Aurelia",
            driveLink:
              "https://drive.google.com/drive/folders/1-mLyd1htQaXqhjBl2-Imkyor_DtCxsd5",
            desc: "Penyusunan gambar kerja detail (DED) arsitektur dan tata ruang interior.",
          },
        ];
        for (const p of initialProjects) {
          await addDoc(collection(db, "projects"), p);
        }
        fetchProjects();
      } else {
        setProjectsList(list);
      }
    } catch (error) {
      console.error("Gagal memuat proyek:", error);
    } finally {
      setProjectsLoading(false);
    }
  };

  const handleUpdateProject = async (
    id: string,
    newProgress: number,
    newStatus: string,
    newPhase?: WorkflowPhaseId,
    newTitleColor?: string
  ) => {
    try {
      const projectRef = doc(db, "projects", id);
      const payload: any = {
        progress: Number(newProgress),
        status: newStatus,
      };
      if (newPhase) {
        payload.workflowPhase = newPhase;
      }
      if (newTitleColor) {
        payload.titleColor = newTitleColor;
      }
      await updateDoc(projectRef, payload);
      alert("Progres proyek berhasil di-update secara real-time!");
      fetchProjects();
    } catch (error) {
      console.error("Gagal update proyek:", error);
    }
  };

  const handleUpdateProjectColor = async (
    projectId: string,
    colorHex: string
  ) => {
    setProjectsList((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, titleColor: colorHex } : p))
    );
    try {
      await updateDoc(doc(db, "projects", projectId), {
        titleColor: colorHex,
      });
    } catch (error) {
      console.error("Gagal menyimpan warna nama proyek:", error);
      fetchProjects();
    }
  };

  const handleMoveProjectPhase = async (
    projectId: string,
    targetPhaseId: WorkflowPhaseId
  ) => {
    const targetProj = projectsList.find((p) => p.id === projectId);
    if (!targetProj) return;
    const currentPhase = inferWorkflowPhase(targetProj);
    if (currentPhase === targetPhaseId) return;

    const assignedList: string[] = Array.isArray(targetProj.assignedEmails)
      ? targetProj.assignedEmails.map((em: string) => (em || "").toLowerCase())
      : [];
    const allowed =
      isPrincipal ||
      assignedList.length === 0 ||
      assignedList.indexOf(currentEmailLower) !== -1;

    if (!allowed) {
      alert(
        "Hanya Principal atau tim pemegang proyek yang dapat memindahkan tahap proyek ini."
      );
      return;
    }

    const phaseDef = getWorkflowPhaseDef(targetPhaseId);
    const nextProgress =
      targetPhaseId === "done" ? 100 : Number(targetProj.progress || 0);
    const nextStatus =
      targetPhaseId === "done"
        ? "Finish Project / Done"
        : `Fase ${phaseDef.step}: ${phaseDef.shortTitle}`;

    setProjectsList((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              workflowPhase: targetPhaseId,
              progress: nextProgress,
              status: nextStatus,
            }
          : p
      )
    );

    try {
      await updateDoc(doc(db, "projects", projectId), {
        workflowPhase: targetPhaseId,
        progress: nextProgress,
        status: nextStatus,
      });

      const now = new Date();
      await addDoc(collection(db, "project_assistance"), {
        projectId: targetProj.id,
        projectName: targetProj.name,
        senderEmail: currentEmailLower,
        senderName: reportName || currentUser?.email || "Tim Studio",
        senderRole: isPrincipal ? "Principal" : "Pemegang Proyek",
        stageTag: "Auto Progress",
        isProgressUpdate: true,
        prevProgress: Number(targetProj.progress || 0),
        newProgress: nextProgress,
        newStatusLabel: `Pindah Fase → ${phaseDef.step}: ${phaseDef.title}`,
        text: `Proyek dipindahkan ke tahap "${phaseDef.title}" (${phaseDef.duration}).`,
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
    } catch (error) {
      console.error("Gagal memindahkan fase proyek:", error);
      fetchProjects();
    }
  };

  const toggleNewProjEmail = (email: string) => {
    const lower = email.toLowerCase();
    setNewProjAssignedEmails((prev) =>
      prev.indexOf(lower) !== -1
        ? prev.filter((em) => em !== lower)
        : [...prev, lower]
    );
  };

  const handleAddProject = async (
    e: React.FormEvent,
    overridePhase?: WorkflowPhaseId
  ) => {
    e.preventDefault();
    if (!newProjName.trim()) {
      alert("Nama proyek wajib diisi!");
      return;
    }
    try {
      const targetPhase = overridePhase || newProjPhase;
      const phaseDef = getWorkflowPhaseDef(targetPhase);
      const pkgPayload = buildPackagePayload(newProjPackage, targetPhase);
      const pkgMeta = PACKAGE_OPTIONS.find((p) => p.id === newProjPackage);
      const selectedMembers = combinedTeamList.filter(
        (m) => newProjAssignedEmails.indexOf(m.email.toLowerCase()) !== -1
      );
      const teamLabel =
        selectedMembers.length > 0
          ? selectedMembers.map((m) => m.name).join(", ")
          : "Tim Studio Utama";

      await addDoc(collection(db, "projects"), {
        name: newProjName,
        titleColor: newProjTitleColor || "#171717",
        category: pkgMeta ? pkgMeta.shortGroup : "Architecture & Interior",
        ...pkgPayload,
        status:
          targetPhase === "done"
            ? "Finish Project / Done"
            : `Fase ${phaseDef.step}: ${phaseDef.shortTitle}`,
        progress: targetPhase === "done" ? 100 : 0,
        team: teamLabel,
        assignedEmails: newProjAssignedEmails,
        driveLink: newProjDrive || "https://drive.google.com",
        desc: newProjDesc || "Proyek baru studio Atelier Duasisi.",
      });
      alert(
        `Proyek "${newProjName}" berhasil ditambahkan ke tahap ${phaseDef.title}!`
      );
      setNewProjName("");
      setNewProjTitleColor("#171717");
      setNewProjDesc("");
      setNewProjDrive("");
      setNewProjAssignedEmails([]);
      setQuickAddPhaseModal(null);
      fetchProjects();
    } catch (error) {
      console.error("Gagal menambah proyek:", error);
    }
  };

  const fetchReports = async () => {
    try {
      const q = query(collection(db, "daily_reports"));
      const querySnapshot = await getDocs(q);
      const list: any[] = [];
      querySnapshot.forEach((dItem) => {
        list.push({ id: dItem.id, ...dItem.data() });
      });
      setReportsList(list);
    } catch (error) {
      console.error("Gagal mengambil laporan:", error);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportName.trim() || !reportDesc.trim()) {
      alert("Nama dan deskripsi progres wajib diisi!");
      return;
    }
    try {
      setReportSubmitting(true);
      await addDoc(collection(db, "daily_reports"), {
        name: reportName,
        email: currentEmailLower,
        project: reportProject,
        description: reportDesc,
        date: new Date().toLocaleDateString(),
        timestamp: new Date().toLocaleTimeString(),
        createdAt: serverTimestamp(),
      });
      alert("Laporan desain harian berhasil dikirim ke database!");
      setReportDesc("");
      fetchReports();
    } catch (error) {
      console.error("Gagal mengirim laporan:", error);
    } finally {
      setReportSubmitting(false);
    }
  };

  // ============================================================================
  // FUNGSI CMS WEB PUBLIK
  // ============================================================================
  const handleAddPublicProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmsTitle.trim() || !cmsCover.trim()) {
      alert("Judul dan Foto Sampul wajib diisi!");
      return;
    }
    try {
      setCmsSubmitting(true);
      const galleryArray = cmsGallery
        .split(/[\n,]+/)
        .map((url) => url.trim())
        .filter((url) => url !== "");

      const payload = {
        name: cmsTitle,
        category: cmsCategory,
        categoryLabel:
          cmsCategory === "commercial"
            ? "Commercial"
            : cmsCategory === "residential"
            ? "Private Residence"
            : cmsCategory === "social"
            ? "Pengabdian"
            : "Sayembara",
        location: cmsLocation,
        year: cmsYear,
        desc: cmsDesc,
        cover: cmsCover,
        gallery: galleryArray.length > 0 ? galleryArray : [cmsCover],
      };

      if (editingCmsId) {
        await updateDoc(doc(db, "public_portfolio", editingCmsId), payload);
        alert("Perubahan karya berhasil disimpan!");
      } else {
        await addDoc(collection(db, "public_portfolio"), {
          ...payload,
          order: publicPortfolio.length,
          createdAt: serverTimestamp(),
        });
        alert("Karya baru berhasil dipublikasikan ke Web Publik!");
      }

      handleCancelEditCms();
      fetchPublicPortfolio();
    } catch (error) {
      console.error("Gagal menyimpan karya publik:", error);
    } finally {
      setCmsSubmitting(false);
    }
  };

  const handleEditPublicProject = (proj: any) => {
    setEditingCmsId(proj.id);
    setCmsTitle(proj.name || "");
    setCmsCategory(proj.category || "commercial");
    setCmsLocation(proj.location || "");
    setCmsYear(proj.year || new Date().getFullYear().toString());
    setCmsDesc(proj.desc || "");
    setCmsCover(proj.cover || "");
    setCmsGallery(Array.isArray(proj.gallery) ? proj.gallery.join(", ") : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancelEditCms = () => {
    setEditingCmsId(null);
    setCmsTitle("");
    setCmsCategory("commercial");
    setCmsLocation("");
    setCmsYear(new Date().getFullYear().toString());
    setCmsDesc("");
    setCmsCover("");
    setCmsGallery("");
  };

  const handleReorderPublicPortfolio = async (
    fromIndex: number,
    toIndex: number
  ) => {
    if (
      toIndex < 0 ||
      toIndex >= publicPortfolio.length ||
      fromIndex === toIndex
    ) {
      return;
    }

    const updatedList = [...publicPortfolio];
    const [movedItem] = updatedList.splice(fromIndex, 1);
    updatedList.splice(toIndex, 0, movedItem);

    setPublicPortfolio(updatedList);

    try {
      setCmsReordering(true);
      await Promise.all(
        updatedList.map((item, idx) =>
          updateDoc(doc(db, "public_portfolio", item.id), { order: idx })
        )
      );
    } catch (error) {
      console.error("Gagal menyimpan susunan portofolio:", error);
      fetchPublicPortfolio();
    } finally {
      setCmsReordering(false);
    }
  };

  const handleImportDefaultPortfolio = async () => {
    if (
      !window.confirm(
        "Impor semua karya default ke database agar bisa diedit/dihapus?"
      )
    )
      return;
    try {
      setCmsSubmitting(true);
      for (let i = 0; i < allPortfolioProjects.length; i++) {
        const proj = allPortfolioProjects[i];
        await addDoc(collection(db, "public_portfolio"), {
          name: proj.name,
          category: proj.category,
          categoryLabel: proj.categoryLabel,
          location: proj.location,
          year: proj.year,
          desc: proj.desc,
          cover: proj.cover,
          gallery: proj.gallery,
          order: i,
          createdAt: serverTimestamp(),
        });
      }
      alert("Karya default berhasil diimpor! Sekarang semuanya bisa diedit.");
      fetchPublicPortfolio();
    } catch (error) {
      console.error("Gagal impor karya default:", error);
    } finally {
      setCmsSubmitting(false);
    }
  };

  const handleDeletePublicProject = async (id: string) => {
    if (!window.confirm("Yakin ingin menghapus karya ini dari Web Publik?"))
      return;
    try {
      await deleteDoc(doc(db, "public_portfolio", id));
      if (editingCmsId === id) {
        handleCancelEditCms();
      }
      alert("Karya berhasil dihapus dari Web Publik!");
      fetchPublicPortfolio();
    } catch (error) {
      console.error("Gagal menghapus karya:", error);
    }
  };

  // ============================================================================
  // FUNGSI ABSEN CHECK-IN, CHECK-OUT & IZIN TIDAK HADIR HARI INI
  // ============================================================================
  const handleClockIn = async () => {
    try {
      setLoading(true);
      const d = new Date();
      const todayStr = getTodayDateStr();
      const nowMs = d.getTime();
      const payload = {
        name: reportName || currentUser?.email,
        email: currentEmailLower,
        status: "Hadir",
        reason: "",
        date: todayStr,
        timestamp: d.toLocaleString("id-ID"),
        checkInTime: d.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        updatedAtMs: nowMs,
      };

      if (attendanceDocId) {
        await updateDoc(doc(db, "attendance", attendanceDocId), payload);
      } else {
        const docRef = await addDoc(collection(db, "attendance"), {
          ...payload,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
        setAttendanceDocId(docRef.id);
      }

      setAttendanceStatus("Hadir");
      setAttendanceReason("");
      setShowLeaveTab(false);
      alert("Absen Masuk berhasil dicatat!");
    } catch (error) {
      console.error("Gagal absen:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleClockOut = async () => {
    if (!attendanceDocId) return;
    try {
      setLoading(true);
      const d = new Date();
      const absensiRef = doc(db, "attendance", attendanceDocId);
      await updateDoc(absensiRef, {
        status: "Selesai",
        checkOutTime: d.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        checkOutFull: d.toLocaleString("id-ID"),
        updatedAtMs: d.getTime(),
      });
      setAttendanceStatus("Selesai");
      alert("Absen Pulang berhasil dicatat! Selamat beristirahat.");
    } catch (error) {
      console.error("Gagal check-out:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReason = leaveReasonInput.trim();
    if (!cleanReason) {
      alert("Mohon tuliskan alasan tidak dapat hadir / bekerja hari ini.");
      return;
    }
    try {
      setLoading(true);
      const d = new Date();
      const todayStr = getTodayDateStr();
      const nowMs = d.getTime();
      const payload = {
        name: reportName || currentUser?.email,
        email: currentEmailLower,
        status: "Izin",
        reason: cleanReason,
        date: todayStr,
        timestamp: d.toLocaleString("id-ID"),
        leaveTime: d.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        updatedAtMs: nowMs,
      };

      if (attendanceDocId) {
        await updateDoc(doc(db, "attendance", attendanceDocId), payload);
      } else {
        const docRef = await addDoc(collection(db, "attendance"), {
          ...payload,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
        });
        setAttendanceDocId(docRef.id);
      }

      setAttendanceStatus("Izin");
      setAttendanceReason(cleanReason);
      setLeaveReasonInput("");
      setShowLeaveTab(false);
      alert("Keterangan izin tidak hadir hari ini berhasil dicatat.");
    } catch (error) {
      console.error("Gagal mencatat izin:", error);
      alert("Gagal menyimpan izin. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  // Daftar lengkap tim beserta status kehadiran hari ini (untuk Dashboard & Tab Tim Studio)
  const teamWithTodayStatus = combinedTeamList.map((member) => {
    const emailLower = (member.email || "").toLowerCase();
    const rec = todayAttendanceMap[emailLower];
    const status: "Hadir" | "Izin" | "Selesai" | "Belum Absen" =
      rec &&
      (rec.status === "Hadir" ||
        rec.status === "Izin" ||
        rec.status === "Selesai")
        ? rec.status
        : "Belum Absen";
    return {
      ...member,
      todayStatus: status,
      todayReason: rec ? rec.reason || "" : "",
      todayCheckIn: rec ? rec.checkInTime || rec.timestamp || "" : "",
      todayCheckOut: rec ? rec.checkOutTime || "" : "",
      todayLeaveTime: rec ? rec.leaveTime || rec.timestamp || "" : "",
    };
  });

  const workingCount = teamWithTodayStatus.filter(
    (m) => m.todayStatus === "Hadir"
  ).length;
  const leaveCount = teamWithTodayStatus.filter(
    (m) => m.todayStatus === "Izin"
  ).length;
  const finishedCount = teamWithTodayStatus.filter(
    (m) => m.todayStatus === "Selesai"
  ).length;
  const notCheckedInCount = teamWithTodayStatus.filter(
    (m) => m.todayStatus === "Belum Absen"
  ).length;

  const filteredTeamStatusList =
    teamStatusFilter === "all"
      ? teamWithTodayStatus
      : teamWithTodayStatus.filter((m) => m.todayStatus === teamStatusFilter);

  const todayFormattedIndo = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const renderStatusBadge = (
    status: "Hadir" | "Izin" | "Selesai" | "Belum Absen"
  ) => {
    if (status === "Hadir") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
          Sedang Bekerja
        </span>
      );
    }
    if (status === "Izin") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold px-2.5 py-1 bg-rose-50 text-rose-800 border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
          Izin Tidak Bekerja
        </span>
      );
    }
    if (status === "Selesai") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold px-2.5 py-1 bg-neutral-100 text-neutral-700 border border-neutral-300">
          <span className="w-1.5 h-1.5 rounded-full bg-neutral-500" />
          Shift Selesai
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-medium px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Belum Absen
      </span>
    );
  };

  const activeAssistanceProject = assistanceProjectId
    ? projectsList.find((p) => p.id === assistanceProjectId) || null
    : null;

  const activeWhiteboardProject = whiteboardProjectId
    ? projectsList.find((p) => p.id === whiteboardProjectId) || null
    : null;

  const filteredProjectsList = projectsList.filter((project) => {
    const phaseId = inferWorkflowPhase(project);
    const assignedList: string[] = Array.isArray(project.assignedEmails)
      ? project.assignedEmails.map((em: string) => (em || "").toLowerCase())
      : [];
    const isMine =
      isPrincipal ||
      assignedList.length === 0 ||
      assignedList.indexOf(currentEmailLower) !== -1;

    if (projectFilter === "mine" && !isMine) return false;
    if (projectFilter === "active" && phaseId === "done") return false;
    if (projectFilter === "done" && phaseId !== "done") return false;

    if (projectSearch.trim()) {
      const q = projectSearch.trim().toLowerCase();
      const hay = `${project.name || ""} ${project.team || ""} ${
        project.packageLabel || ""
      }`.toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  // ============================================================================
  // 1. TAMPILAN LANDING PAGE PUBLIK
  // ============================================================================
  if (currentView === "landing") {
    return (
      <div
        className="min-h-screen bg-white font-sans text-neutral-900 flex flex-col justify-between select-none"
        onContextMenu={(e) => e.preventDefault()}
      >
        {showIntro && (
          <IntroLoader
            maxSlides={15}
            firstImage={
              (
                filteredPortfolio.find(
                  (p: any) =>
                    (p.name || "").toLowerCase().indexOf("slow bar") !== -1 ||
                    (p.name || "").toLowerCase().indexOf("aksen") !== -1
                ) || {}
              ).cover
            }
            images={filteredPortfolio.reduce((acc: string[], p: any) => {
              if (p.cover) acc.push(p.cover);
              if (Array.isArray(p.gallery)) {
                p.gallery.forEach((g: any) => {
                  const url = typeof g === "string" ? g : g?.url || g?.src;
                  if (url) acc.push(url);
                });
              }
              return acc;
            }, [])}
            onComplete={() => setShowIntro(false)}
          />
        )}
        <header className="bg-white/95 backdrop-blur-md border-b border-neutral-200 px-6 md:px-14 py-5 flex justify-between items-center sticky top-0 z-40">
          <div
            className="flex items-center gap-3.5 cursor-pointer group"
            onClick={() => setLandingTab("home")}
          >
            <img
              src={studioLogoUrl}
              alt="Atelier Duasisi"
              className="w-9 h-9 rounded-full object-cover border border-neutral-300 pointer-events-none grayscale group-hover:grayscale-0 transition-all duration-500"
            />
            <div>
              <h1 className="text-xs font-semibold text-neutral-900 tracking-[0.28em] uppercase">
                Atelier Duasisi
              </h1>
              <p className="text-[9px] text-neutral-400 tracking-[0.2em] uppercase mt-0.5">
                Architecture & Interior
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 lg:gap-10">
            {[
              { id: "home", label: "Index" },
              { id: "about", label: "Studio" },
              { id: "portfolio", label: "Works" },
              { id: "competition", label: "Competitions" },
              { id: "contact", label: "Contact" },
              { id: "brief", label: "Start Project" },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setLandingTab(item.id as any)}
                className={`text-[11px] uppercase tracking-[0.22em] transition-all cursor-pointer pb-1 ${
                  landingTab === item.id
                    ? "text-neutral-900 font-semibold border-b border-neutral-900"
                    : item.id === "brief"
                    ? "text-neutral-900 font-medium hover:opacity-70"
                    : "text-neutral-400 hover:text-neutral-800"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-4">
            <button
              onClick={() => setCurrentView("login")}
              className="border border-neutral-900 text-neutral-900 hover:bg-neutral-900 hover:text-white px-4 py-2 text-[10px] uppercase tracking-[0.2em] font-medium transition-all duration-300 cursor-pointer"
            >
              Staff Portal
            </button>
          </div>
        </header>

        <div className="flex md:hidden justify-around border-b border-neutral-200 py-3 bg-neutral-50 px-2 overflow-x-auto gap-1">
          {[
            { id: "home", label: "Index" },
            { id: "about", label: "Studio" },
            { id: "portfolio", label: "Works" },
            { id: "competition", label: "Competitions" },
            { id: "contact", label: "Contact" },
            { id: "brief", label: "Start Project" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setLandingTab(item.id as any)}
              className={`text-[10px] uppercase tracking-[0.18em] px-2 py-1 whitespace-nowrap ${
                landingTab === item.id
                  ? "text-neutral-900 font-bold underline"
                  : "text-neutral-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1">
          {landingTab === "home" && (
            <div>
              <div className="relative h-[82vh] w-full bg-neutral-900 overflow-hidden">
                {heroSlides.map((slide, idx) => (
                  <div
                    key={idx}
                    className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                      idx === currentSlide
                        ? "opacity-100 z-10"
                        : "opacity-0 z-0 pointer-events-none"
                    }`}
                  >
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent z-10" />
                    <img
                      src={slide.image}
                      alt={slide.title}
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none transform scale-100 transition-transform duration-1000"
                    />
                    <div className="absolute bottom-12 left-6 md:left-14 right-6 md:right-14 z-20 flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-t border-white/20 pt-6">
                      <div className="space-y-2">
                        <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.25em] text-neutral-300">
                          <span>{slide.category}</span>
                          <span>—</span>
                          <span>{slide.location}</span>
                        </div>
                        <h2 className="text-2xl md:text-4xl font-light text-white tracking-wide">
                          {slide.title}
                        </h2>
                      </div>
                      <div className="flex items-center gap-6 self-end">
                        <span className="text-xs font-mono text-white/80 tracking-widest">
                          {idx + 1 < 10 ? `0${idx + 1}` : idx + 1} /{" "}
                          {heroSlides.length}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={prevSlide}
                            className="w-10 h-10 border border-white/30 hover:border-white text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <button
                            onClick={nextSlide}
                            className="w-10 h-10 border border-white/30 hover:border-white text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <section className="max-w-6xl mx-auto px-6 md:px-14 py-24 border-b border-neutral-200">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-12 items-start">
                  <div className="md:col-span-4">
                    <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400 block mb-2">
                      01 / Philosophy
                    </span>
                    <h3 className="text-xl font-normal text-neutral-900 tracking-wide">
                      Contextual Form & Timeless Spatial Experience
                    </h3>
                  </div>
                  <div className="md:col-span-8 space-y-6 text-neutral-600 font-light leading-relaxed text-base md:text-lg">
                    <p>
                      Didirikan pada tahun 2020 di Kota Pekanbaru, Provinsi
                      Riau,{" "}
                      <strong className="font-medium text-neutral-900">
                        Atelier Duasisi
                      </strong>{" "}
                      bergerak di bidang perencanaan, perancangan, serta
                      pengembangan desain arsitektur dan interior.
                    </p>
                    <p>
                      Kami mengusung pendekatan desain yang mengedepankan
                      keseimbangan antara fungsi, estetika, dan keberlanjutan.
                    </p>
                    <div className="pt-4 flex flex-wrap items-center gap-6">
                      <button
                        onClick={() => setLandingTab("about")}
                        className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-neutral-900 font-medium border-b border-neutral-900 pb-1 hover:opacity-60 transition-opacity cursor-pointer"
                      >
                        Read Studio Profile <ArrowUpRight size={14} />
                      </button>
                      <button
                        onClick={() => setLandingTab("brief")}
                        className="inline-flex items-center gap-2 bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-[11px] uppercase tracking-[0.2em] font-medium transition-all cursor-pointer"
                      >
                        Start a Project <ArrowUpRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <section className="max-w-6xl mx-auto px-6 md:px-14 py-24">
                <div className="flex justify-between items-end mb-14">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400 block mb-2">
                      02 / Selected Works
                    </span>
                    <h3 className="text-2xl font-light text-neutral-900 tracking-wide">
                      Featured Projects
                    </h3>
                  </div>
                  <button
                    onClick={() => setLandingTab("portfolio")}
                    className="text-[11px] uppercase tracking-[0.2em] text-neutral-500 hover:text-neutral-900 flex items-center gap-1.5 cursor-pointer"
                  >
                    View All Works <ArrowUpRight size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                  {displayPortfolio.slice(0, 2).map((proj) => (
                    <div
                      key={proj.id}
                      onClick={() => {
                        setSelectedProjectModal(proj);
                        setModalImageIndex(0);
                      }}
                      className="group cursor-pointer space-y-4"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-neutral-100 relative">
                        <img
                          src={proj.cover}
                          alt={proj.name}
                          draggable={false}
                          className="w-full h-full object-cover pointer-events-none group-hover:scale-105 transition-transform duration-700 ease-out"
                        />
                        <div className="absolute bottom-4 right-4 bg-white/90 backdrop-blur-sm px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-neutral-900">
                          {proj.gallery.length} Photos
                        </div>
                      </div>
                      <div className="flex justify-between items-start pt-2 border-t border-neutral-200">
                        <div>
                          <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                            {proj.categoryLabel} — {proj.location}
                          </span>
                          <h4 className="text-lg font-normal text-neutral-900 mt-1 group-hover:underline">
                            {proj.name}
                          </h4>
                        </div>
                        <span className="text-xs text-neutral-400 font-mono">
                          {proj.year}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {landingTab === "about" && (
            <div className="max-w-5xl mx-auto px-6 md:px-14 py-20 space-y-20">
              <div className="border-b border-neutral-200 pb-12">
                <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400 block mb-3">
                  Studio Profile
                </span>
                <h2 className="text-3xl md:text-5xl font-light text-neutral-900 tracking-tight leading-tight">
                  Atelier Duasisi
                </h2>
                <p className="text-xs uppercase tracking-[0.2em] text-neutral-400 mt-4">
                  Pekanbaru, Riau — Established 2020
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-12 items-start">
                <div className="md:col-span-4 space-y-6">
                  <div className="aspect-square w-36 overflow-hidden border border-neutral-200 p-4 flex items-center justify-center bg-neutral-50">
                    <img
                      src={studioLogoUrl}
                      alt="Logo"
                      className="w-full h-full object-contain pointer-events-none"
                    />
                  </div>
                  <div className="space-y-1 border-t border-neutral-200 pt-4">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                      Principal Architect
                    </p>
                    <p className="text-sm font-medium text-neutral-900">
                      Ar. M. Iswandi, ST., IAI.
                    </p>
                  </div>
                </div>
                <div className="md:col-span-8 space-y-6 text-neutral-600 font-light leading-relaxed text-base">
                  <p>
                    <strong className="font-medium text-neutral-900">
                      Atelier Duasisi
                    </strong>{" "}
                    merupakan studio konsultan arsitektur dan desain interior
                    yang berlokasi di Kota Pekanbaru, Provinsi Riau. Studio ini
                    didirikan pada tahun 2020 dan bergerak di bidang
                    perencanaan, perancangan, serta pengembangan desain
                    arsitektur dan interior.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-neutral-200">
                    <div>
                      <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 block">
                        Discipline 01
                      </span>
                      <p className="text-sm font-medium text-neutral-900 mt-1">
                        Architectural Design
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 block">
                        Discipline 02
                      </span>
                      <p className="text-sm font-medium text-neutral-900 mt-1">
                        Interior & Millwork
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 block">
                        Discipline 03
                      </span>
                      <p className="text-sm font-medium text-neutral-900 mt-1">
                        Spatial Planning
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {landingTab === "portfolio" && (
            <div className="max-w-6xl mx-auto px-6 md:px-14 py-20 space-y-14">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-neutral-200 pb-8">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400 block mb-2">
                    Selected Archive
                  </span>
                  <h2 className="text-3xl md:text-4xl font-light text-neutral-900 tracking-wide">
                    Works & Projects
                  </h2>
                </div>
                <div className="flex flex-wrap gap-6">
                  {[
                    { id: "all", label: "All" },
                    { id: "commercial", label: "Commercial" },
                    { id: "residential", label: "Private Residence" },
                    { id: "social", label: "Pengabdian" },
                    { id: "competition", label: "Sayembara" },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setPortfolioSubCategory(cat.id as any)}
                      className={`text-[11px] uppercase tracking-[0.2em] pb-1 cursor-pointer transition-all ${
                        portfolioSubCategory === cat.id
                          ? "text-neutral-900 font-semibold border-b border-neutral-900"
                          : "text-neutral-400 hover:text-neutral-800"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-16">
                {filteredPortfolio.map((proj, index) => (
                  <div
                    key={proj.id}
                    onClick={() => {
                      setSelectedProjectModal(proj);
                      setModalImageIndex(0);
                    }}
                    className="group cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-[16/10] w-full bg-neutral-100 overflow-hidden relative">
                        <img
                          src={proj.cover}
                          alt={proj.name}
                          draggable={false}
                          className="w-full h-full object-cover pointer-events-none group-hover:scale-105 transition-transform duration-700 ease-out"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors duration-300 flex items-center justify-center">
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-white text-neutral-900 text-[10px] uppercase tracking-[0.2em] px-4 py-2 font-medium">
                            View Gallery ({proj.gallery.length})
                          </span>
                        </div>
                      </div>
                      <div className="pt-5 space-y-2">
                        <div className="flex justify-between items-center text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                          <span>
                            {index + 1 < 10 ? `0${index + 1}` : index + 1} /{" "}
                            {proj.categoryLabel}
                          </span>
                          <span>
                            {proj.location} — {proj.year}
                          </span>
                        </div>
                        <h3 className="text-xl font-normal text-neutral-900 group-hover:underline">
                          {proj.name}
                        </h3>
                        <p className="text-xs text-neutral-500 font-light leading-relaxed pt-1">
                          {proj.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {landingTab === "contact" && (
            <div className="max-w-5xl mx-auto px-6 md:px-14 py-20 space-y-16">
              <div className="border-b border-neutral-200 pb-8 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400 block mb-2">
                    Inquiries & Collaboration
                  </span>
                  <h2 className="text-3xl md:text-4xl font-light text-neutral-900 tracking-wide">
                    Contact Studio
                  </h2>
                </div>
                <button
                  onClick={() => setLandingTab("brief")}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-[11px] uppercase tracking-[0.2em] font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  Isi Kuesioner Proyek <ArrowUpRight size={14} />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
                <div className="space-y-2">
                  <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 block">
                    Location
                  </span>
                  <p className="text-sm font-medium text-neutral-900">
                    Pekanbaru, Provinsi Riau
                  </p>
                </div>
                <div className="space-y-2">
                  <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 block">
                    Direct Contact
                  </span>
                  <p className="text-sm font-medium text-neutral-900">
                    <a
                      href="https://wa.me/6285121554122"
                      className="hover:underline"
                    >
                      +62 851-2155-4122 (WhatsApp)
                    </a>
                  </p>
                  <p className="text-xs text-neutral-500 font-light">
                    <a
                      href="mailto:askstudio2sisi@gmail.com"
                      className="hover:underline"
                    >
                      askstudio2sisi@gmail.com
                    </a>
                  </p>
                </div>
                <div className="space-y-2">
                  <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 block">
                    Social Channels
                  </span>
                  <div className="space-y-1 text-sm font-medium text-neutral-900">
                    <a
                      href="https://www.instagram.com/atelier_duasisi/"
                      className="block hover:underline"
                    >
                      Instagram — @atelier_duasisi
                    </a>
                    <a
                      href="https://www.youtube.com/@atelier2sisi"
                      className="block hover:underline"
                    >
                      YouTube — @atelier2sisi
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}

          {landingTab === "brief" && (
            <ClientBriefPage onBack={() => setLandingTab("home")} />
          )}
        </main>

        {selectedProjectModal && (
          <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-6 md:p-12">
            <div className="flex justify-between items-center text-white border-b border-white/15 pb-4">
              <div>
                <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400 block">
                  {selectedProjectModal.categoryLabel} —{" "}
                  {selectedProjectModal.location}
                </span>
                <h3 className="text-lg md:text-xl font-light tracking-wide mt-0.5">
                  {selectedProjectModal.name}
                </h3>
              </div>
              <button
                onClick={() => setSelectedProjectModal(null)}
                className="text-white/70 hover:text-white p-2 cursor-pointer"
              >
                <X size={24} />
              </button>
            </div>
            <div className="relative flex-1 flex items-center justify-center my-6 overflow-hidden">
              <img
                src={selectedProjectModal.gallery[modalImageIndex]}
                alt={selectedProjectModal.name}
                draggable={false}
                className="max-h-[70vh] max-w-full object-contain pointer-events-none select-none"
              />
              {selectedProjectModal.gallery.length > 1 && (
                <>
                  <button
                    onClick={() =>
                      setModalImageIndex(
                        (prev) =>
                          (prev - 1 + selectedProjectModal.gallery.length) %
                          selectedProjectModal.gallery.length
                      )
                    }
                    className="absolute left-2 md:left-6 w-11 h-11 bg-black/50 hover:bg-black text-white border border-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    onClick={() =>
                      setModalImageIndex(
                        (prev) =>
                          (prev + 1) % selectedProjectModal.gallery.length
                      )
                    }
                    className="absolute right-2 md:right-6 w-11 h-11 bg-black/50 hover:bg-black text-white border border-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight size={20} />
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        <footer className="border-t border-neutral-200 px-6 md:px-14 py-10 flex flex-col md:flex-row justify-between items-center gap-4 text-[11px] text-neutral-400 tracking-[0.15em] uppercase">
          <p>
            © {new Date().getFullYear()} Atelier Duasisi. All Rights Reserved.
          </p>
          <p>Pekanbaru, Riau — Indonesia</p>
        </footer>
        <StudioMusicPlayer currentView={currentView} />
      </div>
    );
  }

  // ============================================================================
  // 2. TAMPILAN HALAMAN LOGIN INTERNAL
  // ============================================================================
  if (currentView === "login") {
    return (
      <div className="flex items-center justify-center min-h-screen bg-neutral-50 font-sans px-4">
        <div className="bg-white border border-neutral-200 p-8 md:p-12 w-full max-w-md">
          <div className="mb-8 flex flex-col items-center text-center">
            <img
              src={studioLogoUrl}
              alt="Logo"
              className="w-12 h-12 rounded-full object-cover border border-neutral-300 mb-4"
            />
            <h1 className="text-sm font-semibold text-neutral-900 tracking-[0.25em] uppercase">
              Atelier Duasisi
            </h1>
            <p className="text-[11px] text-neutral-400 tracking-[0.15em] uppercase mt-1">
              Internal Workspace Portal
            </p>
          </div>
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-[10px] uppercase tracking-[0.2em] text-neutral-500 mb-2">
                Registered Email
              </label>
              <input
                type="email"
                required
                value={userEmailInput}
                onChange={(e) => setUserEmailInput(e.target.value)}
                placeholder="name@email.com"
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.2em] text-neutral-500 mb-2">
                Access Password
              </label>
              <input
                type="password"
                required
                value={userPasswordInput}
                onChange={(e) => setUserPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900"
              />
            </div>
            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-neutral-900 hover:bg-neutral-800 text-white text-xs uppercase tracking-[0.2em] font-medium py-3.5 transition-all cursor-pointer mt-2 disabled:opacity-50"
            >
              {authLoading ? "Authenticating..." : "Sign In"}
            </button>
          </form>
          <div className="mt-8 pt-6 border-t border-neutral-200 text-center">
            <button
              onClick={() => setCurrentView("landing")}
              className="text-[11px] uppercase tracking-[0.18em] text-neutral-500 hover:text-neutral-900 cursor-pointer"
            >
              ← Back to Public Website
            </button>
          </div>
        </div>
        <StudioMusicPlayer currentView={currentView} />
      </div>
    );
  }

  // ============================================================================
  // 3. TAMPILAN PORTAL KERJA INTERNAL (SETELAH LOGIN)
  // ============================================================================
  return (
    <div className="flex flex-col md:flex-row h-screen bg-neutral-50 font-sans text-neutral-900 overflow-hidden">
      {/* NAVIGASI MOBILE */}
      <div className="flex md:hidden overflow-x-auto gap-2 p-3 bg-white border-b border-neutral-200 text-xs uppercase tracking-wider shrink-0 w-full shadow-sm z-40">
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`px-3 py-1.5 whitespace-nowrap rounded ${
            activeTab === "dashboard"
              ? "bg-neutral-900 text-white font-semibold"
              : "bg-neutral-100 text-neutral-700"
          }`}
        >
          Dashboard
        </button>
        <button
          onClick={() => setActiveTab("projects")}
          className={`px-3 py-1.5 whitespace-nowrap rounded ${
            activeTab === "projects"
              ? "bg-neutral-900 text-white font-semibold"
              : "bg-neutral-100 text-neutral-700"
          }`}
        >
          Proyek
        </button>
        {isPrincipal && (
          <>
            <button
              onClick={() => setActiveTab("briefs")}
              className={`px-3 py-1.5 whitespace-nowrap rounded ${
                activeTab === "briefs"
                  ? "bg-neutral-900 text-white font-semibold"
                  : "bg-neutral-100 text-neutral-700"
              }`}
            >
              Brief & Penawaran
            </button>
            <button
              onClick={() => setActiveTab("manage")}
              className={`px-3 py-1.5 whitespace-nowrap rounded ${
                activeTab === "manage"
                  ? "bg-neutral-900 text-white font-semibold"
                  : "bg-neutral-100 text-neutral-700"
              }`}
            >
              Principal
            </button>
            <button
              onClick={() => setActiveTab("cms")}
              className={`px-3 py-1.5 whitespace-nowrap rounded ${
                activeTab === "cms"
                  ? "bg-neutral-900 text-white font-semibold"
                  : "bg-neutral-100 text-neutral-700"
              }`}
            >
              Edit Web
            </button>
          </>
        )}
        <button
          onClick={() => setActiveTab("reports")}
          className={`px-3 py-1.5 whitespace-nowrap rounded ${
            activeTab === "reports"
              ? "bg-neutral-900 text-white font-semibold"
              : "bg-neutral-100 text-neutral-700"
          }`}
        >
          Laporan
        </button>
        <button
          onClick={() => setActiveTab("staff_studio")}
          className={`px-3 py-1.5 whitespace-nowrap rounded ${
            activeTab === "staff_studio"
              ? "bg-neutral-900 text-white font-semibold"
              : "bg-neutral-100 text-neutral-700"
          }`}
        >
          Staff Studio
        </button>
        <button
          onClick={() => setActiveTab("interns")}
          className={`px-3 py-1.5 whitespace-nowrap rounded ${
            activeTab === "interns"
              ? "bg-neutral-900 text-white font-semibold"
              : "bg-neutral-100 text-neutral-700"
          }`}
        >
          Magang
        </button>
        <button
          onClick={() => setActiveTab("admin")}
          className={`px-3 py-1.5 whitespace-nowrap rounded ${
            activeTab === "admin"
              ? "bg-neutral-900 text-white font-semibold"
              : "bg-neutral-100 text-neutral-700"
          }`}
        >
          Tim
        </button>
      </div>

      {/* NAVIGASI DESKTOP */}
      {sidebarOpen && (
        <aside className="w-64 bg-neutral-900 text-neutral-300 flex flex-col justify-between hidden md:flex shrink-0">
          <div className="p-6">
            <div className="mb-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={studioLogoUrl}
                  alt="Logo Studio"
                  className="w-9 h-9 rounded-full object-cover bg-white shrink-0"
                />
                <div className="min-w-0">
                  <h1 className="text-xs font-bold text-white tracking-[0.2em] truncate">
                    ATELIER DUASISI
                  </h1>
                  <p className="text-[10px] text-neutral-400 truncate">
                    {isPrincipal ? "Principal Access" : "Staff / Intern Access"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Sembunyikan menu kiri"
                className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded cursor-pointer shrink-0"
              >
                <ChevronLeft size={16} />
              </button>
            </div>

            <nav className="space-y-1">
              <button
                onClick={() => setActiveTab("dashboard")}
                className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  activeTab === "dashboard"
                    ? "bg-white text-neutral-900 font-semibold"
                    : "hover:bg-neutral-800 text-neutral-400"
                }`}
              >
                <LayoutDashboard size={16} /> Dashboard
              </button>
              <button
                onClick={() => setActiveTab("projects")}
                className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  activeTab === "projects"
                    ? "bg-white text-neutral-900 font-semibold"
                    : "hover:bg-neutral-800 text-neutral-400"
                }`}
              >
                <FolderKanban size={16} /> Ruang Proyek
              </button>

              {isPrincipal && (
                <>
                  <button
                    onClick={() => setActiveTab("briefs")}
                    className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                      activeTab === "briefs"
                        ? "bg-white text-neutral-900 font-semibold"
                        : "hover:bg-neutral-800 text-neutral-400"
                    }`}
                  >
                    <FileText size={16} /> Brief & Penawaran
                  </button>
                  <button
                    onClick={() => setActiveTab("manage")}
                    className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                      activeTab === "manage"
                        ? "bg-white text-neutral-900 font-semibold"
                        : "hover:bg-neutral-800 text-neutral-400"
                    }`}
                  >
                    <Settings size={16} /> Panel Principal
                  </button>
                  <button
                    onClick={() => setActiveTab("cms")}
                    className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                      activeTab === "cms"
                        ? "bg-white text-neutral-900 font-semibold"
                        : "hover:bg-neutral-800 text-neutral-400"
                    }`}
                  >
                    <Globe size={16} /> Edit Web Publik
                  </button>
                </>
              )}

              <button
                onClick={() => setActiveTab("reports")}
                className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  activeTab === "reports"
                    ? "bg-white text-neutral-900 font-semibold"
                    : "hover:bg-neutral-800 text-neutral-400"
                }`}
              >
                <FileText size={16} /> Laporan Desain
              </button>
              <button
                onClick={() => setActiveTab("staff_studio")}
                className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  activeTab === "staff_studio"
                    ? "bg-white text-neutral-900 font-semibold"
                    : "hover:bg-neutral-800 text-neutral-400"
                }`}
              >
                <Briefcase size={16} /> Staff Studio
              </button>
              <button
                onClick={() => setActiveTab("interns")}
                className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  activeTab === "interns"
                    ? "bg-white text-neutral-900 font-semibold"
                    : "hover:bg-neutral-800 text-neutral-400"
                }`}
              >
                <UserCheck size={16} /> Staff Magang
              </button>
              <button
                onClick={() => setActiveTab("admin")}
                className={`flex items-center gap-3 w-full px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  activeTab === "admin"
                    ? "bg-white text-neutral-900 font-semibold"
                    : "hover:bg-neutral-800 text-neutral-400"
                }`}
              >
                <Users size={16} /> Tim Studio
              </button>
            </nav>
          </div>

          {/* KARTU PROFIL DI BAWAH SIDEBAR + TOMBOL EDIT PROFIL */}
          <div className="p-6 border-t border-neutral-800 space-y-3">
            <div className="flex items-center gap-3">
              <UserAvatar
                name={reportName || currentUser?.email || "User"}
                photoUrl={currentUserPhoto}
                sizeClass="w-10 h-10 text-xs"
              />
              <div className="overflow-hidden flex-1">
                <p className="text-xs font-semibold text-white truncate">
                  {reportName || currentUser?.email}
                </p>
                <p className="text-[10px] text-neutral-400 truncate">
                  {currentUser?.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openEditProfileModal}
              className="w-full border border-neutral-700 hover:border-white text-neutral-300 hover:text-white py-1.5 text-[10px] uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Camera size={12} /> Edit Profil & Foto
            </button>
            <button
              onClick={handleLogout}
              className="w-full border border-neutral-700 hover:border-rose-500 text-neutral-400 hover:text-rose-400 py-2 text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </aside>
      )}

      <main className="flex-1 overflow-y-auto p-5 md:p-8 min-w-0">
        <header className="flex justify-between items-center mb-6 pb-4 border-b border-neutral-200 gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              title={
                sidebarOpen
                  ? "Sembunyikan tab kiri agar tampilan lebih luas"
                  : "Tampilkan kembali tab menu kiri"
              }
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-800 text-[11px] uppercase tracking-wider font-medium transition-all cursor-pointer"
            >
              <Menu size={15} />
              <span>{sidebarOpen ? "Luaskan" : "Menu"}</span>
            </button>
            <img
              src={headerLogoUrl}
              alt="Atelier Duasisi"
              className="h-8 object-contain pointer-events-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openEditProfileModal}
              className="bg-white hover:bg-neutral-100 text-neutral-800 px-3 py-1.5 text-xs border border-neutral-300 inline-flex items-center gap-2 cursor-pointer"
              title="Ubah nama atau foto profil"
            >
              <UserAvatar
                name={reportName || currentUser?.email || "User"}
                photoUrl={currentUserPhoto}
                sizeClass="w-5 h-5 text-[9px]"
              />
              <span className="hidden sm:inline max-w-[140px] truncate font-medium">
                {reportName || currentUser?.email}
              </span>
              <Edit2 size={12} className="text-neutral-400" />
            </button>
            <button
              onClick={() => setCurrentView("landing")}
              className="bg-white hover:bg-neutral-100 text-neutral-900 px-3.5 py-2 text-xs uppercase tracking-wider border border-neutral-300 transition-all cursor-pointer"
            >
              Public Web ↗
            </button>
          </div>
        </header>

        {/* ================================================================ */}
        {/* TAB DASHBOARD: ABSEN + TAB IZIN + PROFIL SAYA + MONITORING TIM   */}
        {/* ================================================================ */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* BARIS 1: ABSENSI HARIAN & TAB IZIN + KARTU PROFIL MANDIRI */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* KIRI: ABSENSI HARIAN + TAB IZIN TIDAK HADIR */}
              <div className="lg:col-span-8 bg-white border border-neutral-200 flex flex-col justify-between">
                <div className="p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 block">
                      {todayFormattedIndo}
                    </span>
                    <h3 className="text-base font-semibold text-neutral-900 mt-0.5">
                      Absensi Kehadiran Harian
                    </h3>
                    <p className="text-xs text-neutral-500 mt-1">
                      Nama:{" "}
                      <span className="font-medium text-neutral-900">
                        {reportName || currentUser?.email}
                      </span>
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {renderStatusBadge(attendanceStatus)}
                      {attendanceStatus === "Izin" && attendanceReason && (
                        <span className="text-xs text-rose-700 bg-rose-50 px-2.5 py-0.5 border border-rose-200">
                          Alasan: {attendanceReason}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                    {attendanceStatus === "Belum Absen" && (
                      <button
                        onClick={handleClockIn}
                        disabled={loading}
                        className="bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium transition-all flex justify-center items-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        <Clock size={16} />{" "}
                        {loading ? "Menyimpan..." : "Check-In Absen"}
                      </button>
                    )}
                    {attendanceStatus === "Hadir" && (
                      <button
                        onClick={handleClockOut}
                        disabled={loading}
                        className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium transition-all flex justify-center items-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        <LogOut size={16} />{" "}
                        {loading ? "Menyimpan..." : "Check-Out Pulang"}
                      </button>
                    )}
                    {attendanceStatus === "Izin" && (
                      <button
                        onClick={handleClockIn}
                        disabled={loading}
                        className="border border-neutral-900 bg-white hover:bg-neutral-900 hover:text-white text-neutral-900 px-4 py-2 text-[11px] uppercase tracking-wider font-medium transition-all flex justify-center items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Clock size={14} /> Ubah ke Hadir
                      </button>
                    )}
                    {attendanceStatus === "Selesai" && (
                      <span className="px-5 py-2.5 text-xs uppercase tracking-wider font-medium text-neutral-500 bg-neutral-100 border border-neutral-200 flex justify-center items-center gap-2">
                        <CheckCircle2 size={16} /> Shift Selesai
                      </span>
                    )}
                  </div>
                </div>

                {/* TAB IZIN TIDAK BISA HADIR / BEKERJA HARI INI (DI BAWAH ABSEN) */}
                <div className="border-t border-neutral-200 bg-neutral-50">
                  <button
                    type="button"
                    onClick={() => setShowLeaveTab((prev) => !prev)}
                    className="w-full px-6 py-3 flex items-center justify-between text-left hover:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-medium text-rose-700 flex items-center gap-2">
                      <AlertCircle size={15} />
                      Izin Tidak Bisa Hadir / Bekerja Hari Ini
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-neutral-500 flex items-center gap-1">
                      {showLeaveTab ? "Tutup Form" : "Isi Alasan Izin"}
                      {showLeaveTab ? (
                        <ChevronUp size={14} />
                      ) : (
                        <ChevronDown size={14} />
                      )}
                    </span>
                  </button>

                  {showLeaveTab && (
                    <form
                      onSubmit={handleSubmitLeave}
                      className="px-6 pb-5 pt-2 border-t border-neutral-200 bg-white space-y-3"
                    >
                      <div>
                        <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                          Alasan Tidak Bisa Hadir / Bekerja Hari Ini
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={leaveReasonInput}
                          onChange={(e) => setLeaveReasonInput(e.target.value)}
                          placeholder="Contoh: Sakit demam, urusan keluarga mendesak, atau jadwal bimbingan/ujian kampus..."
                          className="w-full px-3.5 py-2 border border-neutral-300 text-xs sm:text-sm focus:outline-none focus:border-neutral-900"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowLeaveTab(false)}
                          className="px-3.5 py-2 text-[11px] uppercase tracking-wider border border-neutral-300 text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={loading}
                          className="px-4 py-2 text-[11px] uppercase tracking-wider bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Send size={13} />
                          {loading ? "Menyimpan..." : "Kirim Izin Hari Ini"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>

              {/* KANAN: KARTU PROFIL SAYA (GANTI FOTO, NAMA & CHAT PRIBADI PRINCIPAL) */}
              <div className="lg:col-span-4 bg-white border border-neutral-200 p-6 flex flex-col justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="relative">
                    <UserAvatar
                      name={reportName || currentUser?.email || "User"}
                      photoUrl={currentUserPhoto}
                      sizeClass="w-16 h-16 text-base"
                    />
                    <button
                      type="button"
                      onClick={openEditProfileModal}
                      title="Ganti foto profil"
                      className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-neutral-900 hover:bg-neutral-800 text-white flex items-center justify-center border-2 border-white cursor-pointer"
                    >
                      <Camera size={12} />
                    </button>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 block">
                      Profil Akun Saya
                    </span>
                    <h4 className="text-sm font-semibold text-neutral-900 truncate mt-0.5">
                      {reportName || currentUser?.email}
                    </h4>
                    <p className="text-xs text-neutral-500 truncate">
                      {currentUser?.email}
                    </p>
                    <p className="text-[10px] font-medium text-neutral-700 mt-1 flex items-center gap-1">
                      <ShieldCheck size={12} />
                      {isPrincipal
                        ? "Principal Architect"
                        : "Staff / Intern Verified"}
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={openEditProfileModal}
                    className="w-full border border-neutral-900 text-neutral-900 hover:bg-neutral-900 hover:text-white py-2 text-[11px] uppercase tracking-wider font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 size={13} /> Ganti Nama / Foto Profil
                  </button>
                  {!isPrincipal && (
                    <button
                      type="button"
                      onClick={() =>
                        openFloatingChatWithMember({
                          name: reportName || currentUser?.email || "Anggota",
                          email: currentEmailLower,
                          role: "Tim Studio / Magang",
                          photoUrl: currentUserPhoto,
                        })
                      }
                      className="w-full bg-neutral-900 hover:bg-neutral-800 text-white py-2 text-[11px] uppercase tracking-wider font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Lock size={12} /> Chat Pribadi Principal
                      {(privateChatCounts[currentEmailLower] || 0) > 0 && (
                        <span className="bg-white text-neutral-900 text-[10px] font-bold px-1.5 py-0.5 rounded-sm ml-1">
                          {privateChatCounts[currentEmailLower]}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* BARIS 2: 4 KARTU RINGKASAN STUDIO */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 border border-neutral-200">
                <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                  Proyek Aktif
                </span>
                <p className="text-2xl md:text-3xl font-light text-neutral-900 mt-1.5">
                  {
                    projectsList.filter((p) => inferWorkflowPhase(p) !== "done")
                      .length
                  }
                  <span className="text-xs text-neutral-400 ml-1.5">
                    / {projectsList.length}
                  </span>
                </p>
              </div>
              <div className="bg-white p-5 border border-neutral-200">
                <span className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wider">
                  Sedang Bekerja
                </span>
                <p className="text-2xl md:text-3xl font-light text-emerald-700 mt-1.5">
                  {workingCount}
                  <span className="text-xs text-neutral-400 ml-1.5">Orang</span>
                </p>
              </div>
              <div className="bg-white p-5 border border-neutral-200">
                <span className="text-[10px] font-semibold text-rose-700 uppercase tracking-wider">
                  Izin Tidak Hadir
                </span>
                <p className="text-2xl md:text-3xl font-light text-rose-700 mt-1.5">
                  {leaveCount}
                  <span className="text-xs text-neutral-400 ml-1.5">Orang</span>
                </p>
              </div>
              <div className="bg-white p-5 border border-neutral-200">
                <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                  Total Tim Studio
                </span>
                <p className="text-2xl md:text-3xl font-light text-neutral-900 mt-1.5">
                  {combinedTeamList.length}
                  <span className="text-xs text-neutral-400 ml-1.5">Orang</span>
                </p>
              </div>
            </div>

            {/* BARIS 3: MONITORING STATUS KEHADIRAN & IZIN TIM HARI INI */}
            <div className="bg-white border border-neutral-200">
              <div className="p-5 md:p-6 border-b border-neutral-200 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900">
                    Status Kehadiran Tim Studio & Magang Hari Ini
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {isPrincipal
                      ? `Klik nama anggota untuk cek riwayat absensi, progres pekerjaan personal, dan chat pribadi (${todayFormattedIndo}).`
                      : `Pantau langsung siapa yang sedang bekerja, izin tidak hadir beserta alasannya, selesai shift, atau belum absen (${todayFormattedIndo}).`}
                  </p>
                </div>

                {/* FILTER STATUS KEHADIRAN */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      id: "all",
                      label: `Semua (${teamWithTodayStatus.length})`,
                    },
                    { id: "Hadir", label: `Bekerja (${workingCount})` },
                    { id: "Izin", label: `Izin (${leaveCount})` },
                    { id: "Selesai", label: `Selesai (${finishedCount})` },
                    {
                      id: "Belum Absen",
                      label: `Belum Absen (${notCheckedInCount})`,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTeamStatusFilter(tab.id as any)}
                      className={`px-3 py-1.5 text-[11px] border cursor-pointer transition-all ${
                        teamStatusFilter === tab.id
                          ? "bg-neutral-900 text-white border-neutral-900 font-medium"
                          : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTeamStatusList.length === 0 ? (
                <div className="p-10 text-center text-xs text-neutral-400">
                  Tidak ada anggota dengan status "{teamStatusFilter}" hari ini.
                </div>
              ) : (
                <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredTeamStatusList.map((member) => {
                    const memberEmailKey = (member.email || "").toLowerCase();
                    const privCount = privateChatCounts[memberEmailKey] || 0;
                    return (
                      <div
                        key={member.email}
                        className={`p-4 border flex flex-col justify-between gap-3 transition-all ${
                          member.todayStatus === "Hadir"
                            ? "border-emerald-200 bg-emerald-50/20"
                            : member.todayStatus === "Izin"
                            ? "border-rose-200 bg-rose-50/30"
                            : "border-neutral-200 bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div
                            onClick={() => {
                              if (isPrincipal) {
                                setSelectedMemberDetail({
                                  member,
                                  initialTab: "attendance",
                                });
                              }
                            }}
                            className={`flex items-center gap-3 min-w-0 ${
                              isPrincipal ? "cursor-pointer group" : ""
                            }`}
                          >
                            <UserAvatar
                              name={member.name}
                              photoUrl={member.photoUrl}
                              sizeClass="w-11 h-11 text-xs"
                            />
                            <div className="min-w-0">
                              <h4
                                className={`text-sm font-semibold text-neutral-900 truncate ${
                                  isPrincipal ? "group-hover:underline" : ""
                                }`}
                              >
                                {member.name}
                              </h4>
                              <p className="text-[11px] text-neutral-500 truncate">
                                {member.role}
                              </p>
                              <p className="text-[10px] text-neutral-400 truncate mt-0.5">
                                Proyek: {member.project}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-neutral-200/70">
                          <div className="flex items-center justify-between gap-2">
                            {renderStatusBadge(member.todayStatus)}
                            {member.todayStatus === "Hadir" &&
                              member.todayCheckIn && (
                                <span className="text-[10px] text-neutral-500">
                                  Masuk: {member.todayCheckIn}
                                </span>
                              )}
                            {member.todayStatus === "Selesai" &&
                              member.todayCheckOut && (
                                <span className="text-[10px] text-neutral-500">
                                  Pulang: {member.todayCheckOut}
                                </span>
                              )}
                            {member.todayStatus === "Izin" &&
                              member.todayLeaveTime && (
                                <span className="text-[10px] text-neutral-500">
                                  {member.todayLeaveTime}
                                </span>
                              )}
                          </div>

                          {member.todayStatus === "Izin" && (
                            <div className="text-xs text-rose-800 bg-white border border-rose-200 p-2.5">
                              <span className="text-[10px] uppercase tracking-wider font-semibold text-rose-600 block mb-0.5">
                                Alasan Izin:
                              </span>
                              {member.todayReason || "Tidak ada keterangan"}
                            </div>
                          )}

                          {isPrincipal && (
                            <div className="flex items-center gap-1.5 pt-2 border-t border-neutral-200/60">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMemberDetail({
                                    member,
                                    initialTab: "attendance",
                                  })
                                }
                                className="flex-1 py-1.5 px-2 text-[10px] uppercase tracking-wider border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-800 font-medium cursor-pointer"
                              >
                                Absen & Progres
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMemberDetail({
                                    member,
                                    initialTab: "chat",
                                  })
                                }
                                className="flex-1 py-1.5 px-2 text-[10px] uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Lock size={10} /> Chat Pribadi
                                {privCount > 0 && (
                                  <span className="bg-white text-neutral-900 text-[9px] font-bold px-1 rounded-sm">
                                    {privCount}
                                  </span>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB BRIEF KLIEN & PENAWARAN — KHUSUS ADMIN / PRINCIPAL */}
        {activeTab === "briefs" && isPrincipal && (
          <ClientBriefsAdmin
            isPrincipal={isPrincipal}
            onProjectCreated={fetchProjects}
          />
        )}

        {/* TAB CMS - HANYA PRINCIPAL */}
        {activeTab === "cms" && isPrincipal && (
          <div className="space-y-8">
            <div className="bg-white p-6 border border-neutral-200">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                  <Globe size={18} />{" "}
                  {editingCmsId
                    ? "Edit Karya Portofolio"
                    : "Publikasikan Karya Baru ke Website"}
                </h3>
                {editingCmsId && (
                  <button
                    type="button"
                    onClick={handleCancelEditCms}
                    className="text-xs text-neutral-500 hover:text-neutral-900 underline cursor-pointer"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleAddPublicProject} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Nama Proyek
                    </label>
                    <input
                      type="text"
                      required
                      value={cmsTitle}
                      onChange={(e) => setCmsTitle(e.target.value)}
                      placeholder="Contoh: Sanama Coffee Delima"
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Kategori Layanan
                    </label>
                    <select
                      value={cmsCategory}
                      onChange={(e) => setCmsCategory(e.target.value)}
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900 bg-white"
                    >
                      <option value="commercial">Commercial Space</option>
                      <option value="residential">Private Residence</option>
                      <option value="social">Sosial & Pengabdian</option>
                      <option value="competition">Sayembara Desain</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Lokasi Proyek
                    </label>
                    <input
                      type="text"
                      required
                      value={cmsLocation}
                      onChange={(e) => setCmsLocation(e.target.value)}
                      placeholder="Contoh: Pekanbaru"
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Tahun Penyelesaian
                    </label>
                    <input
                      type="text"
                      required
                      value={cmsYear}
                      onChange={(e) => setCmsYear(e.target.value)}
                      placeholder="Contoh: 2026"
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Link URL Foto Sampul Utama (Cover)
                  </label>
                  <input
                    type="url"
                    required
                    value={cmsCover}
                    onChange={(e) => setCmsCover(e.target.value)}
                    placeholder="https://lh3.googleusercontent.com/..."
                    className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Link Foto Galeri Lengkap (Pisahkan dengan tanda koma)
                  </label>
                  <textarea
                    rows={3}
                    value={cmsGallery}
                    onChange={(e) => setCmsGallery(e.target.value)}
                    placeholder="https://foto1, https://foto2, https://foto3"
                    className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  ></textarea>
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Deskripsi & Cerita Desain
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={cmsDesc}
                    onChange={(e) => setCmsDesc(e.target.value)}
                    placeholder="Perancangan interior hunian dengan pendekatan modern tropis..."
                    className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  ></textarea>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={cmsSubmitting}
                    className="bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {editingCmsId ? (
                      <Save size={15} />
                    ) : (
                      <PlusCircle size={15} />
                    )}
                    {cmsSubmitting
                      ? "Menyimpan..."
                      : editingCmsId
                      ? "Simpan Perubahan"
                      : "Publikasikan Karya ke Web"}
                  </button>
                  {editingCmsId && (
                    <button
                      type="button"
                      onClick={handleCancelEditCms}
                      className="border border-neutral-300 hover:bg-neutral-100 text-neutral-700 px-4 py-2.5 text-xs uppercase tracking-wider font-medium cursor-pointer"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="bg-white border border-neutral-200 p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-2">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900">
                    Daftar & Susunan Karya di Web Publik
                  </h3>
                  {publicPortfolio.length > 0 && (
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Geser kartu (drag & drop) atau gunakan tombol panah ↑ / ↓
                      untuk mengatur urutan. Urutan #1 & #2 tampil di Beranda.
                      {cmsReordering && (
                        <span className="ml-2 text-emerald-700 font-medium">
                          Menyimpan susunan...
                        </span>
                      )}
                    </p>
                  )}
                </div>
                {publicPortfolio.length === 0 && (
                  <button
                    onClick={handleImportDefaultPortfolio}
                    disabled={cmsSubmitting}
                    className="bg-neutral-900 hover:bg-neutral-800 text-white px-3 py-1.5 text-[10px] uppercase tracking-wider font-medium cursor-pointer disabled:opacity-50"
                  >
                    Impor Karya Default ke Database
                  </button>
                )}
              </div>

              <div className="space-y-3 mt-4">
                {publicPortfolio.length === 0 ? (
                  <div className="p-8 text-center text-neutral-500 text-xs border border-neutral-200 bg-neutral-50">
                    Database portofolio masih kosong (Web Publik sedang
                    menampilkan karya bawaan). <br />
                    Klik tombol <strong>
                      Impor Karya Default ke Database
                    </strong>{" "}
                    di atas jika ingin mengedit, menghapus, atau menggeser
                    susunan karya bawaan.
                  </div>
                ) : (
                  publicPortfolio.map((proj, index) => (
                    <div
                      key={proj.id}
                      draggable
                      onDragStart={() => setDraggedCmsIndex(index)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (draggedCmsIndex !== null) {
                          handleReorderPublicPortfolio(draggedCmsIndex, index);
                          setDraggedCmsIndex(null);
                        }
                      }}
                      onDragEnd={() => setDraggedCmsIndex(null)}
                      className={`flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-4 border transition-all cursor-move ${
                        draggedCmsIndex === index
                          ? "opacity-50 border-dashed border-neutral-900 bg-neutral-100"
                          : editingCmsId === proj.id
                          ? "border-neutral-900 bg-neutral-100"
                          : "border-neutral-200 bg-neutral-50 hover:bg-neutral-100"
                      }`}
                    >
                      <div className="flex gap-3 items-center">
                        <div className="flex items-center gap-1.5 text-neutral-400 shrink-0">
                          <GripVertical size={16} />
                          <span className="text-xs font-mono font-semibold text-neutral-700 w-5">
                            #{index + 1}
                          </span>
                        </div>
                        <div className="w-20 h-14 bg-neutral-200 overflow-hidden shrink-0">
                          <img
                            src={proj.cover}
                            alt=""
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-medium text-sm text-neutral-900">
                              {proj.name}
                            </h4>
                            {index < 2 && (
                              <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 bg-neutral-900 text-white">
                                Featured
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] uppercase tracking-wider text-neutral-500 mt-0.5">
                            {proj.categoryLabel} • {proj.location} • {proj.year}{" "}
                            •{" "}
                            {Array.isArray(proj.gallery)
                              ? proj.gallery.length
                              : 1}{" "}
                            Foto
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() =>
                            handleReorderPublicPortfolio(index, index - 1)
                          }
                          disabled={index === 0 || cmsReordering}
                          title="Geser ke Atas"
                          className="text-neutral-700 hover:bg-neutral-200 border border-neutral-300 bg-white p-1.5 transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleReorderPublicPortfolio(index, index + 1)
                          }
                          disabled={
                            index === publicPortfolio.length - 1 ||
                            cmsReordering
                          }
                          title="Geser ke Bawah"
                          className="text-neutral-700 hover:bg-neutral-200 border border-neutral-300 bg-white p-1.5 transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ChevronDown size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditPublicProject(proj)}
                          className="text-neutral-900 hover:bg-neutral-200 border border-neutral-300 bg-white px-3 py-1.5 text-[10px] uppercase tracking-wider font-medium transition-all cursor-pointer ml-1"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePublicProject(proj.id)}
                          className="text-rose-600 hover:bg-rose-50 border border-rose-200 bg-white px-3 py-1.5 text-[10px] uppercase tracking-wider font-medium transition-all cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB RUANG PROYEK: PAPAN KANBAN 7 TAHAP + TAMPILAN GRID           */}
        {/* ================================================================ */}
        {activeTab === "projects" && (
          <div className="space-y-5">
            <div className="bg-white border border-neutral-200 p-4 md:p-5 space-y-4">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900">
                    Alur Proyek Studio — Papan Kanban
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Seret kartu proyek antar kolom (atau klik panah &lt; / &gt;)
                    untuk memindahkan tahap dari Pra-Desain hingga Finish
                    Project / Done.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    placeholder="Cari nama proyek / tim..."
                    className="px-3 py-1.5 border border-neutral-300 text-xs w-44 sm:w-52 focus:outline-none focus:border-neutral-900"
                  />

                  <div className="flex border border-neutral-300 bg-neutral-50">
                    <button
                      type="button"
                      onClick={() => setProjectViewMode("kanban")}
                      className={`px-3 py-1.5 text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer ${
                        projectViewMode === "kanban"
                          ? "bg-neutral-900 text-white font-semibold"
                          : "text-neutral-600 hover:bg-neutral-200"
                      }`}
                    >
                      <FolderKanban size={13} /> Kanban
                    </button>
                    <button
                      type="button"
                      onClick={() => setProjectViewMode("grid")}
                      className={`px-3 py-1.5 text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer ${
                        projectViewMode === "grid"
                          ? "bg-neutral-900 text-white font-semibold"
                          : "text-neutral-600 hover:bg-neutral-200"
                      }`}
                    >
                      <LayoutGrid size={13} /> Grid
                    </button>
                  </div>

                  {isPrincipal && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewProjPhase("pra_desain");
                        setQuickAddPhaseModal("pra_desain");
                      }}
                      className="bg-neutral-900 hover:bg-neutral-800 text-white px-3.5 py-1.5 text-[11px] uppercase tracking-wider font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={14} /> Proyek Baru
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "all", label: `Semua (${projectsList.length})` },
                    { id: "mine", label: "Proyek Saya" },
                    {
                      id: "active",
                      label: `Aktif (${
                        projectsList.filter(
                          (p) => inferWorkflowPhase(p) !== "done"
                        ).length
                      })`,
                    },
                    {
                      id: "done",
                      label: `Finish / Done (${
                        projectsList.filter(
                          (p) => inferWorkflowPhase(p) === "done"
                        ).length
                      })`,
                    },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setProjectFilter(f.id as any)}
                      className={`px-3 py-1 text-[11px] border cursor-pointer transition-all ${
                        projectFilter === f.id
                          ? "bg-neutral-900 text-white border-neutral-900 font-medium"
                          : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-neutral-400">
                  Klik ikon <strong>(i)</strong> untuk SOP fase
                  {isPrincipal &&
                    " • Klik ikon palet di kartu untuk ubah warna nama proyek"}
                </span>
              </div>
            </div>

            {projectsLoading ? (
              <div className="text-center py-12 text-neutral-400 text-sm">
                Memuat data proyek...
              </div>
            ) : projectViewMode === "kanban" ? (
              <div className="flex gap-4 overflow-x-auto pb-6 items-start">
                {WORKFLOW_PHASES.map((phase, phaseIdx) => {
                  const phaseProjects = filteredProjectsList.filter(
                    (p) => inferWorkflowPhase(p) === phase.id
                  );
                  const isDragTarget = dragOverPhase === phase.id;
                  const isInfoOpen = openPhaseInfoId === phase.id;

                  return (
                    <div
                      key={phase.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverPhase !== phase.id) {
                          setDragOverPhase(phase.id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverPhase === phase.id) {
                          setDragOverPhase(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverPhase(null);
                        if (draggedProjectId) {
                          void handleMoveProjectPhase(
                            draggedProjectId,
                            phase.id
                          );
                          setDraggedProjectId(null);
                        }
                      }}
                      className={`w-[305px] sm:w-[320px] shrink-0 rounded-md border flex flex-col max-h-[76vh] transition-all ${
                        isDragTarget
                          ? "bg-neutral-200/80 border-neutral-900 border-dashed ring-2 ring-neutral-900/15"
                          : "bg-neutral-100/90 border-neutral-200"
                      }`}
                    >
                      <div className="p-3.5 border-b border-neutral-200/80 bg-neutral-100 rounded-t-md space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              style={{ backgroundColor: phase.dotColor }}
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                            />
                            <h4 className="text-xs font-bold text-neutral-900 truncate">
                              {phase.step}. {phase.title}
                            </h4>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-neutral-300 text-neutral-700 shrink-0">
                              {phaseProjects.length}
                            </span>
                          </div>
                          <button
                            type="button"
                            title="Lihat rincian lingkup kerja fase ini"
                            onClick={() =>
                              setOpenPhaseInfoId(isInfoOpen ? null : phase.id)
                            }
                            className={`p-1 rounded cursor-pointer shrink-0 ${
                              isInfoOpen
                                ? "bg-neutral-900 text-white"
                                : "text-neutral-400 hover:text-neutral-900 hover:bg-neutral-200"
                            }`}
                          >
                            <Info size={14} />
                          </button>
                        </div>
                        <p className="text-[10px] uppercase tracking-wider text-neutral-500 pl-4">
                          {phase.duration}
                        </p>

                        {isInfoOpen && (
                          <div className="mt-2 p-2.5 bg-white border border-neutral-300 text-[11px] text-neutral-600 space-y-1 shadow-sm">
                            <p className="font-semibold text-neutral-900 text-[10px] uppercase tracking-wider">
                              Deliverables Fase {phase.step}:
                            </p>
                            <ul className="list-disc pl-3.5 space-y-1 leading-snug">
                              {phase.deliverables.map((d, i) => (
                                <li key={i}>{d}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                        {phaseProjects.length === 0 ? (
                          <div className="py-8 px-3 text-center text-[11px] text-neutral-400 border border-dashed border-neutral-300/80 rounded bg-white/40">
                            Belum ada proyek di fase ini
                          </div>
                        ) : (
                          phaseProjects.map((project) => {
                            const msgCount = assistanceCounts[project.id] || 0;
                            const assignedList: string[] = Array.isArray(
                              project.assignedEmails
                            )
                              ? project.assignedEmails.map((em: string) =>
                                  (em || "").toLowerCase()
                                )
                              : [];
                            const canMove =
                              isPrincipal ||
                              assignedList.length === 0 ||
                              assignedList.indexOf(currentEmailLower) !== -1;

                            const tasksArr = Array.isArray(project.tasks)
                              ? project.tasks
                              : [];
                            const doneCount = tasksArr.filter(
                              (t: any) => t.status === "done"
                            ).length;

                            const avatarMembers =
                              assignedList.length > 0
                                ? assignedList.map((em) => {
                                    const found = combinedTeamList.find(
                                      (m) => m.email.toLowerCase() === em
                                    );
                                    return found
                                      ? {
                                          name: found.name,
                                          photoUrl: found.photoUrl,
                                        }
                                      : { name: em, photoUrl: "" };
                                  })
                                : (project.team || "Tim Studio")
                                    .split(/[,&]+/)
                                    .map((s: string) => s.trim())
                                    .filter((s: string) => s !== "")
                                    .map((n: string) => {
                                      const found = combinedTeamList.find(
                                        (m) =>
                                          m.name
                                            .toLowerCase()
                                            .indexOf(n.toLowerCase()) !== -1
                                      );
                                      return {
                                        name: found ? found.name : n,
                                        photoUrl: found ? found.photoUrl : "",
                                      };
                                    });

                            const prevPhase =
                              phaseIdx > 0
                                ? WORKFLOW_PHASES[phaseIdx - 1]
                                : null;
                            const nextPhase =
                              phaseIdx < WORKFLOW_PHASES.length - 1
                                ? WORKFLOW_PHASES[phaseIdx + 1]
                                : null;

                            const titleColor = project.titleColor || "#171717";
                            const isColorOpen =
                              colorPickerProjectId === project.id;

                            return (
                              <div
                                key={project.id}
                                draggable={canMove}
                                onDragStart={() =>
                                  setDraggedProjectId(project.id)
                                }
                                onDragEnd={() => {
                                  setDraggedProjectId(null);
                                  setDragOverPhase(null);
                                }}
                                className={`bg-white border border-neutral-200 rounded-md p-3.5 shadow-sm hover:shadow-md transition-all space-y-2.5 ${
                                  canMove
                                    ? "cursor-grab active:cursor-grabbing"
                                    : ""
                                } ${
                                  draggedProjectId === project.id
                                    ? "opacity-45 border-dashed border-neutral-900"
                                    : ""
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-[9px] uppercase tracking-wider px-2 py-0.5 bg-neutral-900 text-white font-semibold rounded-sm truncate">
                                    {project.packageLabel || project.category}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {!canMove && (
                                      <span className="text-[9px] px-1.5 py-0.5 bg-sky-50 border border-sky-200 text-sky-800 inline-flex items-center gap-0.5 rounded-sm">
                                        <Eye size={10} /> Pantau
                                      </span>
                                    )}
                                    {isPrincipal && (
                                      <button
                                        type="button"
                                        title="Atur warna tulisan nama proyek"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setColorPickerProjectId(
                                            isColorOpen ? null : project.id
                                          );
                                        }}
                                        className={`p-1 rounded border cursor-pointer transition-all ${
                                          isColorOpen
                                            ? "bg-neutral-900 text-white border-neutral-900"
                                            : "bg-white text-neutral-500 border-neutral-200 hover:text-neutral-900 hover:border-neutral-400"
                                        }`}
                                      >
                                        <Palette size={12} />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isPrincipal && isColorOpen && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="p-2 bg-neutral-50 border border-neutral-200 rounded space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-[9px] uppercase tracking-wider font-semibold text-neutral-500">
                                        Warna Nama Proyek
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setColorPickerProjectId(null)
                                        }
                                        className="text-neutral-400 hover:text-neutral-800 cursor-pointer"
                                      >
                                        <X size={11} />
                                      </button>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {PROJECT_TITLE_COLORS.map((c) => (
                                        <button
                                          key={c.hex}
                                          type="button"
                                          title={c.label}
                                          onClick={() =>
                                            void handleUpdateProjectColor(
                                              project.id,
                                              c.hex
                                            )
                                          }
                                          style={{ backgroundColor: c.hex }}
                                          className={`w-5 h-5 rounded-full cursor-pointer border-2 transition-transform ${
                                            titleColor.toLowerCase() ===
                                            c.hex.toLowerCase()
                                              ? "border-neutral-900 scale-115 ring-1 ring-neutral-400"
                                              : "border-white shadow-sm hover:scale-110"
                                          }`}
                                        />
                                      ))}
                                      <label
                                        title="Pilih warna bebas"
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] uppercase tracking-wider bg-white border border-neutral-300 text-neutral-700 rounded cursor-pointer hover:bg-neutral-100"
                                      >
                                        <span>Bebas</span>
                                        <input
                                          type="color"
                                          value={titleColor}
                                          onChange={(e) =>
                                            void handleUpdateProjectColor(
                                              project.id,
                                              e.target.value
                                            )
                                          }
                                          className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                                        />
                                      </label>
                                    </div>
                                  </div>
                                )}

                                <div
                                  onClick={() =>
                                    setAssistanceProjectId(project.id)
                                  }
                                  className="cursor-pointer group"
                                >
                                  <h5
                                    style={{ color: titleColor }}
                                    className="text-sm font-bold group-hover:underline leading-snug"
                                  >
                                    {project.name}
                                  </h5>
                                  {project.desc && (
                                    <p className="text-[11px] text-neutral-500 mt-1 line-clamp-2">
                                      {project.desc}
                                    </p>
                                  )}
                                </div>

                                <div className="space-y-1.5">
                                  <div className="flex justify-between items-center text-[10px]">
                                    <span className="text-neutral-600 truncate pr-2">
                                      {project.status}
                                    </span>
                                    <span className="font-bold text-neutral-900 shrink-0">
                                      {project.progress || 0}%
                                    </span>
                                  </div>
                                  <div className="w-full bg-neutral-200 h-1.5 rounded-full overflow-hidden">
                                    <div
                                      style={{
                                        width: `${project.progress || 0}%`,
                                        backgroundColor: phase.dotColor,
                                      }}
                                      className="h-full transition-all duration-500"
                                    />
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] text-neutral-500">
                                    {tasksArr.length > 0 && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-neutral-100 rounded text-neutral-700 font-medium">
                                        <CheckCircle2
                                          size={11}
                                          className="text-emerald-600"
                                        />
                                        {doneCount}/{tasksArr.length}
                                      </span>
                                    )}
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-neutral-100 rounded text-neutral-700">
                                      <MessageSquare size={11} /> {msgCount}
                                    </span>
                                    {typeof project.maxRevisions ===
                                      "number" && (
                                      <span className="px-1.5 py-0.5 bg-neutral-100 rounded text-neutral-700">
                                        Rev {project.revisionsUsed || 0}/
                                        {project.maxRevisions}x
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                                  <div
                                    className="flex items-center -space-x-1.5"
                                    title={`Tim: ${project.team}`}
                                  >
                                    {avatarMembers
                                      .slice(0, 4)
                                      .map((mem: any, i: number) => (
                                        <UserAvatar
                                          key={i}
                                          name={mem.name}
                                          photoUrl={mem.photoUrl}
                                          sizeClass="w-6 h-6 text-[9px] ring-2 ring-white"
                                        />
                                      ))}
                                    {avatarMembers.length > 4 && (
                                      <span className="w-6 h-6 rounded-full bg-neutral-200 text-neutral-700 text-[9px] font-semibold flex items-center justify-center border-2 border-white">
                                        +{avatarMembers.length - 4}
                                      </span>
                                    )}
                                  </div>

                                  {canMove && (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={!prevPhase}
                                        title={
                                          prevPhase
                                            ? `Mundur ke ${prevPhase.title}`
                                            : "Tahap paling awal"
                                        }
                                        onClick={() =>
                                          prevPhase &&
                                          handleMoveProjectPhase(
                                            project.id,
                                            prevPhase.id
                                          )
                                        }
                                        className="p-1 border border-neutral-200 hover:bg-neutral-100 text-neutral-600 rounded cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                                      >
                                        <ChevronLeft size={13} />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!nextPhase}
                                        title={
                                          nextPhase
                                            ? `Lanjut ke ${nextPhase.title}`
                                            : "Sudah Finish / Done"
                                        }
                                        onClick={() =>
                                          nextPhase &&
                                          handleMoveProjectPhase(
                                            project.id,
                                            nextPhase.id
                                          )
                                        }
                                        className="p-1 border border-neutral-200 hover:bg-neutral-900 hover:text-white text-neutral-700 rounded cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                                      >
                                        <ChevronRight size={13} />
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAssistanceProjectId(project.id)
                                    }
                                    className="flex-1 bg-neutral-900 hover:bg-neutral-800 text-white py-1.5 px-2 text-[10px] uppercase tracking-wider font-medium inline-flex items-center justify-center gap-1 cursor-pointer rounded-sm"
                                  >
                                    <MessageSquare size={12} /> Chat & Progres
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setWhiteboardProjectId(project.id)
                                    }
                                    title="Buka Whiteboard"
                                    className="border border-neutral-300 hover:bg-neutral-100 text-neutral-800 py-1.5 px-2 text-[10px] uppercase tracking-wider font-medium inline-flex items-center gap-1 cursor-pointer rounded-sm"
                                  >
                                    <PenTool size={12} /> Board
                                  </button>
                                  <a
                                    href={project.driveLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Buka Google Drive"
                                    className="border border-neutral-300 hover:bg-neutral-100 text-neutral-700 p-1.5 inline-flex items-center justify-center rounded-sm"
                                  >
                                    <ExternalLink size={12} />
                                  </a>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {isPrincipal && (
                        <div className="p-2.5 border-t border-neutral-200/70">
                          <button
                            type="button"
                            onClick={() => {
                              setNewProjPhase(phase.id);
                              setQuickAddPhaseModal(phase.id);
                            }}
                            className="w-full py-1.5 px-2 text-left text-xs text-neutral-500 hover:text-neutral-900 hover:bg-white rounded inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Plus size={14} /> Tambah Proyek
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProjectsList.map((project) => {
                  const msgCount = assistanceCounts[project.id] || 0;
                  const phaseDef = getWorkflowPhaseDef(
                    inferWorkflowPhase(project)
                  );
                  const assignedList: string[] = Array.isArray(
                    project.assignedEmails
                  )
                    ? project.assignedEmails.map((em: string) =>
                        (em || "").toLowerCase()
                      )
                    : [];
                  const isMineOrOpen =
                    isPrincipal ||
                    assignedList.length === 0 ||
                    assignedList.indexOf(currentEmailLower) !== -1;

                  const titleColor = project.titleColor || "#171717";
                  const isColorOpen = colorPickerProjectId === project.id;

                  return (
                    <div
                      key={project.id}
                      className="bg-white p-6 border border-neutral-200 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2 mb-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-neutral-900 text-white font-medium">
                                {project.packageLabel || project.category}
                              </span>
                              <span
                                className={`text-[10px] uppercase tracking-wider px-2 py-0.5 border font-semibold ${phaseDef.badgeClass}`}
                              >
                                {phaseDef.step} • {phaseDef.shortTitle}
                              </span>
                              {!isMineOrOpen && (
                                <span className="text-[10px] px-1.5 py-0.5 bg-sky-50 border border-sky-200 text-sky-800 inline-flex items-center gap-1">
                                  <Eye size={10} /> Pantau
                                </span>
                              )}
                            </div>
                            <h3
                              style={{ color: titleColor }}
                              className="text-lg font-semibold mt-1"
                            >
                              {project.name}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isPrincipal && (
                              <button
                                type="button"
                                title="Atur warna tulisan nama proyek"
                                onClick={() =>
                                  setColorPickerProjectId(
                                    isColorOpen ? null : project.id
                                  )
                                }
                                className={`p-1.5 border rounded cursor-pointer ${
                                  isColorOpen
                                    ? "bg-neutral-900 text-white border-neutral-900"
                                    : "bg-white text-neutral-500 border-neutral-200 hover:text-neutral-900"
                                }`}
                              >
                                <Palette size={14} />
                              </button>
                            )}
                            <Building
                              className="text-neutral-300 shrink-0"
                              size={20}
                            />
                          </div>
                        </div>

                        {isPrincipal && isColorOpen && (
                          <div className="mb-4 p-2.5 bg-neutral-50 border border-neutral-200 rounded space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] uppercase tracking-wider font-semibold text-neutral-500">
                                Warna Nama Proyek
                              </span>
                              <button
                                type="button"
                                onClick={() => setColorPickerProjectId(null)}
                                className="text-neutral-400 hover:text-neutral-800 cursor-pointer"
                              >
                                <X size={12} />
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {PROJECT_TITLE_COLORS.map((c) => (
                                <button
                                  key={c.hex}
                                  type="button"
                                  title={c.label}
                                  onClick={() =>
                                    void handleUpdateProjectColor(
                                      project.id,
                                      c.hex
                                    )
                                  }
                                  style={{ backgroundColor: c.hex }}
                                  className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                                    titleColor.toLowerCase() ===
                                    c.hex.toLowerCase()
                                      ? "border-neutral-900 scale-110"
                                      : "border-white shadow-sm"
                                  }`}
                                />
                              ))}
                              <label className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-wider bg-white border border-neutral-300 text-neutral-700 rounded cursor-pointer">
                                <span>Bebas</span>
                                <input
                                  type="color"
                                  value={titleColor}
                                  onChange={(e) =>
                                    void handleUpdateProjectColor(
                                      project.id,
                                      e.target.value
                                    )
                                  }
                                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                                />
                              </label>
                            </div>
                          </div>
                        )}

                        <p className="text-xs text-neutral-500 mb-4">
                          {project.desc}
                        </p>

                        <div className="mb-4 bg-neutral-50 px-3 py-2 border border-neutral-200 flex items-center gap-2">
                          <UserCheck
                            size={14}
                            className="text-neutral-700 shrink-0"
                          />
                          <span className="text-xs text-neutral-700">
                            Tim: {project.team}
                          </span>
                        </div>

                        <div className="mb-4">
                          <div className="flex justify-between text-xs text-neutral-600 mb-1">
                            <span>Status: {project.status}</span>
                            <span className="font-semibold">
                              {project.progress}%
                            </span>
                          </div>
                          <div className="w-full bg-neutral-200 h-1.5 overflow-hidden">
                            <div
                              className="bg-neutral-900 h-full transition-all duration-500"
                              style={{ width: `${project.progress}%` }}
                            ></div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-neutral-200 flex flex-wrap justify-between items-center gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setAssistanceProjectId(project.id)}
                            className="inline-flex items-center gap-2 bg-neutral-900 hover:bg-neutral-800 text-white px-3.5 py-2 text-[11px] uppercase tracking-wider font-medium transition-all cursor-pointer"
                          >
                            <MessageSquare size={14} />
                            Chat & Progres
                            {msgCount > 0 && (
                              <span className="bg-white text-neutral-900 text-[10px] font-bold px-1.5 py-0.5 rounded-sm">
                                {msgCount}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setWhiteboardProjectId(project.id)}
                            className="inline-flex items-center gap-1.5 border border-neutral-900 bg-white hover:bg-neutral-100 text-neutral-900 px-3 py-2 text-[11px] uppercase tracking-wider font-medium transition-all cursor-pointer"
                          >
                            <PenTool size={14} /> Whiteboard
                          </button>
                        </div>
                        <a
                          href={project.driveLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider font-medium text-neutral-700 hover:text-neutral-900 hover:underline"
                        >
                          Buka Drive <ExternalLink size={14} />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "manage" && isPrincipal && (
          <div className="space-y-8">
            <div className="bg-white p-6 border border-neutral-200">
              <h3 className="text-base font-semibold text-neutral-900 mb-4 flex items-center gap-2">
                <PlusCircle size={18} /> Tambah Proyek Desain Baru (Internal)
              </h3>
              <form onSubmit={(e) => handleAddProject(e)} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Nama Proyek
                    </label>
                    <input
                      type="text"
                      required
                      value={newProjName}
                      onChange={(e) => setNewProjName(e.target.value)}
                      placeholder="Contoh: Villa Mawar Pekanbaru"
                      style={{ color: newProjTitleColor }}
                      className="w-full px-4 py-2 border border-neutral-300 text-sm font-semibold focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Jenis Paket Desain (Checklist % Otomatis)
                    </label>
                    <select
                      value={newProjPackage}
                      onChange={(e) =>
                        setNewProjPackage(e.target.value as PackageId)
                      }
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900 bg-white"
                    >
                      {PACKAGE_OPTIONS.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.label} (Revisi {pkg.maxRevisions}x)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Tahap Awal (Kolom Kanban)
                    </label>
                    <select
                      value={newProjPhase}
                      onChange={(e) =>
                        setNewProjPhase(e.target.value as WorkflowPhaseId)
                      }
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900 bg-white"
                    >
                      {WORKFLOW_PHASES.map((ph) => (
                        <option key={ph.id} value={ph.id}>
                          {ph.step} — {ph.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-neutral-600 mb-1.5">
                    Warna Tulisan Nama Proyek
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {PROJECT_TITLE_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => setNewProjTitleColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                          newProjTitleColor.toLowerCase() ===
                          c.hex.toLowerCase()
                            ? "border-neutral-900 scale-110 ring-1 ring-neutral-400"
                            : "border-white shadow-sm"
                        }`}
                      />
                    ))}
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] bg-neutral-50 border border-neutral-300 text-neutral-700 rounded cursor-pointer">
                      <span>Warna Bebas</span>
                      <input
                        type="color"
                        value={newProjTitleColor}
                        onChange={(e) => setNewProjTitleColor(e.target.value)}
                        className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-neutral-600 mb-1.5">
                    Pilih Anggota Pemegang Proyek (Anggota lain otomatis Mode
                    Pantau)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {combinedTeamList.map((member) => {
                      const lower = member.email.toLowerCase();
                      const checked =
                        newProjAssignedEmails.indexOf(lower) !== -1;
                      return (
                        <label
                          key={member.email}
                          className={`flex items-center gap-2 px-3 py-2 border text-xs cursor-pointer ${
                            checked
                              ? "bg-neutral-900 text-white border-neutral-900"
                              : "bg-neutral-50 text-neutral-800 border-neutral-200 hover:bg-neutral-100"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleNewProjEmail(member.email)}
                            className="accent-emerald-500 cursor-pointer"
                          />
                          <span className="truncate">{member.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Link Folder Google Drive (Internal)
                  </label>
                  <input
                    type="url"
                    value={newProjDrive}
                    onChange={(e) => setNewProjDrive(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Deskripsi Singkat Proyek
                  </label>
                  <input
                    type="text"
                    value={newProjDesc}
                    onChange={(e) => setNewProjDesc(e.target.value)}
                    placeholder="Penyusunan konsep fasad dan layout..."
                    className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium transition-all flex items-center gap-2 cursor-pointer"
                >
                  <PlusCircle size={15} /> Tambahkan Proyek Internal
                </button>
              </form>
            </div>

            <div className="bg-white border border-neutral-200 p-6">
              <h3 className="text-base font-semibold text-neutral-900 mb-1">
                Update Cepat Fase, Progres, Warna & Status Proyek Aktif
              </h3>
              <p className="text-xs text-neutral-500 mb-4">
                Untuk mengatur jenis paket dan anggota pemegang proyek lama,
                buka{" "}
                <strong>Ruang Proyek → Chat & Progres → Paket & Tim</strong>.
              </p>
              <div className="space-y-4">
                {projectsList.map((project) => (
                  <ProjectUpdateCard
                    key={project.id}
                    project={project}
                    onUpdate={handleUpdateProject}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB TIM STUDIO (ADMIN): DAFTAR ANGGOTA + DETAIL + CHAT PRIBADI   */}
        {/* ================================================================ */}
        {activeTab === "admin" && (
          <div className="space-y-5">
            <div className="bg-white border border-neutral-200">
              <div className="p-6 border-b border-neutral-200 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                <div>
                  <h3 className="text-base font-semibold text-neutral-900">
                    Daftar Tim Studio & Status Kehadiran Hari Ini
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {isPrincipal
                      ? `Klik nama anggota untuk melihat riwayat absensi, progres pekerjaan personal, dan chat pribadi (${todayFormattedIndo}).`
                      : `Menampilkan foto profil, nama terbaru, proyek yang dipegang, serta status sedang bekerja / izin hari ini (${todayFormattedIndo}).`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    {
                      id: "all",
                      label: `Semua (${teamWithTodayStatus.length})`,
                    },
                    { id: "Hadir", label: `Bekerja (${workingCount})` },
                    { id: "Izin", label: `Izin (${leaveCount})` },
                    { id: "Selesai", label: `Selesai (${finishedCount})` },
                    {
                      id: "Belum Absen",
                      label: `Belum Absen (${notCheckedInCount})`,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTeamStatusFilter(tab.id as any)}
                      className={`px-3 py-1.5 text-[11px] border cursor-pointer transition-all ${
                        teamStatusFilter === tab.id
                          ? "bg-neutral-900 text-white border-neutral-900 font-medium"
                          : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-neutral-200">
                {filteredTeamStatusList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-neutral-400">
                    Tidak ada anggota dengan status "{teamStatusFilter}" hari
                    ini.
                  </div>
                ) : (
                  filteredTeamStatusList.map((staff) => {
                    const staffEmailKey = (staff.email || "").toLowerCase();
                    const privCount = privateChatCounts[staffEmailKey] || 0;
                    return (
                      <div
                        key={staff.email}
                        className="p-4 px-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 hover:bg-neutral-50"
                      >
                        <div
                          onClick={() => {
                            if (isPrincipal) {
                              setSelectedMemberDetail({
                                member: staff,
                                initialTab: "attendance",
                              });
                            }
                          }}
                          className={`flex items-center gap-3.5 min-w-0 ${
                            isPrincipal ? "cursor-pointer group" : ""
                          }`}
                        >
                          <UserAvatar
                            name={staff.name}
                            photoUrl={staff.photoUrl}
                            sizeClass="w-11 h-11 text-xs"
                          />
                          <div className="min-w-0">
                            <h4
                              className={`font-semibold text-sm text-neutral-900 truncate ${
                                isPrincipal ? "group-hover:underline" : ""
                              }`}
                            >
                              {staff.name}
                            </h4>
                            <p className="text-xs text-neutral-500 truncate">
                              {staff.email} • {staff.role}
                            </p>
                            {staff.todayStatus === "Izin" && (
                              <p className="text-xs text-rose-700 mt-1 bg-rose-50 px-2.5 py-1 border border-rose-200 inline-block">
                                <strong>Alasan Izin:</strong>{" "}
                                {staff.todayReason || "Tidak ada keterangan"}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {renderStatusBadge(staff.todayStatus)}
                          {staff.todayStatus === "Hadir" &&
                            staff.todayCheckIn && (
                              <span className="text-[11px] text-neutral-500">
                                Masuk {staff.todayCheckIn}
                              </span>
                            )}
                          {staff.todayStatus === "Selesai" &&
                            staff.todayCheckOut && (
                              <span className="text-[11px] text-neutral-500">
                                Pulang {staff.todayCheckOut}
                              </span>
                            )}
                          <span className="text-xs px-3 py-1 bg-neutral-100 text-neutral-800 border border-neutral-200">
                            {staff.project}
                          </span>
                          {isPrincipal && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMemberDetail({
                                    member: staff,
                                    initialTab: "attendance",
                                  })
                                }
                                className="px-3 py-1 text-[10px] uppercase tracking-wider border border-neutral-900 bg-white hover:bg-neutral-100 text-neutral-900 font-medium cursor-pointer"
                              >
                                Detail & Progres
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMemberDetail({
                                    member: staff,
                                    initialTab: "chat",
                                  })
                                }
                                className="px-3 py-1 text-[10px] uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Lock size={11} /> Chat Pribadi
                                {privCount > 0 && (
                                  <span className="bg-white text-neutral-900 text-[9px] font-bold px-1 rounded-sm">
                                    {privCount}
                                  </span>
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "reports" && (
          <div className="space-y-8">
            <div className="bg-white p-6 border border-neutral-200">
              <h3 className="text-base font-semibold text-neutral-900 mb-4 flex items-center gap-2">
                <PlusCircle size={18} /> Input Laporan Progres Desain Harian
              </h3>
              <form onSubmit={handleReportSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Nama Pembuat Laporan
                    </label>
                    <input
                      type="text"
                      required
                      value={reportName}
                      onChange={(e) => setReportName(e.target.value)}
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Pilih Proyek Studio
                    </label>
                    <select
                      value={reportProject}
                      onChange={(e) => setReportProject(e.target.value)}
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900 bg-white"
                    >
                      {projectsList.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Deskripsi Progres / Kendala Desain
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reportDesc}
                    onChange={(e) => setReportDesc(e.target.value)}
                    placeholder="Tuliskan detail pekerjaan gambar kerja (DED), revisi layout, atau progres visualisasi 3D..."
                    className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  ></textarea>
                </div>
                <button
                  type="submit"
                  disabled={reportSubmitting}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Send size={14} />{" "}
                  {reportSubmitting ? "Mengirim..." : "Kirim Laporan"}
                </button>
              </form>
            </div>

            <div className="bg-white border border-neutral-200">
              <div className="p-6 border-b border-neutral-200 flex justify-between items-center">
                <h3 className="text-base font-semibold text-neutral-900">
                  Riwayat Laporan Progres Masuk
                </h3>
              </div>
              <div className="divide-y divide-neutral-200">
                {reportsList.length === 0 ? (
                  <div className="p-8 text-center text-neutral-400 text-sm">
                    Belum ada laporan harian yang dikirim.
                  </div>
                ) : (
                  reportsList.map((rep) => (
                    <div key={rep.id} className="p-6">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-neutral-100 text-neutral-800">
                            {rep.project}
                          </span>
                          <h4 className="font-medium text-sm text-neutral-900 mt-2">
                            {rep.name}
                          </h4>
                        </div>
                        <span className="text-xs text-neutral-400">
                          {rep.date} • {rep.timestamp}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 mt-2 bg-neutral-50 p-3 border border-neutral-200 whitespace-pre-wrap">
                        {rep.description}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "staff_studio" && (
          <StaffStudioManager
            isPrincipal={isPrincipal}
            currentUser={currentUser}
            staffList={combinedTeamList}
            projectsList={projectsList}
          />
        )}

        {activeTab === "interns" && (
          <InternshipManager
            isPrincipal={isPrincipal}
            currentUser={currentUser}
            staffList={combinedTeamList}
            projectsList={projectsList}
          />
        )}
      </main>

      {/* MODAL EDIT PROFIL MANDIRI (GANTI NAMA & FOTO PROFIL) */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-300 w-full max-w-md p-6 space-y-5 shadow-2xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <div>
                <h4 className="text-sm font-semibold uppercase tracking-wider text-neutral-900">
                  Edit Profil & Foto
                </h4>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {currentUser?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveOwnProfile} className="space-y-5">
              {/* PRATINJAU & UPLOAD FOTO PROFIL */}
              <div className="flex flex-col items-center gap-3">
                <UserAvatar
                  name={editProfileName || currentUser?.email || "User"}
                  photoUrl={
                    editProfilePhoto ||
                    (currentUserProfile && currentUserProfile.authPhotoUrl) ||
                    (currentUser && currentUser.photoURL) ||
                    ""
                  }
                  sizeClass="w-24 h-24 text-xl"
                />

                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadAvatarFile}
                />

                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => avatarFileInputRef.current?.click()}
                    className="px-3.5 py-2 text-[11px] uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload size={13} /> Pilih Foto dari Perangkat
                  </button>
                  {editProfilePhoto && (
                    <button
                      type="button"
                      onClick={() => setEditProfilePhoto("")}
                      className="px-3 py-2 text-[11px] uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={12} /> Bawaan Email
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-neutral-400 text-center">
                  Jika dikosongkan, foto otomatis mengikuti foto bawaan email
                  (atau inisial nama jika belum ada foto email).
                </p>
              </div>

              {/* NAMA TAMPILAN MANDIRI */}
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Nama Tampilan
                </label>
                <input
                  type="text"
                  required
                  value={editProfileName}
                  onChange={(e) => setEditProfileName(e.target.value)}
                  placeholder="Masukkan nama lengkap atau nama panggilan"
                  className="w-full px-3.5 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 text-xs uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingProfile ? "Menyimpan..." : "Simpan Profil"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH PROYEK CEPAT DARI KOLOM KANBAN (KHUSUS PRINCIPAL) */}
      {quickAddPhaseModal && isPrincipal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-300 w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-neutral-400">
                  Tambah ke Kolom Kanban
                </span>
                <h4 className="text-sm font-semibold text-neutral-900">
                  {getWorkflowPhaseDef(quickAddPhaseModal).step}.{" "}
                  {getWorkflowPhaseDef(quickAddPhaseModal).title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddPhaseModal(null)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => handleAddProject(e, quickAddPhaseModal)}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Nama Proyek
                </label>
                <input
                  type="text"
                  required
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  placeholder="Contoh: Sanama+ Sudirman"
                  style={{ color: newProjTitleColor }}
                  className="w-full px-3.5 py-2 border border-neutral-300 text-sm font-semibold focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div>
                <label className="block text-xs text-neutral-600 mb-1.5">
                  Warna Tulisan Nama Proyek
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PROJECT_TITLE_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => setNewProjTitleColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                        newProjTitleColor.toLowerCase() === c.hex.toLowerCase()
                          ? "border-neutral-900 scale-110"
                          : "border-white shadow-sm"
                      }`}
                    />
                  ))}
                  <label className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-wider bg-neutral-50 border border-neutral-300 text-neutral-700 rounded cursor-pointer">
                    <span>Bebas</span>
                    <input
                      type="color"
                      value={newProjTitleColor}
                      onChange={(e) => setNewProjTitleColor(e.target.value)}
                      className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Jenis Paket Desain
                </label>
                <select
                  value={newProjPackage}
                  onChange={(e) =>
                    setNewProjPackage(e.target.value as PackageId)
                  }
                  className="w-full px-3.5 py-2 border border-neutral-300 text-sm bg-white focus:outline-none focus:border-neutral-900"
                >
                  {PACKAGE_OPTIONS.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.label} (Revisi {pkg.maxRevisions}x)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-neutral-600 mb-1.5">
                  Pemegang Proyek
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                  {combinedTeamList.map((member) => {
                    const lower = member.email.toLowerCase();
                    const checked = newProjAssignedEmails.indexOf(lower) !== -1;
                    return (
                      <label
                        key={member.email}
                        className={`flex items-center gap-2 px-2.5 py-1.5 border text-xs cursor-pointer ${
                          checked
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-neutral-50 text-neutral-800 border-neutral-200"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleNewProjEmail(member.email)}
                          className="accent-emerald-500 cursor-pointer"
                        />
                        <span className="truncate">{member.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Link Folder Google Drive
                </label>
                <input
                  type="url"
                  value={newProjDrive}
                  onChange={(e) => setNewProjDrive(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full px-3.5 py-2 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  type="text"
                  value={newProjDesc}
                  onChange={(e) => setNewProjDesc(e.target.value)}
                  placeholder="Renovasi interior & fasad..."
                  className="w-full px-3.5 py-2 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickAddPhaseModal(null)}
                  className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 text-white font-semibold cursor-pointer"
                >
                  Simpan Proyek
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL HUB PROYEK: CHAT WA (FOTO/VIDEO) + FASE & PROGRES PAKET OTOMATIS */}
      {activeAssistanceProject && (
        <ProjectHubModal
          project={activeAssistanceProject}
          currentUser={currentUser}
          senderName={reportName || currentUser?.email || "Anggota Studio"}
          isPrincipal={isPrincipal}
          teamList={combinedTeamList}
          onClose={() => setAssistanceProjectId(null)}
          onRefreshProjects={fetchProjects}
        />
      )}

      {/* MODAL WHITEBOARD KOLABORATIF PER PROYEK */}
      {activeWhiteboardProject && (
        <ProjectWhiteboard
          project={activeWhiteboardProject}
          currentUser={currentUser}
          senderName={reportName || currentUser?.email || "Anggota Studio"}
          isPrincipal={isPrincipal}
          onClose={() => setWhiteboardProjectId(null)}
        />
      )}

      {/* MODAL DETAIL PERSONAL STAFF / MAGANG (ABSENSI, PROGRES & CHAT PRIBADI) */}
      {selectedMemberDetail && (
        <MemberDetailModal
          member={selectedMemberDetail.member}
          currentUser={currentUser}
          senderName={reportName || currentUser?.email || "Anggota Studio"}
          isPrincipal={isPrincipal}
          projectsList={projectsList}
          initialTab={selectedMemberDetail.initialTab}
          onClose={() => setSelectedMemberDetail(null)}
          onOpenProject={(projId) => {
            setSelectedMemberDetail(null);
            setAssistanceProjectId(projId);
          }}
        />
      )}
      {/* FLOATING CHAT BUBBLE MELAYANG DI POJOK KANAN BAWAH (ALA INSTAGRAM) */}
      <FloatingChatDock
        currentUserId={currentEmailLower}
        members={
          isPrincipal
            ? combinedTeamList
                .filter((m) => {
                  const em = (m.email || "").toLowerCase();
                  return (
                    em !== "" &&
                    em !== "askstudio2sisi@gmail.com" &&
                    em !== "miswandi.lubis2@gmail.com"
                  );
                })
                .map((m) => {
                  const em = (m.email || "").toLowerCase();
                  const thread = privateChatsMap[em] || [];
                  return {
                    id: em,
                    name: m.name,
                    role: m.role,
                    avatar: m.photoUrl,
                    unreadCount: privateChatCounts[em] || 0,
                    lastMessage:
                      thread.length > 0 ? thread[thread.length - 1].text : "",
                  };
                })
            : [
                {
                  id: "principal",
                  name: "Ar. M. Iswandi, ST., IAI.",
                  role: "Principal Architect",
                  avatar:
                    (userProfilesMap["miswandi.lubis2@gmail.com"] &&
                      userProfilesMap["miswandi.lubis2@gmail.com"].photoUrl) ||
                    (userProfilesMap["askstudio2sisi@gmail.com"] &&
                      userProfilesMap["askstudio2sisi@gmail.com"].photoUrl) ||
                    studioLogoUrl,
                  unreadCount: privateChatCounts[currentEmailLower] || 0,
                  lastMessage:
                    (privateChatsMap[currentEmailLower] || []).length > 0
                      ? (privateChatsMap[currentEmailLower] || [])[
                          (privateChatsMap[currentEmailLower] || []).length - 1
                        ].text
                      : "Chat pribadi dengan Principal",
                },
              ]
        }
        isOpen={chatDockOpen}
        onToggleOpen={setChatDockOpen}
        activeMember={activeChatMember}
        onSelectMember={(member) => {
          setActiveChatMember(member);
          if (member) {
            markChatThreadAsRead(isPrincipal ? member.id : currentEmailLower);
          }
        }}
        messages={
          activeChatMember
            ? privateChatsMap[
                isPrincipal
                  ? activeChatMember.id.toLowerCase()
                  : currentEmailLower
              ] || []
            : []
        }
        onSendMessage={handleSendFloatingChat}
      />
      <StudioMusicPlayer currentView={currentView} />
    </div>
  );
}

function ProjectUpdateCard({
  project,
  onUpdate,
}: {
  project: any;
  onUpdate: any;
}) {
  const [phase, setPhase] = useState<WorkflowPhaseId>(
    inferWorkflowPhase(project)
  );
  const [status, setStatus] = useState(project.status);
  const [progress, setProgress] = useState(project.progress);
  const [titleColor, setTitleColor] = useState(project.titleColor || "#171717");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onUpdate(project.id, progress, status, phase, titleColor);
    setSaving(false);
  };

  return (
    <div className="p-4 border border-neutral-200 bg-neutral-50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div className="w-full md:w-1/4 space-y-2">
        <div>
          <h4 style={{ color: titleColor }} className="font-semibold text-sm">
            {project.name}
          </h4>
          <p className="text-xs text-neutral-500">
            {project.packageLabel || project.category}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {PROJECT_TITLE_COLORS.slice(0, 6).map((c) => (
            <button
              key={c.hex}
              type="button"
              title={c.label}
              onClick={() => setTitleColor(c.hex)}
              style={{ backgroundColor: c.hex }}
              className={`w-4 h-4 rounded-full cursor-pointer border ${
                titleColor.toLowerCase() === c.hex.toLowerCase()
                  ? "border-neutral-900 scale-115"
                  : "border-white"
              }`}
            />
          ))}
          <input
            type="color"
            title="Pilih warna bebas"
            value={titleColor}
            onChange={(e) => setTitleColor(e.target.value)}
            className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer"
          />
        </div>
      </div>
      <div className="w-full md:w-2/4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] uppercase tracking-wider text-neutral-500 mb-1">
            Fase Kanban
          </label>
          <select
            value={phase}
            onChange={(e) => setPhase(e.target.value as WorkflowPhaseId)}
            className="w-full px-2.5 py-1.5 bg-white border border-neutral-300 text-xs text-neutral-900"
          >
            {WORKFLOW_PHASES.map((ph) => (
              <option key={ph.id} value={ph.id}>
                {ph.step} — {ph.shortTitle}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] uppercase tracking-wider text-neutral-500 mb-1">
            Status Tahap
          </label>
          <input
            type="text"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-neutral-300 text-xs text-neutral-900"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[10px] uppercase tracking-wider text-neutral-500">
            Progres ({progress}%)
          </label>
          <input
            type="range"
            min="0"
            max="100"
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            className="w-full accent-neutral-900 cursor-pointer"
          />
        </div>
      </div>
      <div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-2 text-xs uppercase tracking-wider font-medium flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
        >
          <Save size={14} /> {saving ? "Menyimpan..." : "Simpan"}
        </button>
      </div>
    </div>
  );
}
