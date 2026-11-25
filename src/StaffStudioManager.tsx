import React, { useState, useEffect } from "react";
import {
  Users,
  UserPlus,
  UserMinus,
  Archive,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Save,
  Calendar,
  Briefcase,
  Filter,
  RotateCcw,
  FileText,
  FileSpreadsheet,
  X,
} from "lucide-react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
} from "firebase/firestore";

interface StaffStudioManagerProps {
  isPrincipal: boolean;
  currentUser: any;
  staffList: any[];
  projectsList: any[];
}

interface StudioStaff {
  id: string;
  name: string;
  email: string;
  role: string;
  projects: string[];
  startDate: string;
  status: "active" | "resigned";
  resignDate?: string;
  resignReason?: string;
  notes?: string;
}

const LETTERHEAD_URL =
  "https://lh3.googleusercontent.com/d/1kLyI9xBrZ-4FN47TF1iOfvB400aPSTom";

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${y}-${m < 10 ? "0" + m : m}-${day < 10 ? "0" + day : day}`;
}

function parseYMD(str?: string): Date | null {
  if (!str) return null;
  const parts = str.split("-");
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatReadableDate(str?: string): string {
  const d = parseYMD(str);
  if (!d) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function calculateTenure(startDate?: string, endDate?: string): string {
  const start = parseYMD(startDate);
  if (!start) return "-";
  const end = endDate ? parseYMD(endDate) : new Date();
  if (!end || start > end) return "0 hari";

  const diffMs = end.getTime() - start.getTime();
  const totalDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const years = Math.floor(totalDays / 365);
  const months = Math.floor((totalDays % 365) / 30);
  const days = (totalDays % 365) % 30;

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} thn`);
  if (months > 0) parts.push(`${months} bln`);
  if (years === 0 && days >= 0) parts.push(`${days} hr`);
  return parts.join(" ");
}

export default function StaffStudioManager({
  isPrincipal,
  currentUser,
  staffList,
  projectsList,
}: StaffStudioManagerProps) {
  const currentEmail = currentUser?.email
    ? currentUser.email.toLowerCase()
    : "";

  const [subTab, setSubTab] = useState<
    "overview" | "checklist" | "manage" | "archive"
  >("overview");
  const [selectedProjectFilter, setSelectedProjectFilter] = useState("all");
  const [selectedStaffEmail, setSelectedStaffEmail] = useState("");

  // Data Firestore
  const [studioStaff, setStudioStaff] = useState<StudioStaff[]>([]);
  const [tasksList, setTasksList] = useState<any[]>([]);
  const [attendanceList, setAttendanceList] = useState<any[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Form Tambah / Edit Anggota Staff
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formRole, setFormRole] = useState("Arsitek / Desainer Studio");
  const [formStartDate, setFormStartDate] = useState(formatYMD(new Date()));
  const [formProjects, setFormProjects] = useState<string[]>([]);
  const [customProjectInput, setCustomProjectInput] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [savingStaff, setSavingStaff] = useState(false);

  // Modal / Panel Proses Resign
  const [resignTarget, setResignTarget] = useState<StudioStaff | null>(null);
  const [resignDateInput, setResignDateInput] = useState(formatYMD(new Date()));
  const [resignReasonInput, setResignReasonInput] = useState("");
  const [processingResign, setProcessingResign] = useState(false);

  // Form Ceklis Pekerjaan Harian
  const [taskDateFilter, setTaskDateFilter] = useState(formatYMD(new Date()));
  const [showAllTaskDates, setShowAllTaskDates] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskProject, setNewTaskProject] = useState("");
  const [addingTask, setAddingTask] = useState(false);

  const fetchAllStaffData = async () => {
    try {
      setLoadingData(true);
      const [staffSnap, tasksSnap, attSnap] = await Promise.all([
        getDocs(collection(db, "studio_staff")),
        getDocs(collection(db, "staff_tasks")),
        getDocs(collection(db, "attendance")),
      ]);

      const nextStaff: StudioStaff[] = [];
      staffSnap.forEach((d) => {
        const data = d.data() as any;
        nextStaff.push({
          id: d.id,
          name: data.name || "",
          email: (data.email || "").toLowerCase(),
          role: data.role || "Tim Studio",
          projects: Array.isArray(data.projects) ? data.projects : [],
          startDate: data.startDate || formatYMD(new Date()),
          status: data.status === "resigned" ? "resigned" : "active",
          resignDate: data.resignDate || "",
          resignReason: data.resignReason || "",
          notes: data.notes || "",
        });
      });

      const nextTasks: any[] = [];
      tasksSnap.forEach((d) => {
        nextTasks.push({ id: d.id, ...d.data() });
      });
      nextTasks.sort((a, b) => (b.date || "").localeCompare(a.date || ""));

      const nextAtt: any[] = [];
      attSnap.forEach((d) => {
        nextAtt.push({ id: d.id, ...d.data() });
      });

      setStudioStaff(nextStaff);
      setTasksList(nextTasks);
      setAttendanceList(nextAtt);
    } catch (error) {
      console.error("Gagal memuat data staff studio:", error);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    fetchAllStaffData();
  }, []);

  const activeStaffAll = studioStaff.filter((s) => s.status === "active");
  const archivedStaff = studioStaff.filter((s) => s.status === "resigned");

  const visibleActiveStaff = isPrincipal
    ? activeStaffAll
    : activeStaffAll.filter((s) => s.email.toLowerCase() === currentEmail);

  useEffect(() => {
    if (!selectedStaffEmail && visibleActiveStaff.length > 0) {
      setSelectedStaffEmail(visibleActiveStaff[0].email);
    }
  }, [visibleActiveStaff.length, selectedStaffEmail]);

  // Gabungan daftar proyek yang tersedia
  const availableProjects: string[] = [];
  projectsList.forEach((p) => {
    if (p.name && availableProjects.indexOf(p.name) === -1) {
      availableProjects.push(p.name);
    }
  });
  studioStaff.forEach((s) => {
    (s.projects || []).forEach((pName) => {
      if (pName && availableProjects.indexOf(pName) === -1) {
        availableProjects.push(pName);
      }
    });
  });

  // Update default proyek pada input ceklis saat pindah staff
  useEffect(() => {
    const matched = studioStaff.find(
      (s) => s.email === selectedStaffEmail.toLowerCase()
    );
    if (matched && matched.projects.length > 0) {
      setNewTaskProject(matched.projects[0]);
    } else if (availableProjects.length > 0) {
      setNewTaskProject(availableProjects[0]);
    } else {
      setNewTaskProject("Proyek Studio");
    }
  }, [selectedStaffEmail, studioStaff.length]);

  const getStaffMetrics = (staff: StudioStaff) => {
    const key = staff.email.toLowerCase();
    const staffTasks = tasksList.filter(
      (t) => t.email && t.email.toLowerCase() === key
    );
    const doneTasks = staffTasks.filter((t) => t.done).length;
    const taskPercent =
      staffTasks.length > 0
        ? Math.round((doneTasks / staffTasks.length) * 100)
        : 0;

    const staffAtt = attendanceList.filter((a) => {
      if (!a.email || a.email.toLowerCase() !== key) return false;
      if (a.date && a.date.indexOf("-") !== -1) {
        if (staff.startDate && a.date < staff.startDate) return false;
        if (
          staff.status === "resigned" &&
          staff.resignDate &&
          a.date > staff.resignDate
        ) {
          return false;
        }
      }
      return true;
    });

    return { staffTasks, doneTasks, taskPercent, staffAtt };
  };

  // ============================================================================
  // IMPOR STAFF BAWAAN (JIKA DATABASE MASIH KOSONG)
  // ============================================================================
  const handleImportDefaultStaff = async () => {
    const nonInterns = staffList.filter(
      (s) => !s.role || s.role.toLowerCase().indexOf("magang") === -1
    );
    if (nonInterns.length === 0) {
      alert("Tidak ada data staff bawaan untuk diimpor.");
      return;
    }
    try {
      setSavingStaff(true);
      for (let i = 0; i < nonInterns.length; i++) {
        const s = nonInterns[i];
        await addDoc(collection(db, "studio_staff"), {
          name: s.name,
          email: (s.email || "").toLowerCase(),
          role: s.role || "Tim Studio / Karyawan",
          projects: s.project ? [s.project] : [],
          startDate: formatYMD(new Date()),
          status: "active",
          resignDate: "",
          resignReason: "",
          notes: "",
          createdAt: serverTimestamp(),
        });
      }
      alert("Data staff bawaan berhasil dimasukkan ke database Staff Studio!");
      await fetchAllStaffData();
    } catch (error) {
      console.error("Gagal impor staff bawaan:", error);
    } finally {
      setSavingStaff(false);
    }
  };

  // ============================================================================
  // TAMBAH, EDIT, HAPUS & PROSES RESIGN STAFF
  // ============================================================================
  const resetStaffForm = () => {
    setEditingStaffId(null);
    setFormName("");
    setFormEmail("");
    setFormRole("Arsitek / Desainer Studio");
    setFormStartDate(formatYMD(new Date()));
    setFormProjects([]);
    setCustomProjectInput("");
    setFormNotes("");
  };

  const handleStartEditStaff = (staff: StudioStaff) => {
    setEditingStaffId(staff.id);
    setFormName(staff.name);
    setFormEmail(staff.email);
    setFormRole(staff.role);
    setFormStartDate(staff.startDate);
    setFormProjects([...staff.projects]);
    setFormNotes(staff.notes || "");
    setSubTab("manage");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleFormProject = (projName: string) => {
    const exists = formProjects.indexOf(projName) !== -1;
    if (exists) {
      setFormProjects(formProjects.filter((p) => p !== projName));
    } else {
      setFormProjects([...formProjects, projName]);
    }
  };

  const handleAddCustomProject = () => {
    const clean = customProjectInput.trim();
    if (!clean) return;
    if (formProjects.indexOf(clean) === -1) {
      setFormProjects([...formProjects, clean]);
    }
    setCustomProjectInput("");
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formEmail.trim()) {
      alert("Nama dan Email staff wajib diisi!");
      return;
    }

    const cleanEmail = formEmail.trim().toLowerCase();
    try {
      setSavingStaff(true);
      if (editingStaffId) {
        await updateDoc(doc(db, "studio_staff", editingStaffId), {
          name: formName.trim(),
          email: cleanEmail,
          role: formRole.trim() || "Tim Studio",
          startDate: formStartDate,
          projects: formProjects,
          notes: formNotes.trim(),
        });
        alert("Data staff studio berhasil diperbarui!");
      } else {
        const duplicate = studioStaff.some(
          (s) => s.email === cleanEmail && s.status === "active"
        );
        if (duplicate) {
          alert("Email ini sudah terdaftar sebagai staff aktif.");
          setSavingStaff(false);
          return;
        }
        await addDoc(collection(db, "studio_staff"), {
          name: formName.trim(),
          email: cleanEmail,
          role: formRole.trim() || "Tim Studio",
          startDate: formStartDate,
          projects: formProjects,
          status: "active",
          resignDate: "",
          resignReason: "",
          notes: formNotes.trim(),
          createdAt: serverTimestamp(),
        });
        alert(
          "Anggota staff baru berhasil ditambahkan! (Jangan lupa daftarkan emailnya di Firebase Authentication agar bisa login)."
        );
      }
      resetStaffForm();
      await fetchAllStaffData();
    } catch (error) {
      console.error("Gagal menyimpan data staff:", error);
      alert("Terjadi kesalahan saat menyimpan data staff.");
    } finally {
      setSavingStaff(false);
    }
  };

  const handleConfirmResign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resignTarget || !resignDateInput) return;
    try {
      setProcessingResign(true);
      await updateDoc(doc(db, "studio_staff", resignTarget.id), {
        status: "resigned",
        resignDate: resignDateInput,
        resignReason: resignReasonInput.trim() || "Resign / Selesai Kontrak",
      });
      alert(
        `${resignTarget.name} telah dipindahkan ke Database Staff Lama. Seluruh riwayat proyek dan pekerjaannya tetap tersimpan.`
      );
      setResignTarget(null);
      setResignReasonInput("");
      await fetchAllStaffData();
      setSubTab("archive");
    } catch (error) {
      console.error("Gagal memproses resign:", error);
    } finally {
      setProcessingResign(false);
    }
  };

  const handleReactivateStaff = async (staff: StudioStaff) => {
    if (
      !window.confirm(
        `Aktifkan kembali ${staff.name} ke daftar Staff Studio aktif?`
      )
    )
      return;
    try {
      await updateDoc(doc(db, "studio_staff", staff.id), {
        status: "active",
        resignDate: "",
        resignReason: "",
      });
      alert(`${staff.name} kembali aktif di daftar Staff Studio.`);
      await fetchAllStaffData();
    } catch (error) {
      console.error("Gagal mengaktifkan kembali:", error);
    }
  };

  const handleDeleteStaff = async (staff: StudioStaff) => {
    if (
      !window.confirm(
        `Hapus permanen data profil ${staff.name}? (Gunakan tombol Resign jika ingin menyimpan datanya di Database Staff Lama).`
      )
    )
      return;
    try {
      await deleteDoc(doc(db, "studio_staff", staff.id));
      if (editingStaffId === staff.id) resetStaffForm();
      alert("Anggota staff berhasil dihapus.");
      await fetchAllStaffData();
    } catch (error) {
      console.error("Gagal menghapus staff:", error);
    }
  };

  // ============================================================================
  // CEKLIS PERKEMBANGAN PEKERJAAN HARIAN
  // ============================================================================
  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !selectedStaffEmail) return;
    const key = selectedStaffEmail.toLowerCase();
    const staff = studioStaff.find((s) => s.email === key);
    try {
      setAddingTask(true);
      await addDoc(collection(db, "staff_tasks"), {
        email: key,
        staffName: staff ? staff.name : key,
        project: newTaskProject || "Proyek Studio",
        date: taskDateFilter,
        title: newTaskTitle.trim(),
        done: false,
        createdAt: serverTimestamp(),
      });
      setNewTaskTitle("");
      await fetchAllStaffData();
    } catch (error) {
      console.error("Gagal menambah tugas harian staff:", error);
    } finally {
      setAddingTask(false);
    }
  };

  const handleToggleTask = async (task: any) => {
    try {
      const nextDone = !task.done;
      setTasksList(
        tasksList.map((t) => (t.id === task.id ? { ...t, done: nextDone } : t))
      );
      await updateDoc(doc(db, "staff_tasks", task.id), { done: nextDone });
    } catch (error) {
      console.error("Gagal memperbarui status tugas:", error);
      fetchAllStaffData();
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm("Hapus list pekerjaan ini?")) return;
    try {
      await deleteDoc(doc(db, "staff_tasks", taskId));
      setTasksList(tasksList.filter((t) => t.id !== taskId));
    } catch (error) {
      console.error("Gagal menghapus tugas:", error);
    }
  };

  // ============================================================================
  // EKSPOR ARSIP / REKAP STAFF (.DOC KOP SURAT & .CSV GOOGLE SHEETS)
  // ============================================================================
  const handleExportStaffDoc = (staff: StudioStaff) => {
    const { staffTasks, doneTasks, taskPercent, staffAtt } =
      getStaffMetrics(staff);
    const todayIndo = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const taskRows =
      staffTasks.length === 0
        ? `<tr><td colspan="5" style="text-align:center;color:#777;">Belum ada catatan pekerjaan harian.</td></tr>`
        : staffTasks
            .map(
              (t, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${formatReadableDate(t.date)}</td>
            <td>${t.project || "-"}</td>
            <td>${t.title}</td>
            <td style="text-align:center;font-weight:bold;color:${
              t.done ? "#047857" : "#b45309"
            };">${t.done ? "Selesai" : "Proses"}</td>
          </tr>`
            )
            .join("");

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<title>Arsip Staff Studio - ${staff.name}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #171717; margin: 28px 36px; font-size: 12px; line-height: 1.5; }
  .kop { width: 100%; border-bottom: 2px solid #171717; padding-bottom: 12px; margin-bottom: 20px; text-align: center; }
  .kop img { width: 100%; max-height: 150px; object-fit: contain; }
  h2 { text-align: center; font-size: 15px; letter-spacing: 1px; text-transform: uppercase; margin: 12px 0 18px; }
  h3 { font-size: 13px; text-transform: uppercase; margin: 18px 0 8px; border-bottom: 1px solid #d4d4d4; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #a3a3a3; padding: 6px 8px; text-align: left; }
  th { background-color: #f5f5f5; font-size: 11px; text-transform: uppercase; }
  .info td { border: none; padding: 3px 6px; }
  .sign { margin-top: 36px; float: right; width: 240px; }
</style>
</head>
<body>
  <div class="kop"><img src="${LETTERHEAD_URL}" alt="Kop Surat Atelier Duasisi" /></div>
  <h2>Rekap Data & Riwayat Kerja Staff Studio</h2>
  <table class="info">
    <tr><td style="width:180px;"><strong>Nama Lengkap</strong></td><td>: ${
      staff.name
    }</td></tr>
    <tr><td><strong>Email</strong></td><td>: ${staff.email}</td></tr>
    <tr><td><strong>Jabatan / Peran</strong></td><td>: ${staff.role}</td></tr>
    <tr><td><strong>Status Kepegawaian</strong></td><td>: ${
      staff.status === "resigned" ? "Resign / Alumni Studio" : "Aktif Bekerja"
    }</td></tr>
    <tr><td><strong>Tanggal Mulai Kerja</strong></td><td>: ${formatReadableDate(
      staff.startDate
    )}</td></tr>
    ${
      staff.status === "resigned"
        ? `<tr><td><strong>Tanggal Resign</strong></td><td>: ${formatReadableDate(
            staff.resignDate
          )}</td></tr>
           <tr><td><strong>Keterangan Resign</strong></td><td>: ${
             staff.resignReason || "-"
           }</td></tr>`
        : ""
    }
    <tr><td><strong>Total Masa Kerja</strong></td><td>: ${calculateTenure(
      staff.startDate,
      staff.status === "resigned" ? staff.resignDate : undefined
    )}</td></tr>
    <tr><td><strong>Proyek yang Ditangani</strong></td><td>: ${
      staff.projects.length > 0 ? staff.projects.join(", ") : "-"
    }</td></tr>
  </table>

  <h3>1. Ringkasan Kinerja</h3>
  <table>
    <tr><th>Total Kehadiran Tercatat</th><th>Pekerjaan Selesai</th><th>Persentase Progres</th></tr>
    <tr>
      <td style="text-align:center;">${staffAtt.length} Hari</td>
      <td style="text-align:center;">${doneTasks} / ${
      staffTasks.length
    } Tugas</td>
      <td style="text-align:center;"><strong>${taskPercent}%</strong></td>
    </tr>
  </table>

  <h3>2. Riwayat Perkembangan Pekerjaan Harian</h3>
  <table>
    <thead>
      <tr>
        <th style="width:36px;text-align:center;">No</th>
        <th style="width:130px;">Tanggal</th>
        <th style="width:140px;">Proyek</th>
        <th>Uraian Pekerjaan</th>
        <th style="width:80px;text-align:center;">Status</th>
      </tr>
    </thead>
    <tbody>${taskRows}</tbody>
  </table>

  ${
    staff.notes
      ? `<h3>3. Catatan Principal</h3><p style="border:1px solid #d4d4d4;padding:10px;background:#fafafa;">${staff.notes}</p>`
      : ""
  }

  <div class="sign">
    <p>Pekanbaru, ${todayIndo}</p>
    <p><strong>Atelier Duasisi</strong></p>
    <br /><br /><br />
    <p style="margin-bottom:0;"><strong><u>Ar. M. Iswandi, ST., IAI.</u></strong></p>
    <p style="margin-top:2px;color:#555;">Principal Architect</p>
  </div>
</body>
</html>`;

    const blob = new Blob(["\ufeff", html], {
      type: "application/msword;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Rekap_Staff_${staff.name.replace(/\s+/g, "_")}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportStaffCSV = (staff: StudioStaff) => {
    const { staffTasks, doneTasks, taskPercent, staffAtt } =
      getStaffMetrics(staff);
    const esc = (v: any) =>
      `"${String(v === undefined || v === null ? "" : v).replace(/"/g, '""')}"`;

    const lines: string[] = [];
    lines.push([esc("DATABASE STAFF STUDIO ATELIER DUASISI")].join(","));
    lines.push([esc("Nama"), esc(staff.name)].join(","));
    lines.push([esc("Email"), esc(staff.email)].join(","));
    lines.push([esc("Jabatan"), esc(staff.role)].join(","));
    lines.push([esc("Status"), esc(staff.status)].join(","));
    lines.push([esc("Mulai Kerja"), esc(staff.startDate)].join(","));
    if (staff.status === "resigned") {
      lines.push([esc("Tanggal Resign"), esc(staff.resignDate)].join(","));
      lines.push([esc("Alasan Resign"), esc(staff.resignReason)].join(","));
    }
    lines.push([esc("Proyek"), esc(staff.projects.join(" | "))].join(","));
    lines.push(
      [esc("Total Kehadiran"), esc(`${staffAtt.length} hari`)].join(",")
    );
    lines.push(
      [
        esc("Progres Tugas"),
        esc(`${doneTasks}/${staffTasks.length} (${taskPercent}%)`),
      ].join(",")
    );
    lines.push("");
    lines.push(
      [
        esc("No"),
        esc("Tanggal"),
        esc("Proyek"),
        esc("Pekerjaan"),
        esc("Status"),
      ].join(",")
    );
    staffTasks.forEach((t, idx) => {
      lines.push(
        [
          esc(idx + 1),
          esc(t.date),
          esc(t.project || "-"),
          esc(t.title),
          esc(t.done ? "Selesai" : "Proses"),
        ].join(",")
      );
    });

    const blob = new Blob(["\ufeff" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Database_Staff_${staff.name.replace(/\s+/g, "_")}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Filter daftar aktif berdasarkan proyek
  const filteredActiveStaff = visibleActiveStaff.filter((s) => {
    if (selectedProjectFilter === "all") return true;
    return s.projects.indexOf(selectedProjectFilter) !== -1;
  });

  // Daftar staff untuk dropdown ceklis (termasuk arsip jika Principal ingin meninjau)
  const checklistDropdownStaff = isPrincipal ? studioStaff : visibleActiveStaff;

  const activeStaffTasks = tasksList.filter((t) => {
    if (!t.email || t.email.toLowerCase() !== selectedStaffEmail.toLowerCase())
      return false;
    if (!showAllTaskDates && t.date !== taskDateFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* HEADER & SUB-TAB */}
      <div className="bg-white border border-neutral-200 p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h3 className="text-base font-semibold text-neutral-900">
            Manajemen Staff Studio Atelier Duasisi
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Kelola anggota aktif, proyek yang ditangani, progres harian, dan
            arsip staff lama
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSubTab("overview")}
            className={`px-3.5 py-2 text-xs uppercase tracking-wider cursor-pointer transition-all ${
              subTab === "overview"
                ? "bg-neutral-900 text-white font-semibold"
                : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
            }`}
          >
            Staff & Proyek ({activeStaffAll.length})
          </button>
          <button
            onClick={() => setSubTab("checklist")}
            className={`px-3.5 py-2 text-xs uppercase tracking-wider cursor-pointer transition-all ${
              subTab === "checklist"
                ? "bg-neutral-900 text-white font-semibold"
                : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
            }`}
          >
            Ceklis Harian
          </button>
          {isPrincipal && (
            <>
              <button
                onClick={() => setSubTab("manage")}
                className={`px-3.5 py-2 text-xs uppercase tracking-wider cursor-pointer transition-all ${
                  subTab === "manage"
                    ? "bg-neutral-900 text-white font-semibold"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                Kelola Anggota
              </button>
              <button
                onClick={() => setSubTab("archive")}
                className={`px-3.5 py-2 text-xs uppercase tracking-wider cursor-pointer transition-all ${
                  subTab === "archive"
                    ? "bg-neutral-900 text-white font-semibold"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                Database Lama ({archivedStaff.length})
              </button>
            </>
          )}
        </div>
      </div>

      {loadingData && (
        <div className="text-center py-6 text-xs text-neutral-400">
          Memuat database staff studio...
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 1: PROGRES STAFF AKTIF & PROYEK YANG DITANGANI                */}
      {/* ===================================================================== */}
      {subTab === "overview" && (
        <div className="space-y-6">
          {isPrincipal && studioStaff.length === 0 && !loadingData && (
            <div className="bg-white border border-neutral-200 p-8 text-center space-y-4">
              <p className="text-xs text-neutral-600">
                Database Staff Studio masih kosong. Kamu bisa mengimpor staff
                bawaan (Muhammad Gusman & Ruqayyah) atau langsung menambah
                anggota baru.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  onClick={handleImportDefaultStaff}
                  disabled={savingStaff}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-2 text-xs uppercase tracking-wider cursor-pointer"
                >
                  Impor Staff Bawaan
                </button>
                <button
                  onClick={() => setSubTab("manage")}
                  className="border border-neutral-900 text-neutral-900 hover:bg-neutral-100 px-4 py-2 text-xs uppercase tracking-wider cursor-pointer"
                >
                  + Tambah Anggota Baru
                </button>
              </div>
            </div>
          )}

          {isPrincipal && activeStaffAll.length > 0 && (
            <div className="bg-white border border-neutral-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-neutral-600 flex items-center gap-1.5 mr-1">
                  <Filter size={14} /> Filter Proyek:
                </span>
                <button
                  onClick={() => setSelectedProjectFilter("all")}
                  className={`px-3 py-1 text-xs border cursor-pointer ${
                    selectedProjectFilter === "all"
                      ? "bg-neutral-900 text-white border-neutral-900"
                      : "bg-white text-neutral-600 border-neutral-300"
                  }`}
                >
                  Semua Proyek
                </button>
                {availableProjects.map((projName) => (
                  <button
                    key={projName}
                    onClick={() => setSelectedProjectFilter(projName)}
                    className={`px-3 py-1 text-xs border cursor-pointer ${
                      selectedProjectFilter === projName
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : "bg-white text-neutral-600 border-neutral-300"
                    }`}
                  >
                    {projName}
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  resetStaffForm();
                  setSubTab("manage");
                }}
                className="bg-neutral-900 hover:bg-neutral-800 text-white px-3.5 py-1.5 text-[10px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus size={13} /> Tambah Anggota
              </button>
            </div>
          )}

          {/* Kartu per Staff Aktif */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredActiveStaff.map((staff) => {
              const { staffTasks, doneTasks, taskPercent, staffAtt } =
                getStaffMetrics(staff);

              return (
                <div
                  key={staff.id}
                  className="bg-white border border-neutral-200 p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-4">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h4 className="text-base font-semibold text-neutral-900">
                          {staff.name}
                        </h4>
                        <p className="text-xs text-neutral-500">
                          {staff.role} • {staff.email}
                        </p>
                      </div>
                      <span className="text-[10px] uppercase tracking-wider px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 shrink-0">
                        Aktif
                      </span>
                    </div>

                    {/* Proyek yang ditangani */}
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-neutral-400 mb-1.5">
                        Proyek yang Ditangani
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {staff.projects.length === 0 ? (
                          <span className="text-xs text-neutral-400">
                            Belum ditetapkan ke proyek
                          </span>
                        ) : (
                          staff.projects.map((p) => (
                            <span
                              key={p}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-neutral-100 border border-neutral-200 text-neutral-800 text-[11px]"
                            >
                              <Briefcase size={11} /> {p}
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Info Mulai Kerja, Masa Kerja & Kehadiran */}
                    <div className="grid grid-cols-3 gap-2 text-center bg-neutral-50 border border-neutral-200 p-3">
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Mulai Kerja
                        </span>
                        <span className="text-xs font-semibold text-neutral-900">
                          {formatReadableDate(staff.startDate)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Masa Kerja
                        </span>
                        <span className="text-xs font-semibold text-neutral-900">
                          {calculateTenure(staff.startDate)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Absen Masuk
                        </span>
                        <span className="text-xs font-semibold text-emerald-700">
                          {staffAtt.length} Hari
                        </span>
                      </div>
                    </div>

                    {/* Progres Ceklis Pekerjaan */}
                    <div>
                      <div className="flex justify-between text-xs text-neutral-600 mb-1">
                        <span>
                          Progres Pekerjaan Harian ({doneTasks}/
                          {staffTasks.length})
                        </span>
                        <span className="font-semibold">{taskPercent}%</span>
                      </div>
                      <div className="w-full bg-neutral-200 h-2">
                        <div
                          className="bg-neutral-900 h-full transition-all"
                          style={{ width: `${taskPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Aksi Cepat */}
                  <div className="pt-4 border-t border-neutral-200 flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        setSelectedStaffEmail(staff.email);
                        setSubTab("checklist");
                      }}
                      className="text-[10px] uppercase tracking-wider px-3 py-1.5 bg-neutral-900 text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      Ceklis Harian
                    </button>
                    {isPrincipal && (
                      <>
                        <button
                          onClick={() => handleStartEditStaff(staff)}
                          className="text-[10px] uppercase tracking-wider px-3 py-1.5 border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => {
                            setResignTarget(staff);
                            setResignDateInput(formatYMD(new Date()));
                            setResignReasonInput("");
                          }}
                          className="text-[10px] uppercase tracking-wider px-3 py-1.5 border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 flex items-center gap-1 cursor-pointer"
                        >
                          <UserMinus size={12} /> Resign
                        </button>
                        <button
                          onClick={() => handleExportStaffDoc(staff)}
                          className="text-[10px] uppercase tracking-wider px-3 py-1.5 border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 flex items-center gap-1 cursor-pointer"
                        >
                          <FileText size={12} /> Doc
                        </button>
                        <button
                          onClick={() => handleDeleteStaff(staff)}
                          className="text-[10px] uppercase tracking-wider px-3 py-1.5 border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: CEKLIS PERKEMBANGAN PEKERJAAN HARIAN                       */}
      {/* ===================================================================== */}
      {subTab === "checklist" && (
        <div className="space-y-6">
          <div className="bg-white border border-neutral-200 p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Pilih Anggota Staff
                </label>
                <select
                  value={selectedStaffEmail}
                  onChange={(e) => setSelectedStaffEmail(e.target.value)}
                  disabled={!isPrincipal}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white disabled:bg-neutral-100"
                >
                  {checklistDropdownStaff.map((s) => (
                    <option key={s.id} value={s.email}>
                      {s.name} {s.status === "resigned" ? "(Arsip Resign)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Tanggal Pekerjaan
                </label>
                <input
                  type="date"
                  value={taskDateFilter}
                  onChange={(e) => {
                    setTaskDateFilter(e.target.value);
                    setShowAllTaskDates(false);
                  }}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setShowAllTaskDates(!showAllTaskDates)}
                  className={`w-full px-4 py-2 text-xs uppercase tracking-wider border cursor-pointer ${
                    showAllTaskDates
                      ? "bg-neutral-900 text-white border-neutral-900"
                      : "bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                  }`}
                >
                  {showAllTaskDates
                    ? "Menampilkan Semua Tanggal"
                    : "Tampilkan Semua Tanggal"}
                </button>
              </div>
            </div>

            <form
              onSubmit={handleAddTask}
              className="pt-4 border-t border-neutral-200 grid grid-cols-1 md:grid-cols-12 gap-3"
            >
              <div className="md:col-span-6">
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Tambah list pekerjaan harian (contoh: Finalisasi 3D Fasad & RAB Millwork)..."
                  className="w-full px-4 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div className="md:col-span-3">
                <select
                  value={newTaskProject}
                  onChange={(e) => setNewTaskProject(e.target.value)}
                  className="w-full px-3 py-2.5 border border-neutral-300 text-sm bg-white"
                >
                  {availableProjects.length === 0 && (
                    <option value="Proyek Studio">Proyek Studio</option>
                  )}
                  {availableProjects.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={addingTask || !selectedStaffEmail}
                  className="w-full bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-2.5 text-xs uppercase tracking-wider font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus size={15} />{" "}
                  {addingTask ? "Menambah..." : "Tambah List"}
                </button>
              </div>
            </form>
          </div>

          <div className="bg-white border border-neutral-200">
            <div className="p-5 border-b border-neutral-200 flex justify-between items-center">
              <h4 className="text-sm font-semibold text-neutral-900">
                Perkembangan Pekerjaan Harian{" "}
                {showAllTaskDates
                  ? "(Semua Tanggal)"
                  : `(${formatReadableDate(taskDateFilter)})`}
              </h4>
              <span className="text-xs text-neutral-500">
                Selesai: {activeStaffTasks.filter((t) => t.done).length} /{" "}
                {activeStaffTasks.length}
              </span>
            </div>

            <div className="divide-y divide-neutral-200">
              {activeStaffTasks.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-400">
                  Belum ada list pekerjaan pada tanggal ini.
                </div>
              ) : (
                activeStaffTasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-4 px-5 flex justify-between items-center gap-4 hover:bg-neutral-50"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task)}
                      className="flex items-start gap-3 text-left flex-1 cursor-pointer"
                    >
                      {task.done ? (
                        <CheckSquare
                          size={18}
                          className="text-emerald-600 shrink-0 mt-0.5"
                        />
                      ) : (
                        <Square
                          size={18}
                          className="text-neutral-400 shrink-0 mt-0.5"
                        />
                      )}
                      <div>
                        <p
                          className={`text-sm ${
                            task.done
                              ? "line-through text-neutral-400"
                              : "text-neutral-900 font-medium"
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-[11px] text-neutral-400 mt-0.5">
                          {task.project} • {formatReadableDate(task.date)}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      title="Hapus pekerjaan"
                      className="text-neutral-400 hover:text-rose-600 p-1.5 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: KELOLA ANGGOTA (TAMBAH / EDIT / HAPUS / RESIGN)            */}
      {/* ===================================================================== */}
      {subTab === "manage" && isPrincipal && (
        <div className="space-y-6">
          <div className="bg-white border border-neutral-200 p-6">
            <div className="flex justify-between items-center mb-4">
              <h4 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <UserPlus size={18} />{" "}
                {editingStaffId
                  ? "Edit Data Staff Studio"
                  : "Tambah Anggota Staff Studio Baru"}
              </h4>
              {editingStaffId && (
                <button
                  type="button"
                  onClick={resetStaffForm}
                  className="text-xs text-neutral-500 hover:text-neutral-900 underline cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <form onSubmit={handleSaveStaff} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Contoh: Muhammad Gusman"
                    className="w-full px-3.5 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Email Login Staff
                  </label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="nama@gmail.com"
                    className="w-full px-3.5 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Jabatan / Posisi
                  </label>
                  <input
                    type="text"
                    required
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value)}
                    placeholder="Contoh: Arsitek / Desainer Interior / Drafter"
                    className="w-full px-3.5 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">
                    Tanggal Mulai Kerja
                  </label>
                  <input
                    type="date"
                    required
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full px-3.5 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                  />
                </div>
              </div>

              {/* Pilihan Multi-Proyek */}
              <div className="pt-2">
                <label className="block text-xs text-neutral-600 mb-2">
                  Proyek yang Di-handle (Klik untuk pilih lebih dari satu)
                </label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {availableProjects.map((pName) => {
                    const selected = formProjects.indexOf(pName) !== -1;
                    return (
                      <button
                        key={pName}
                        type="button"
                        onClick={() => handleToggleFormProject(pName)}
                        className={`px-3 py-1.5 text-xs border transition-all cursor-pointer ${
                          selected
                            ? "bg-neutral-900 text-white border-neutral-900 font-medium"
                            : "bg-neutral-50 text-neutral-600 border-neutral-300 hover:bg-neutral-100"
                        }`}
                      >
                        {selected ? "✓ " : "+ "}
                        {pName}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customProjectInput}
                    onChange={(e) => setCustomProjectInput(e.target.value)}
                    placeholder="Atau ketik nama proyek lain jika belum ada di daftar..."
                    className="flex-1 px-3 py-1.5 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomProject}
                    className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 text-xs text-neutral-800 cursor-pointer"
                  >
                    + Tambah Proyek
                  </button>
                </div>
                {formProjects.length > 0 && (
                  <p className="text-[11px] text-neutral-500 mt-2">
                    Terpilih: <strong>{formProjects.join(", ")}</strong>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Catatan Kinerja / Keterangan Tambahan
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Catatan khusus, keahlian utama, atau tanggung jawab..."
                  className="w-full px-3.5 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save size={14} />{" "}
                  {savingStaff
                    ? "Menyimpan..."
                    : editingStaffId
                    ? "Simpan Perubahan"
                    : "Tambah Staff Studio"}
                </button>
                {editingStaffId && (
                  <button
                    type="button"
                    onClick={resetStaffForm}
                    className="border border-neutral-300 hover:bg-neutral-100 text-neutral-700 px-4 py-2.5 text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Daftar Kelola Cepat Staff Aktif */}
          <div className="bg-white border border-neutral-200 p-6">
            <h4 className="text-sm font-semibold text-neutral-900 mb-4">
              Daftar Staff Studio Aktif ({activeStaffAll.length} Orang)
            </h4>
            <div className="divide-y divide-neutral-200 border border-neutral-200">
              {activeStaffAll.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-400">
                  Belum ada anggota staff aktif.
                </div>
              ) : (
                activeStaffAll.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-neutral-50"
                  >
                    <div>
                      <p className="text-sm font-medium text-neutral-900">
                        {s.name}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {s.role} • Mulai {formatReadableDate(s.startDate)} •{" "}
                        {s.email}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleStartEditStaff(s)}
                        className="px-3 py-1.5 text-[10px] uppercase tracking-wider border border-neutral-300 bg-white hover:bg-neutral-100 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResignTarget(s);
                          setResignDateInput(formatYMD(new Date()));
                          setResignReasonInput("");
                        }}
                        className="px-3 py-1.5 text-[10px] uppercase tracking-wider border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        Proses Resign
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(s)}
                        className="px-3 py-1.5 text-[10px] uppercase tracking-wider border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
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

      {/* ===================================================================== */}
      {/* SUB-TAB 4: DATABASE STAFF LAMA (ARSIP RESIGN)                         */}
      {/* ===================================================================== */}
      {subTab === "archive" && isPrincipal && (
        <div className="bg-white border border-neutral-200 p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-neutral-200 pb-4">
            <Archive size={18} className="text-neutral-700" />
            <div>
              <h4 className="text-base font-semibold text-neutral-900">
                Database Staff Lama (Arsip Resign)
              </h4>
              <p className="text-xs text-neutral-500">
                Data staff yang sudah berhenti tersimpan aman beserta seluruh
                riwayat proyek, absensi, dan pekerjaan hariannya.
              </p>
            </div>
          </div>

          {archivedStaff.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-400 border border-neutral-200 bg-neutral-50">
              Belum ada data staff lama (resign) yang tersimpan.
            </div>
          ) : (
            <div className="space-y-4">
              {archivedStaff.map((staff) => {
                const { staffTasks, doneTasks, taskPercent, staffAtt } =
                  getStaffMetrics(staff);
                return (
                  <div
                    key={staff.id}
                    className="p-5 border border-neutral-200 bg-neutral-50 space-y-3"
                  >
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h5 className="text-sm font-semibold text-neutral-900">
                            {staff.name}
                          </h5>
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-neutral-200 text-neutral-700">
                            Resign
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5">
                          {staff.role} • {staff.email}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStaffEmail(staff.email);
                            setShowAllTaskDates(true);
                            setSubTab("checklist");
                          }}
                          className="px-3 py-1.5 text-[10px] uppercase tracking-wider border border-neutral-300 bg-white hover:bg-neutral-100 cursor-pointer"
                        >
                          Riwayat Tugas ({staffTasks.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportStaffDoc(staff)}
                          className="px-3 py-1.5 text-[10px] uppercase tracking-wider bg-neutral-900 text-white hover:bg-neutral-800 flex items-center gap-1 cursor-pointer"
                        >
                          <FileText size={12} /> Ekspor Doc
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportStaffCSV(staff)}
                          className="px-3 py-1.5 text-[10px] uppercase tracking-wider border border-emerald-700 text-emerald-800 bg-white hover:bg-emerald-50 flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet size={12} /> Sheet
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReactivateStaff(staff)}
                          className="px-3 py-1.5 text-[10px] uppercase tracking-wider border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw size={12} /> Aktifkan
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStaff(staff)}
                          className="px-3 py-1.5 text-[10px] uppercase tracking-wider border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs bg-white border border-neutral-200 p-3">
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Periode Kerja
                        </span>
                        <span className="font-medium text-neutral-900">
                          {formatReadableDate(staff.startDate)} –{" "}
                          {formatReadableDate(staff.resignDate)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Total Masa Kerja
                        </span>
                        <span className="font-medium text-neutral-900">
                          {calculateTenure(staff.startDate, staff.resignDate)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Kehadiran / Progres
                        </span>
                        <span className="font-medium text-neutral-900">
                          {staffAtt.length} Hr • {doneTasks}/{staffTasks.length}{" "}
                          ({taskPercent}%)
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Alasan Resign
                        </span>
                        <span className="font-medium text-neutral-900">
                          {staff.resignReason || "-"}
                        </span>
                      </div>
                    </div>

                    {staff.projects.length > 0 && (
                      <p className="text-xs text-neutral-600">
                        <strong>Proyek yang pernah ditangani:</strong>{" "}
                        {staff.projects.join(", ")}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL KONFIRMASI RESIGN                                               */}
      {/* ===================================================================== */}
      {resignTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 w-full max-w-md p-6 space-y-5">
            <div className="flex justify-between items-center border-b border-neutral-200 pb-3">
              <h4 className="text-sm font-semibold text-neutral-900 uppercase tracking-wider">
                Konfirmasi Resign Staff
              </h4>
              <button
                type="button"
                onClick={() => setResignTarget(null)}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed">
              <strong>{resignTarget.name}</strong> akan dipindahkan ke{" "}
              <strong>Database Staff Lama</strong>. Seluruh data proyek,
              absensi, dan ceklis pekerjaannya tetap tersimpan sebagai arsip
              studio.
            </p>
            <form onSubmit={handleConfirmResign} className="space-y-4">
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Tanggal Akhir Kerja / Resign
                </label>
                <input
                  type="date"
                  required
                  value={resignDateInput}
                  onChange={(e) => setResignDateInput(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Alasan / Catatan Berhenti Kerja
                </label>
                <textarea
                  rows={2}
                  value={resignReasonInput}
                  onChange={(e) => setResignReasonInput(e.target.value)}
                  placeholder="Contoh: Pindah domisili / Melanjutkan studi / Selesai kontrak..."
                  className="w-full px-3 py-2 border border-neutral-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResignTarget(null)}
                  className="px-4 py-2 text-xs uppercase tracking-wider border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={processingResign}
                  className="px-4 py-2 text-xs uppercase tracking-wider bg-amber-600 hover:bg-amber-700 text-white font-medium cursor-pointer disabled:opacity-50"
                >
                  {processingResign
                    ? "Memproses..."
                    : "Simpan ke Database Lama"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

