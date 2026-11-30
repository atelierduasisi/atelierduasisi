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
  LogIn,
  LogOut,
  ShieldCheck,
  Lock,
  Mail,
  Phone,
  MapPin,
  Globe,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  GripVertical,
  ArrowUpRight,
  MessageSquare,
  PenTool,
  Trash2,
  Link2,
  X,
} from "lucide-react";
import { db } from "./firebase";
import InternshipManager from "./InternshipManager";
import StaffStudioManager from "./StaffStudioManager";
import ProjectWhiteboard from "./ProjectWhiteboard";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  doc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  deleteDoc,
} from "firebase/firestore";

const auth = getAuth();

export default function App() {
  useEffect(() => {
    document.title = "Atelier Duasisi — Architecture & Interior Design Studio";
  }, []);

  const [currentView, setCurrentView] = useState<
    "landing" | "login" | "portal"
  >("landing");
  const [landingTab, setLandingTab] = useState<
    "home" | "about" | "portfolio" | "competition" | "contact"
  >("home");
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
  const [attendanceStatus, setAttendanceStatus] = useState<
    "Belum Absen" | "Hadir" | "Selesai"
  >("Belum Absen");
  const [attendanceDocId, setAttendanceDocId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
  // STATE UNTUK ASISTENSI & WHITEBOARD PER PROYEK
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

  const studioLogoUrl =
    "https://lh3.googleusercontent.com/d/1vvDEhKNalvn0WCR1JI_FBV3C2FjdnQvF";
  const headerLogoUrl =
    "https://lh3.googleusercontent.com/d/1WjLwdz_iVip-E7usGaZrrOkPkxMkAmKh";

  // Koleksi Foto Asli Aksén Coffee (7 Foto)
  const aksenPhotos = [
    "https://lh3.googleusercontent.com/d/1_gPK7dqfht2VeTRqCyTL-SvL60TfwtzG",
    "https://lh3.googleusercontent.com/d/1lGZjxAR42fHw2lOPF23Xlstkhg6yNQrE",
    "https://lh3.googleusercontent.com/d/1AhCha2Yokhcw_RYmNdu0FbRPB6FrP2Ey",
    "https://lh3.googleusercontent.com/d/1bQtdkkngNx_Pp8cR6kM3WctJ0S-hr1T1",
    "https://lh3.googleusercontent.com/d/1hGgsjQ2Gqgrd0pSirnjqRn_s1-VqZcHP",
    "https://lh3.googleusercontent.com/d/10DMTkXoBSdo60Gdpeur5WphuwJAwj8dI",
    "https://lh3.googleusercontent.com/d/1yxYUGNFwWCwMxFLApEm5cHWtPf94RpQB",
  ];

  // Koleksi Foto Asli Aksén Coffee Backyard (9 Foto)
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

  // Koleksi Foto Asli Sanama+ Batam (6 Foto)
  const sanamaBatamPhotos = [
    "https://lh3.googleusercontent.com/d/1LJxQe96gcUni2smPriqkqATfpyF7q4ki",
    "https://lh3.googleusercontent.com/d/1bCPvpMbVOGxBBNA-XnfwjkHIJQui7y98",
    "https://lh3.googleusercontent.com/d/1JGmzmYfaNwjEIWki67dgaKd3B2MvtWaD",
    "https://lh3.googleusercontent.com/d/1fX2zStx7OyoQWSjXICAQ7GaHkT9AsGvH",
    "https://lh3.googleusercontent.com/d/1F0PiyeamRRdXgMmMD16YsBjOiirIwPNn",
    "https://lh3.googleusercontent.com/d/1cD9kfEVp7C2UGlM8i1PEVv7uBC7wxb07",
  ];

  // Gabungan Slide Utama untuk Beranda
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

  // Durasi slide 8.5 detik agar detail foto bisa dilihat lebih lama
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

  // Daftar Proyek Portofolio Bawaan (Default)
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

  // LOGIKA CMS: Jika ada karya di Firebase, pakai itu. Jika kosong, pakai bawaan.
  const displayPortfolio =
    publicPortfolio.length > 0 ? publicPortfolio : allPortfolioProjects;

  const filteredPortfolio =
    portfolioSubCategory === "all"
      ? displayPortfolio
      : displayPortfolio.filter((p) => p.category === portfolioSubCategory);

  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);

  const [newProjName, setNewProjName] = useState("");
  const [newProjCategory, setNewProjCategory] = useState(
    "Desain Arsitektur & Interior"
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
      project: "Sanama+ Batam",
      email: "ameliafebrilla0217@gmail.com",
    },
    {
      id: 8,
      name: "Alifia Zafira",
      role: "Magang Interior",
      project: "Sanama+ Batam",
      email: "alifiazafira53@gmail.com",
    },
  ];

  // ============================================================================
  // SINKRONISASI DATA STAFF STUDIO DARI FIRESTORE (UNTUK TIM STUDIO & DASHBOARD)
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
        activeTab === "projects")
    ) {
      fetchFirestoreStaff();
    }
  }, [currentUser, activeTab]);

  // Gabungkan staff aktif dari Firestore + staff bawaan tanpa duplikat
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

  const combinedTeamList = [
    ...activeFirestoreStaff,
    ...staffList.filter(
      (s) => firestoreEmails.indexOf(s.email.toLowerCase()) === -1
    ),
  ];

  // Perbarui nama tampilan otomatis jika user login terdaftar di Firestore studio_staff
  useEffect(() => {
    if (!currentUser || isPrincipal) return;
    const email = currentUser.email ? currentUser.email.toLowerCase() : "";
    const matchedDb = activeFirestoreStaff.find((s) => s.email === email);
    if (matchedDb) {
      setReportName(matchedDb.name);
    }
  }, [currentUser, isPrincipal, firestoreStaff]);

  // ============================================================================
  // HITUNG JUMLAH PESAN ASISTENSI PER PROYEK (REAL-TIME)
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
        console.error("Gagal memuat ringkasan asistensi:", error);
      }
    );
    return () => unsub();
  }, [currentUser]);

  // ============================================================================
  // FUNGSI MEMUAT DATA WEB PUBLIK DARI FIREBASE (TERURUT SESUAI SUSUNAN)
  // ============================================================================
  useEffect(() => {
    fetchPublicPortfolio();
  }, []);

  const fetchPublicPortfolio = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "public_portfolio"));
      const list: any[] = [];
      querySnapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() });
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

  // ============================================================================
  // FUNGSI CEK ABSEN HARI INI SAAT BARU LOGIN (ANTI-ERROR DATE FORMAT)
  // ============================================================================
  useEffect(() => {
    const checkTodayAttendance = async () => {
      if (!currentUser) return;
      try {
        const d = new Date();
        const m = d.getMonth() + 1;
        const day = d.getDate();
        const todayStr = `${d.getFullYear()}-${m < 10 ? "0" + m : m}-${
          day < 10 ? "0" + day : day
        }`;

        const email = currentUser.email;
        const q = query(collection(db, "attendance"));
        const querySnapshot = await getDocs(q);

        let foundStatus = "Belum Absen";
        let foundDocId = null;

        querySnapshot.forEach((doc) => {
          const data = doc.data();
          if (data.email === email && data.date === todayStr) {
            foundStatus = data.status;
            foundDocId = doc.id;
          }
        });

        setAttendanceStatus(foundStatus as any);
        setAttendanceDocId(foundDocId);
      } catch (error) {
        console.error("Gagal mengecek absensi harian:", error);
      }
    };

    checkTodayAttendance();
  }, [currentUser]);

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
          setReportName("Ar. M. Iswandi, ST., IAI. (Principal)");
        } else {
          setIsPrincipal(false);
          const matched = staffList.find((i) => i.email === email);
          setReportName(matched ? matched.name : email);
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
            category: "Commercial & Outdoor Space",
            status: "Selesai (Desain)",
            progress: 100,
            team: "Tim Studio Utama",
            driveLink: "https://drive.google.com/",
            desc: "Perancangan dan tata letak area komersial luar ruang (outdoor).",
          },
          {
            name: "KH House",
            category: "Desain Arsitektur & Interior",
            status: "Pengembangan DED",
            progress: 55,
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
    newStatus: string
  ) => {
    try {
      const projectRef = doc(db, "projects", id);
      await updateDoc(projectRef, {
        progress: Number(newProgress),
        status: newStatus,
      });
      alert("Progres proyek berhasil di-update secara real-time!");
      fetchProjects();
    } catch (error) {
      console.error("Gagal update proyek:", error);
    }
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) {
      alert("Nama proyek wajib diisi!");
      return;
    }
    try {
      await addDoc(collection(db, "projects"), {
        name: newProjName,
        category: newProjCategory,
        status: "Tahap Awal",
        progress: 10,
        team: "Tim Studio Utama",
        driveLink: newProjDrive || "https://drive.google.com",
        desc: newProjDesc || "Proyek baru studio Atelier Duasisi.",
      });
      alert("Proyek baru berhasil ditambahkan!");
      setNewProjName("");
      setNewProjDesc("");
      setNewProjDrive("");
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
      querySnapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() });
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
  // FUNGSI CMS WEB PUBLIK (TAMBAH, EDIT, GESER SUSUNAN, IMPOR & HAPUS KARYA)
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
  // FUNGSI ABSEN CHECK-IN DAN CHECK-OUT (ANTI-ERROR DATE FORMAT)
  // ============================================================================
  const handleClockIn = async () => {
    try {
      setLoading(true);

      const d = new Date();
      const m = d.getMonth() + 1;
      const day = d.getDate();
      const todayStr = `${d.getFullYear()}-${m < 10 ? "0" + m : m}-${
        day < 10 ? "0" + day : day
      }`;

      const docRef = await addDoc(collection(db, "attendance"), {
        name: isPrincipal
          ? "Ar. M. Iswandi, ST., IAI. (Principal)"
          : reportName || currentUser?.email,
        email: currentUser?.email,
        status: "Hadir",
        date: todayStr,
        timestamp: d.toLocaleString("id-ID"),
        createdAt: serverTimestamp(),
      });
      setAttendanceDocId(docRef.id);
      setAttendanceStatus("Hadir");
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
      const absensiRef = doc(db, "attendance", attendanceDocId);
      await updateDoc(absensiRef, {
        status: "Selesai",
        checkOutTime: new Date().toLocaleString("id-ID"),
      });
      setAttendanceStatus("Selesai");
      alert("Absen Pulang berhasil dicatat! Selamat beristirahat.");
    } catch (error) {
      console.error("Gagal check-out:", error);
    } finally {
      setLoading(false);
    }
  };

  // Proyek aktif untuk modal Asistensi & Whiteboard
  const activeAssistanceProject = assistanceProjectId
    ? projectsList.find((p) => p.id === assistanceProjectId) || null
    : null;

  const activeWhiteboardProject = whiteboardProjectId
    ? projectsList.find((p) => p.id === whiteboardProjectId) || null
    : null;

  // ============================================================================
  // 1. TAMPILAN LANDING PAGE PUBLIK
  // ============================================================================
  if (currentView === "landing") {
    return (
      <div
        className="min-h-screen bg-white font-sans text-neutral-900 flex flex-col justify-between select-none"
        onContextMenu={(e) => e.preventDefault()}
      >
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

          <nav className="hidden md:flex items-center gap-10">
            {[
              { id: "home", label: "Index" },
              { id: "about", label: "Studio" },
              { id: "portfolio", label: "Works" },
              { id: "competition", label: "Competitions" },
              { id: "contact", label: "Contact" },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setLandingTab(item.id as any)}
                className={`text-[11px] uppercase tracking-[0.22em] transition-all cursor-pointer pb-1 ${
                  landingTab === item.id
                    ? "text-neutral-900 font-semibold border-b border-neutral-900"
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

        <div className="flex md:hidden justify-around border-b border-neutral-200 py-3 bg-neutral-50 px-2 overflow-x-auto">
          {[
            { id: "home", label: "Index" },
            { id: "about", label: "Studio" },
            { id: "portfolio", label: "Works" },
            { id: "competition", label: "Competitions" },
            { id: "contact", label: "Contact" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setLandingTab(item.id as any)}
              className={`text-[10px] uppercase tracking-[0.18em] px-2 py-1 ${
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
                    <div className="pt-4">
                      <button
                        onClick={() => setLandingTab("about")}
                        className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-neutral-900 font-medium border-b border-neutral-900 pb-1 hover:opacity-60 transition-opacity cursor-pointer"
                      >
                        Read Studio Profile <ArrowUpRight size={14} />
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
              <div className="border-b border-neutral-200 pb-8">
                <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-400 block mb-2">
                  Inquiries & Collaboration
                </span>
                <h2 className="text-3xl md:text-4xl font-light text-neutral-900 tracking-wide">
                  Contact Studio
                </h2>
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
      </div>
    );
  }

  // ============================================================================
  // 3. TAMPILAN PORTAL KERJA INTERNAL (SETELAH LOGIN)
  // ============================================================================
  return (
    <div className="flex flex-col md:flex-row h-screen bg-neutral-50 font-sans text-neutral-900 overflow-hidden">
      {/* NAVIGASI MOBILE (Di Tampilan HP) */}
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

      {/* NAVIGASI DESKTOP / LAPTOP */}
      <aside className="w-64 bg-neutral-900 text-neutral-300 flex flex-col justify-between hidden md:flex">
        <div className="p-6">
          <div className="mb-10 flex items-center gap-3">
            <img
              src={studioLogoUrl}
              alt="Logo Studio"
              className="w-9 h-9 rounded-full object-cover bg-white"
            />
            <div>
              <h1 className="text-xs font-bold text-white tracking-[0.2em]">
                ATELIER DUASISI
              </h1>
              <p className="text-[10px] text-neutral-400">
                {isPrincipal ? "Principal Access" : "Staff / Intern Access"}
              </p>
            </div>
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

        <div className="p-6 border-t border-neutral-800 space-y-4">
          <div className="overflow-hidden">
            <p className="text-xs font-medium text-white truncate">
              {currentUser?.email}
            </p>
            <p className="text-[10px] text-neutral-500">
              {isPrincipal ? "Principal Architect" : "Studio Staff / Intern"}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full border border-neutral-700 hover:border-rose-500 text-neutral-400 hover:text-rose-400 py-2 text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-6 md:p-8">
        <header className="flex justify-between items-center mb-8 pb-4 border-b border-neutral-200">
          <div>
            <img
              src={headerLogoUrl}
              alt="Atelier Duasisi"
              className="h-8 object-contain pointer-events-none"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setCurrentView("landing")}
              className="bg-white hover:bg-neutral-100 text-neutral-900 px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 transition-all cursor-pointer"
            >
              Public Website ↗
            </button>
          </div>
        </header>

        {activeTab === "dashboard" && (
          <div className="space-y-6">
            <div className="bg-white p-6 border border-neutral-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h3 className="text-base font-semibold text-neutral-900">
                  Absensi Kehadiran Harian
                </h3>
                <p className="text-xs text-neutral-500 mt-1">
                  Akun:{" "}
                  <span className="font-medium text-neutral-900">
                    {currentUser?.email}
                  </span>
                </p>
                <p className="text-xs font-medium text-emerald-700 mt-2">
                  Status:{" "}
                  {attendanceStatus === "Hadir"
                    ? "Hadir (Sedang Bekerja)"
                    : attendanceStatus}
                </p>
              </div>
              <div className="flex items-center w-full md:w-auto">
                {attendanceStatus === "Belum Absen" && (
                  <button
                    onClick={handleClockIn}
                    disabled={loading}
                    className="w-full md:w-auto bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium transition-all flex justify-center items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Clock size={16} />{" "}
                    {loading ? "Menyimpan..." : "Check-In Absen"}
                  </button>
                )}
                {attendanceStatus === "Hadir" && (
                  <button
                    onClick={handleClockOut}
                    disabled={loading}
                    className="w-full md:w-auto bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium transition-all flex justify-center items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <LogOut size={16} />{" "}
                    {loading ? "Menyimpan..." : "Check-Out Pulang"}
                  </button>
                )}
                {attendanceStatus === "Selesai" && (
                  <span className="w-full md:w-auto px-5 py-2.5 text-xs uppercase tracking-wider font-medium text-neutral-500 bg-neutral-100 border border-neutral-200 flex justify-center items-center gap-2">
                    <CheckCircle2 size={16} /> Shift Selesai
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 border border-neutral-200">
                <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                  Proyek Desain Aktif
                </span>
                <p className="text-3xl font-light text-neutral-900 mt-2">
                  {projectsList.length}
                </p>
              </div>
              <div className="bg-white p-6 border border-neutral-200">
                <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                  Total Tim Studio
                </span>
                <p className="text-3xl font-light text-neutral-900 mt-2">
                  {combinedTeamList.length} Orang
                </p>
              </div>
              <div className="bg-white p-6 border border-neutral-200">
                <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                  Status Akses
                </span>
                <p className="text-sm font-semibold text-neutral-900 mt-3 flex items-center gap-1.5">
                  <ShieldCheck size={16} />{" "}
                  {isPrincipal
                    ? "Full Admin (Principal)"
                    : "Staff / Intern Verified"}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB CMS - HANYA BISA DIAKSES OLEH PRINCIPAL */}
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
                    Link Foto Galeri Lengkap (Pisahkan dengan tanda koma —
                    tambah atau hapus link foto di sini)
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

        {activeTab === "projects" && (
          <div className="space-y-6">
            <div className="bg-white border border-neutral-200 p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <div>
                <h3 className="text-base font-semibold text-neutral-900">
                  Ruang Proyek, Asistensi & Whiteboard
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Pantau progres, tahapan desain, buka kolom Asistensi & Chat,
                  atau Whiteboard kolaboratif pada masing-masing proyek.
                </p>
              </div>
              <span className="text-[11px] uppercase tracking-wider px-3 py-1 bg-neutral-100 border border-neutral-200 text-neutral-700">
                {projectsList.length} Proyek Aktif
              </span>
            </div>

            {projectsLoading ? (
              <div className="text-center py-12 text-neutral-400 text-sm">
                Memuat data proyek...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {projectsList.map((project) => {
                  const msgCount = assistanceCounts[project.id] || 0;
                  return (
                    <div
                      key={project.id}
                      className="bg-white p-6 border border-neutral-200 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-neutral-400">
                              {project.category}
                            </span>
                            <h3 className="text-lg font-medium text-neutral-900 mt-1">
                              {project.name}
                            </h3>
                          </div>
                          <Building className="text-neutral-300" size={20} />
                        </div>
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
                            <span>Tahap: {project.status}</span>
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
                            Asistensi & Chat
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
              <form onSubmit={handleAddProject} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-600 mb-1">
                      Kategori Layanan
                    </label>
                    <select
                      value={newProjCategory}
                      onChange={(e) => setNewProjCategory(e.target.value)}
                      className="w-full px-4 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900 bg-white"
                    >
                      <option value="Desain Arsitektur & Interior">
                        Desain Arsitektur & Interior
                      </option>
                      <option value="Desain Renovasi Arsitektur & Interior">
                        Desain Renovasi
                      </option>
                      <option value="Desain Interior & Millwork">
                        Desain Interior & Millwork
                      </option>
                      <option value="Konsep Arsitektur & Komersial">
                        Konsep Arsitektur & Komersial
                      </option>
                    </select>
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
              <h3 className="text-base font-semibold text-neutral-900 mb-4">
                Update Progres & Status Proyek Aktif
              </h3>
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

        {activeTab === "admin" && (
          <div className="bg-white border border-neutral-200">
            <div className="p-6 border-b border-neutral-200 flex justify-between items-center">
              <div>
                <h3 className="text-base font-semibold text-neutral-900">
                  Daftar Tim Studio Atelier Duasisi
                </h3>
                <p className="text-xs text-neutral-500">
                  Karyawan dan tim magang aktif (otomatis tersinkron dengan
                  Staff Studio)
                </p>
              </div>
              <span className="text-xs font-medium px-3 py-1 bg-neutral-100 text-neutral-800">
                Total: {combinedTeamList.length} Orang
              </span>
            </div>
            <div className="divide-y divide-neutral-200">
              {combinedTeamList.map((staff) => (
                <div
                  key={staff.id}
                  className="p-4 px-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 hover:bg-neutral-50"
                >
                  <div>
                    <h4 className="font-medium text-sm text-neutral-900">
                      {staff.name}
                    </h4>
                    <p className="text-xs text-neutral-500">
                      {staff.email} • {staff.role}
                    </p>
                  </div>
                  <span className="text-xs px-3 py-1 bg-neutral-100 text-neutral-800 border border-neutral-200">
                    {staff.project}
                  </span>
                </div>
              ))}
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
                      <p className="text-xs text-neutral-600 mt-2 bg-neutral-50 p-3 border border-neutral-200">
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
            staffList={staffList}
            projectsList={projectsList}
          />
        )}

        {activeTab === "interns" && (
          <InternshipManager
            isPrincipal={isPrincipal}
            currentUser={currentUser}
            staffList={staffList}
            projectsList={projectsList}
          />
        )}
      </main>

      {/* MODAL ASISTENSI & CHAT PER PROYEK */}
      {activeAssistanceProject && (
        <ProjectAssistanceModal
          project={activeAssistanceProject}
          currentUser={currentUser}
          senderName={reportName || currentUser?.email || "Anggota Studio"}
          isPrincipal={isPrincipal}
          onClose={() => setAssistanceProjectId(null)}
          onUpdateProject={handleUpdateProject}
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
    </div>
  );
}

// ============================================================================
// KOMPONEN MODAL ASISTENSI & CHAT REAL-TIME PER PROYEK
// ============================================================================
function ProjectAssistanceModal({
  project,
  currentUser,
  senderName,
  isPrincipal,
  onClose,
  onUpdateProject,
}: {
  project: any;
  currentUser: any;
  senderName: string;
  isPrincipal: boolean;
  onClose: () => void;
  onUpdateProject: (
    id: string,
    progress: number,
    status: string
  ) => Promise<void>;
}) {
  const [messages, setMessages] = useState<any[]>([]);
  const [loadingChat, setLoadingChat] = useState(true);
  const [messageText, setMessageText] = useState("");
  const [stageTag, setStageTag] = useState("Progress");
  const [attachLink, setAttachLink] = useState("");
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [sending, setSending] = useState(false);

  // Quick update tahap & progres khusus Principal di dalam ruang asistensi
  const [showQuickUpdate, setShowQuickUpdate] = useState(false);
  const [editStatus, setEditStatus] = useState(project.status || "");
  const [editProgress, setEditProgress] = useState(project.progress || 0);
  const [savingStage, setSavingStage] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setEditStatus(project.status || "");
    setEditProgress(project.progress || 0);
  }, [project.status, project.progress]);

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
      (error) => {
        console.error("Gagal memuat chat asistensi:", error);
        setLoadingChat(false);
      }
    );
    return () => unsub();
  }, [project.id]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) return;
    try {
      setSending(true);
      const now = new Date();
      await addDoc(collection(db, "project_assistance"), {
        projectId: project.id,
        projectName: project.name,
        senderEmail: (currentUser?.email || "").toLowerCase(),
        senderName,
        senderRole: isPrincipal ? "Principal" : "Tim Studio",
        stageTag,
        text: messageText.trim(),
        link: attachLink.trim(),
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
      setAttachLink("");
      setShowLinkInput(false);
    } catch (error) {
      console.error("Gagal mengirim pesan asistensi:", error);
      alert("Gagal mengirim pesan asistensi. Coba lagi.");
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!window.confirm("Hapus catatan asistensi ini?")) return;
    try {
      await deleteDoc(doc(db, "project_assistance", msgId));
    } catch (error) {
      console.error("Gagal menghapus pesan:", error);
    }
  };

  const handleQuickSaveStage = async () => {
    try {
      setSavingStage(true);
      await onUpdateProject(project.id, editProgress, editStatus);
      setShowQuickUpdate(false);
    } finally {
      setSavingStage(false);
    }
  };

  const tagStyle = (tag: string) => {
    if (tag === "Revisi") return "bg-rose-100 text-rose-800 border-rose-200";
    if (tag === "ACC / Final")
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    if (tag === "DED / Gambar Kerja")
      return "bg-amber-100 text-amber-800 border-amber-200";
    if (tag === "3D Visual") return "bg-sky-100 text-sky-800 border-sky-200";
    return "bg-neutral-200 text-neutral-800 border-neutral-300";
  };

  const myEmail = (currentUser?.email || "").toLowerCase();

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 md:p-6">
      <div className="bg-white border border-neutral-300 w-full max-w-3xl h-[90vh] flex flex-col shadow-xl">
        {/* HEADER MODAL & INFO TAHAP PROYEK */}
        <div className="p-5 border-b border-neutral-200 bg-neutral-50 space-y-3 shrink-0">
          <div className="flex justify-between items-start gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                Ruang Asistensi Proyek • {project.category}
              </span>
              <h3 className="text-lg font-semibold text-neutral-900 mt-0.5">
                {project.name}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Tim: {project.team}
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

          {/* BAR TAHAP & PROGRES YANG TERLIHAT SEMUA ANGGOTA */}
          <div className="bg-white border border-neutral-200 p-3 space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
              <span className="text-neutral-700">
                Tahap Saat Ini:{" "}
                <strong className="text-neutral-900">{project.status}</strong>
              </span>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-neutral-900">
                  {project.progress}%
                </span>
                {isPrincipal && (
                  <button
                    type="button"
                    onClick={() => setShowQuickUpdate(!showQuickUpdate)}
                    className="text-[10px] uppercase tracking-wider text-neutral-600 hover:text-neutral-900 underline cursor-pointer"
                  >
                    {showQuickUpdate ? "Tutup Edit" : "Update Tahap"}
                  </button>
                )}
              </div>
            </div>
            <div className="w-full bg-neutral-200 h-1.5 overflow-hidden">
              <div
                className="bg-neutral-900 h-full transition-all duration-500"
                style={{ width: `${project.progress}%` }}
              />
            </div>

            {isPrincipal && showQuickUpdate && (
              <div className="pt-3 mt-2 border-t border-neutral-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] uppercase tracking-wider text-neutral-500 mb-1">
                    Status Tahap
                  </label>
                  <input
                    type="text"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-neutral-300 text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[10px] uppercase tracking-wider text-neutral-500 mb-1">
                    Progres ({editProgress}%)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={editProgress}
                    onChange={(e) => setEditProgress(Number(e.target.value))}
                    className="w-full accent-neutral-900 cursor-pointer"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleQuickSaveStage}
                    disabled={savingStage}
                    className="w-full bg-neutral-900 hover:bg-neutral-800 text-white px-3 py-1.5 text-[10px] uppercase tracking-wider cursor-pointer disabled:opacity-50"
                  >
                    {savingStage ? "Menyimpan..." : "Simpan"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DAFTAR CHAT ASISTENSI */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-neutral-100/60">
          {loadingChat ? (
            <div className="text-center py-12 text-xs text-neutral-400">
              Memuat riwayat asistensi...
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-14 text-xs text-neutral-400 space-y-1">
              <MessageSquare
                size={24}
                className="mx-auto text-neutral-300 mb-2"
              />
              <p>Belum ada catatan asistensi pada proyek ini.</p>
              <p>
                Mulai tulis progres, pertanyaan revisi, atau arahan desain di
                bawah.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderEmail === myEmail;
              const isMsgPrincipal = msg.senderRole === "Principal";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isMine ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] border p-3.5 space-y-2 ${
                      isMine
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-900 border-neutral-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{msg.senderName}</span>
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
                          msg.stageTag || "Progress"
                        )}`}
                      >
                        {msg.stageTag || "Progress"}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>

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
                        <Link2 size={12} className="shrink-0" /> Buka Lampiran /
                        Referensi
                      </a>
                    )}

                    <div
                      className={`flex items-center justify-between gap-4 pt-1 text-[10px] ${
                        isMine ? "text-neutral-400" : "text-neutral-400"
                      }`}
                    >
                      <span>
                        {msg.dateStr} • {msg.timeStr}
                      </span>
                      {(isMine || isPrincipal) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          title="Hapus pesan"
                          className={`hover:text-rose-500 cursor-pointer ${
                            isMine ? "text-neutral-400" : "text-neutral-400"
                          }`}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={chatEndRef} />
        </div>

        {/* FORM KIRIM PESAN ASISTENSI */}
        <form
          onSubmit={handleSendMessage}
          className="p-4 border-t border-neutral-200 bg-white space-y-2.5 shrink-0"
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={stageTag}
              onChange={(e) => setStageTag(e.target.value)}
              className="px-2.5 py-1.5 border border-neutral-300 text-xs bg-neutral-50 focus:outline-none focus:border-neutral-900"
            >
              <option value="Progress">Label: Progress</option>
              <option value="Konsep">Label: Konsep</option>
              <option value="DED / Gambar Kerja">
                Label: DED / Gambar Kerja
              </option>
              <option value="3D Visual">Label: 3D Visual</option>
              <option value="Revisi">Label: Revisi</option>
              <option value="ACC / Final">Label: ACC / Final</option>
            </select>
            <button
              type="button"
              onClick={() => setShowLinkInput(!showLinkInput)}
              className={`px-2.5 py-1.5 border text-xs inline-flex items-center gap-1 cursor-pointer ${
                showLinkInput || attachLink
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
              }`}
            >
              <Link2 size={13} />{" "}
              {attachLink ? "Link Terlampir" : "Lampirkan Link Drive / Foto"}
            </button>
          </div>

          {showLinkInput && (
            <input
              type="url"
              value={attachLink}
              onChange={(e) => setAttachLink(e.target.value)}
              placeholder="Tempel link gambar / folder Drive (https://...)"
              className="w-full px-3 py-2 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
            />
          )}

          <div className="flex gap-2">
            <textarea
              rows={2}
              required
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e as any);
                }
              }}
              placeholder="Tulis catatan asistensi, progres tahap desain, atau revisi... (Enter untuk kirim)"
              className="flex-1 px-3.5 py-2 border border-neutral-300 text-xs sm:text-sm focus:outline-none focus:border-neutral-900 resize-none"
            />
            <button
              type="submit"
              disabled={sending || !messageText.trim()}
              className="bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-2 text-xs uppercase tracking-wider font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-stretch"
            >
              <Send size={14} /> {sending ? "..." : "Kirim"}
            </button>
          </div>
        </form>
      </div>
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
  const [status, setStatus] = useState(project.status);
  const [progress, setProgress] = useState(project.progress);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onUpdate(project.id, progress, status);
    setSaving(false);
  };

  return (
    <div className="p-4 border border-neutral-200 bg-neutral-50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div className="w-full md:w-1/3">
        <h4 className="font-medium text-sm text-neutral-900">{project.name}</h4>
        <p className="text-xs text-neutral-500">{project.category}</p>
      </div>
      <div className="w-full md:w-1/3 space-y-2">
        <div>
          <label className="block text-[10px] uppercase tracking-wider text-neutral-500">
            Status Tahap
          </label>
          <input
            type="text"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-3 py-1.5 bg-white border border-neutral-300 text-xs text-neutral-900"
          />
        </div>
        <div>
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
