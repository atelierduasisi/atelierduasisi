import React, { useState, useEffect } from "react";
import {
  Calendar,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  FileSpreadsheet,
  FileText,
  Printer,
  Save,
  User,
  Briefcase,
  Clock,
  CheckCircle2,
  Filter,
} from "lucide-react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  setDoc,
  doc,
  serverTimestamp,
} from "firebase/firestore";

interface InternshipManagerProps {
  isPrincipal: boolean;
  currentUser: any;
  staffList: any[];
  projectsList: any[];
}

interface HolidayItem {
  date: string;
  label: string;
}

interface InternSetting {
  email: string;
  name: string;
  campus: string;
  project: string;
  startDate: string;
  endDate: string;
  workDays: number[]; // 0=Min, 1=Sen, 2=Sel, 3=Rab, 4=Kam, 5=Jum, 6=Sab
  holidays: HolidayItem[];
  notes: string;
}

const DAY_LABELS = [
  { id: 1, short: "Sen", full: "Senin" },
  { id: 2, short: "Sel", full: "Selasa" },
  { id: 3, short: "Rab", full: "Rabu" },
  { id: 4, short: "Kam", full: "Kamis" },
  { id: 5, short: "Jum", full: "Jumat" },
  { id: 6, short: "Sab", full: "Sabtu" },
  { id: 0, short: "Min", full: "Minggu" },
];

const LETTERHEAD_URL =
  "https://lh3.googleusercontent.com/d/1kLyI9xBrZ-4FN47TF1iOfvB400aPSTom";

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${y}-${m < 10 ? "0" + m : m}-${day < 10 ? "0" + day : day}`;
}

function parseYMD(str: string): Date | null {
  if (!str) return null;
  const parts = str.split("-");
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatReadableDate(str: string): string {
  const d = parseYMD(str);
  if (!d) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function calculateScheduleStats(setting: InternSetting) {
  const start = parseYMD(setting.startDate);
  const end = parseYMD(setting.endDate);
  if (!start || !end || start > end) {
    return {
      totalCalendarDays: 0,
      effectiveWorkDays: 0,
      holidayCount: 0,
      remainingDays: 0,
    };
  }

  const holidayMap: { [key: string]: boolean } = {};
  (setting.holidays || []).forEach((h) => {
    if (h.date) holidayMap[h.date] = true;
  });

  const today = new Date();
  const todayClean = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  let totalCalendarDays = 0;
  let effectiveWorkDays = 0;
  let holidayCount = 0;
  let remainingDays = 0;

  const cursor = new Date(start.getTime());
  let guard = 0;
  while (cursor <= end && guard < 1000) {
    totalCalendarDays++;
    const ymd = formatYMD(cursor);
    const dow = cursor.getDay();
    const isWorkDay = setting.workDays.indexOf(dow) !== -1;

    if (isWorkDay) {
      if (holidayMap[ymd]) {
        holidayCount++;
      } else {
        effectiveWorkDays++;
        if (cursor >= todayClean) {
          remainingDays++;
        }
      }
    }

    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }

  return {
    totalCalendarDays,
    effectiveWorkDays,
    holidayCount,
    remainingDays,
  };
}

export default function InternshipManager({
  isPrincipal,
  currentUser,
  staffList,
  projectsList,
}: InternshipManagerProps) {
  const currentEmail = currentUser?.email
    ? currentUser.email.toLowerCase()
    : "";

  const allInterns = staffList.filter(
    (s) => s.role && s.role.toLowerCase().indexOf("magang") !== -1
  );

  const visibleInterns = isPrincipal
    ? allInterns
    : allInterns.filter((s) => s.email.toLowerCase() === currentEmail);

  const [subTab, setSubTab] = useState<"overview" | "checklist" | "schedule">(
    "overview"
  );
  const [selectedProjectFilter, setSelectedProjectFilter] = useState("all");
  const [selectedInternEmail, setSelectedInternEmail] = useState(
    visibleInterns.length > 0 ? visibleInterns[0].email : ""
  );

  // Data dari Firestore
  const [settingsMap, setSettingsMap] = useState<{
    [email: string]: InternSetting;
  }>({});
  const [tasksList, setTasksList] = useState<any[]>([]);
  const [attendanceList, setAttendanceList] = useState<any[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // State Form Jadwal
  const [editSetting, setEditSetting] = useState<InternSetting | null>(null);
  const [newHolidayDate, setNewHolidayDate] = useState("");
  const [newHolidayLabel, setNewHolidayLabel] = useState("");
  const [savingSchedule, setSavingSchedule] = useState(false);

  // State Form Ceklis Harian
  const [taskDateFilter, setTaskDateFilter] = useState(formatYMD(new Date()));
  const [showAllTaskDates, setShowAllTaskDates] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskProject, setNewTaskProject] = useState("");
  const [addingTask, setAddingTask] = useState(false);

  const buildDefaultSetting = (intern: any): InternSetting => {
    const today = new Date();
    const end = new Date(
      today.getFullYear(),
      today.getMonth() + 3,
      today.getDate()
    );
    return {
      email: intern.email.toLowerCase(),
      name: intern.name,
      campus: "Universitas Riau",
      project: intern.project || "Proyek Studio",
      startDate: formatYMD(today),
      endDate: formatYMD(end),
      workDays: [1, 2, 3, 4, 5],
      holidays: [],
      notes: "",
    };
  };

  const fetchAllInternData = async () => {
    try {
      setLoadingData(true);
      const [settingsSnap, tasksSnap, attSnap] = await Promise.all([
        getDocs(collection(db, "intern_settings")),
        getDocs(collection(db, "intern_tasks")),
        getDocs(collection(db, "attendance")),
      ]);

      const nextSettings: { [email: string]: InternSetting } = {};
      allInterns.forEach((intern) => {
        nextSettings[intern.email.toLowerCase()] = buildDefaultSetting(intern);
      });
      settingsSnap.forEach((d) => {
        const data = d.data() as InternSetting;
        if (data.email) {
          nextSettings[data.email.toLowerCase()] = {
            ...nextSettings[data.email.toLowerCase()],
            ...data,
            workDays: Array.isArray(data.workDays)
              ? data.workDays
              : [1, 2, 3, 4, 5],
            holidays: Array.isArray(data.holidays) ? data.holidays : [],
          };
        }
      });

      const nextTasks: any[] = [];
      tasksSnap.forEach((d) => {
        nextTasks.push({ id: d.id, ...d.data() });
      });
      nextTasks.sort((a, b) => {
        const da = a.date || "";
        const dbVal = b.date || "";
        return dbVal.localeCompare(da);
      });

      const nextAtt: any[] = [];
      attSnap.forEach((d) => {
        nextAtt.push({ id: d.id, ...d.data() });
      });

      setSettingsMap(nextSettings);
      setTasksList(nextTasks);
      setAttendanceList(nextAtt);
    } catch (error) {
      console.error("Gagal memuat data magang:", error);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    fetchAllInternData();
  }, []);

  useEffect(() => {
    if (!selectedInternEmail && visibleInterns.length > 0) {
      setSelectedInternEmail(visibleInterns[0].email.toLowerCase());
    }
  }, [visibleInterns.length]);

  useEffect(() => {
    const key = selectedInternEmail.toLowerCase();
    if (key && settingsMap[key]) {
      setEditSetting({ ...settingsMap[key] });
      setNewTaskProject(settingsMap[key].project || "");
    }
  }, [selectedInternEmail, settingsMap]);

  // Daftar proyek unik dari projectsList + setting mahasiswa
  const availableProjects: string[] = [];
  projectsList.forEach((p) => {
    if (p.name && availableProjects.indexOf(p.name) === -1) {
      availableProjects.push(p.name);
    }
  });
  Object.keys(settingsMap).forEach((k) => {
    const pName = settingsMap[k].project;
    if (pName && availableProjects.indexOf(pName) === -1) {
      availableProjects.push(pName);
    }
  });

  // Helper statistik per mahasiswa
  const getInternMetrics = (email: string) => {
    const key = email.toLowerCase();
    const setting = settingsMap[key];
    const stats = setting
      ? calculateScheduleStats(setting)
      : {
          totalCalendarDays: 0,
          effectiveWorkDays: 0,
          holidayCount: 0,
          remainingDays: 0,
        };

    const internTasks = tasksList.filter(
      (t) => t.email && t.email.toLowerCase() === key
    );
    const doneTasks = internTasks.filter((t) => t.done).length;
    const taskPercent =
      internTasks.length > 0
        ? Math.round((doneTasks / internTasks.length) * 100)
        : 0;

    const internAtt = attendanceList.filter((a) => {
      if (!a.email || a.email.toLowerCase() !== key) return false;
      if (!setting || !setting.startDate || !setting.endDate) return true;
      if (a.date && a.date.indexOf("-") !== -1) {
        return a.date >= setting.startDate && a.date <= setting.endDate;
      }
      return true;
    });

    const attPercent =
      stats.effectiveWorkDays > 0
        ? Math.min(
            100,
            Math.round((internAtt.length / stats.effectiveWorkDays) * 100)
          )
        : 0;

    return {
      setting,
      stats,
      internTasks,
      doneTasks,
      taskPercent,
      internAtt,
      attPercent,
    };
  };

  // ============================================================================
  // HANDLER SIMPAN JADWAL, LIBUR & PINDAH PROYEK CEPAT
  // ============================================================================
  const handleToggleWorkDay = (dayId: number) => {
    if (!editSetting) return;
    const exists = editSetting.workDays.indexOf(dayId) !== -1;
    const updated = exists
      ? editSetting.workDays.filter((d) => d !== dayId)
      : [...editSetting.workDays, dayId];
    setEditSetting({ ...editSetting, workDays: updated });
  };

  const handleAddHoliday = () => {
    if (!editSetting || !newHolidayDate) {
      alert("Pilih tanggal libur terlebih dahulu!");
      return;
    }
    const exists = editSetting.holidays.some((h) => h.date === newHolidayDate);
    if (exists) {
      alert("Tanggal libur tersebut sudah ada di daftar.");
      return;
    }
    const updated = [
      ...editSetting.holidays,
      { date: newHolidayDate, label: newHolidayLabel.trim() || "Hari Libur" },
    ].sort((a, b) => a.date.localeCompare(b.date));
    setEditSetting({ ...editSetting, holidays: updated });
    setNewHolidayDate("");
    setNewHolidayLabel("");
  };

  const handleRemoveHoliday = (dateStr: string) => {
    if (!editSetting) return;
    setEditSetting({
      ...editSetting,
      holidays: editSetting.holidays.filter((h) => h.date !== dateStr),
    });
  };

  const handleSaveSchedule = async () => {
    if (!editSetting) return;
    try {
      setSavingSchedule(true);
      const docId = editSetting.email.toLowerCase();
      await setDoc(doc(db, "intern_settings", docId), editSetting);
      setSettingsMap({
        ...settingsMap,
        [docId]: editSetting,
      });
      alert("Pengaturan jadwal magang berhasil disimpan!");
    } catch (error) {
      console.error("Gagal menyimpan jadwal:", error);
      alert("Gagal menyimpan jadwal ke database.");
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleApplyScheduleToAll = async () => {
    if (!editSetting) return;
    if (
      !window.confirm(
        "Terapkan Tanggal Mulai, Tanggal Akhir, Hari Masuk, dan Daftar Libur ini ke SEMUA mahasiswa magang?"
      )
    ) {
      return;
    }
    try {
      setSavingSchedule(true);
      const updatedMap = { ...settingsMap };
      for (let i = 0; i < allInterns.length; i++) {
        const key = allInterns[i].email.toLowerCase();
        const existing = updatedMap[key] || buildDefaultSetting(allInterns[i]);
        const merged: InternSetting = {
          ...existing,
          startDate: editSetting.startDate,
          endDate: editSetting.endDate,
          workDays: [...editSetting.workDays],
          holidays: [...editSetting.holidays],
        };
        await setDoc(doc(db, "intern_settings", key), merged);
        updatedMap[key] = merged;
      }
      setSettingsMap(updatedMap);
      alert("Jadwal & daftar libur berhasil diterapkan ke semua mahasiswa!");
    } catch (error) {
      console.error("Gagal menerapkan jadwal ke semua:", error);
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleQuickChangeProject = async (
    intern: any,
    nextProjectRaw: string
  ) => {
    let nextProject = nextProjectRaw;
    if (nextProject === "__NEW_PROJECT__") {
      const customName = window.prompt(
        "Ketik nama proyek baru (contoh: Sanama+ Sudirman 01):"
      );
      if (!customName || !customName.trim()) return;
      nextProject = customName.trim();
    }

    const key = intern.email.toLowerCase();
    const existing = settingsMap[key] || buildDefaultSetting(intern);
    const updated: InternSetting = {
      ...existing,
      project: nextProject,
    };

    try {
      await setDoc(doc(db, "intern_settings", key), updated);
      if (intern.id) {
        try {
          await updateDoc(doc(db, "staff", intern.id), {
            project: nextProject,
          });
        } catch {
          // Abaikan jika dokumen ada di koleksi berbeda
        }
      }
      setSettingsMap((prev) => ({
        ...prev,
        [key]: updated,
      }));
    } catch (error) {
      console.error("Gagal memindahkan proyek:", error);
      alert("Gagal memindahkan proyek mahasiswa.");
    }
  };

  // ============================================================================
  // HANDLER CEKLIS PEKERJAAN HARIAN
  // ============================================================================
  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !selectedInternEmail) return;
    const key = selectedInternEmail.toLowerCase();
    const setting = settingsMap[key];
    try {
      setAddingTask(true);
      await addDoc(collection(db, "intern_tasks"), {
        email: key,
        internName: setting ? setting.name : key,
        project: newTaskProject || (setting ? setting.project : "Umum"),
        date: taskDateFilter,
        title: newTaskTitle.trim(),
        done: false,
        createdAt: serverTimestamp(),
      });
      setNewTaskTitle("");
      await fetchAllInternData();
    } catch (error) {
      console.error("Gagal menambah pekerjaan:", error);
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
      await updateDoc(doc(db, "intern_tasks", task.id), { done: nextDone });
    } catch (error) {
      console.error("Gagal memperbarui ceklis:", error);
      fetchAllInternData();
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm("Hapus daftar pekerjaan ini?")) return;
    try {
      await deleteDoc(doc(db, "intern_tasks", taskId));
      setTasksList(tasksList.filter((t) => t.id !== taskId));
    } catch (error) {
      console.error("Gagal menghapus pekerjaan:", error);
    }
  };

  // ============================================================================
  // FUNGSI EKSPOR LAPORAN AKHIR MAGANG (GOOGLE DOCS / PDF / GOOGLE SHEETS)
  // ============================================================================
  const buildReportHTML = (email: string) => {
    const {
      setting,
      stats,
      internTasks,
      doneTasks,
      taskPercent,
      internAtt,
      attPercent,
    } = getInternMetrics(email);

    if (!setting) return "";

    const workDayNames = DAY_LABELS.filter(
      (d) => setting.workDays.indexOf(d.id) !== -1
    )
      .map((d) => d.full)
      .join(", ");

    const todayIndo = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const taskRows =
      internTasks.length === 0
        ? `<tr><td colspan="4" style="text-align:center;color:#777;">Belum ada catatan pekerjaan harian.</td></tr>`
        : internTasks
            .map(
              (t, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${formatReadableDate(t.date)}</td>
            <td>${t.project || setting.project}</td>
            <td>${t.title}</td>
            <td style="text-align:center;font-weight:bold;color:${
              t.done ? "#047857" : "#b45309"
            };">${t.done ? "Selesai" : "Proses"}</td>
          </tr>`
            )
            .join("");

    const attRows =
      internAtt.length === 0
        ? `<tr><td colspan="4" style="text-align:center;color:#777;">Belum ada data absensi tercatat pada periode ini.</td></tr>`
        : internAtt
            .map(
              (a, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${a.date || "-"}</td>
            <td>${a.timestamp || "-"}</td>
            <td>${a.checkOutTime || "-"}</td>
            <td style="text-align:center;">${a.status || "-"}</td>
          </tr>`
            )
            .join("");

    return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<title>Laporan Magang - ${setting.name}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #171717; margin: 28px 36px; font-size: 12px; line-height: 1.5; }
  .kop { width: 100%; border-bottom: 2px solid #171717; padding-bottom: 12px; margin-bottom: 20px; text-align: center; }
  .kop img { width: 100%; max-height: 150px; object-fit: contain; }
  h2 { text-align: center; font-size: 15px; letter-spacing: 1px; text-transform: uppercase; margin: 12px 0 18px; }
  h3 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; margin: 20px 0 8px; border-bottom: 1px solid #d4d4d4; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #a3a3a3; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background-color: #f5f5f5; font-size: 11px; text-transform: uppercase; }
  .info-table td { border: none; padding: 3px 6px; }
  .summary-box { display: flex; gap: 12px; margin: 12px 0; }
  .summary-item { flex: 1; border: 1px solid #d4d4d4; padding: 8px 10px; background: #fafafa; }
  .sign-area { margin-top: 36px; width: 100%; }
  .sign-box { float: right; width: 240px; text-align: left; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <div class="kop">
    <img src="${LETTERHEAD_URL}" alt="Kop Surat Atelier Duasisi" />
  </div>

  <h2>Laporan Akhir & Evaluasi Magang Mahasiswa</h2>

  <table class="info-table">
    <tr><td style="width:180px;"><strong>Nama Mahasiswa</strong></td><td>: ${
      setting.name
    }</td></tr>
    <tr><td><strong>Email Terdaftar</strong></td><td>: ${
      setting.email
    }</td></tr>
    <tr><td><strong>Institusi / Kampus</strong></td><td>: ${
      setting.campus || "-"
    }</td></tr>
    <tr><td><strong>Penempatan Proyek</strong></td><td>: ${
      setting.project
    }</td></tr>
    <tr><td><strong>Periode Magang</strong></td><td>: ${formatReadableDate(
      setting.startDate
    )} s.d. ${formatReadableDate(setting.endDate)} (${
      stats.totalCalendarDays
    } hari kalender)</td></tr>
    <tr><td><strong>Hari Kerja & Libur</strong></td><td>: ${
      workDayNames || "-"
    } (Hari Kerja Efektif: ${stats.effectiveWorkDays} hari | Libur Khusus: ${
      stats.holidayCount
    } hari)</td></tr>
  </table>

  <h3>1. Ringkasan Kinerja & Kehadiran</h3>
  <table>
    <tr>
      <th>Hari Kerja Efektif</th>
      <th>Total Kehadiran Tercatat</th>
      <th>Persentase Kehadiran</th>
      <th>Pekerjaan Harian Selesai</th>
      <th>Progres Pekerjaan</th>
    </tr>
    <tr>
      <td style="text-align:center;">${stats.effectiveWorkDays} Hari</td>
      <td style="text-align:center;">${internAtt.length} Hari</td>
      <td style="text-align:center;"><strong>${attPercent}%</strong></td>
      <td style="text-align:center;">${doneTasks} / ${
      internTasks.length
    } Tugas</td>
      <td style="text-align:center;"><strong>${taskPercent}%</strong></td>
    </tr>
  </table>

  <h3>2. Rincian Ceklis Perkembangan Pekerjaan Harian</h3>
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

  <h3>3. Riwayat Absensi Harian</h3>
  <table>
    <thead>
      <tr>
        <th style="width:36px;text-align:center;">No</th>
        <th style="width:110px;">Tanggal</th>
        <th>Waktu Check-In</th>
        <th>Waktu Check-Out</th>
        <th style="width:90px;text-align:center;">Status</th>
      </tr>
    </thead>
    <tbody>${attRows}</tbody>
  </table>

  ${
    setting.notes
      ? `<h3>4. Catatan Evaluasi Principal</h3><p style="border:1px solid #d4d4d4;padding:10px;background:#fafafa;">${setting.notes}</p>`
      : ""
  }

  <div class="sign-area">
    <div class="sign-box">
      <p>Pekanbaru, ${todayIndo}</p>
      <p><strong>Atelier Duasisi</strong></p>
      <br /><br /><br />
      <p style="margin-bottom:0;"><strong><u>Ar. M. Iswandi, ST., IAI.</u></strong></p>
      <p style="margin-top:2px;color:#555;">Principal Architect</p>
    </div>
  </div>
</body>
</html>`;
  };

  const handleExportGoogleDoc = (email: string) => {
    const setting = settingsMap[email.toLowerCase()];
    if (!setting) return;
    const html = buildReportHTML(email);
    const blob = new Blob(["\ufeff", html], {
      type: "application/msword;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Laporan_Magang_${setting.name.replace(/\s+/g, "_")}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintPDF = (email: string) => {
    const html = buildReportHTML(email);
    const win = window.open("", "_blank");
    if (!win) {
      alert("Izinkan pop-up browser agar halaman cetak dapat dibuka.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    setTimeout(() => {
      win.focus();
      win.print();
    }, 800);
  };

  const handleExportGoogleSheetCSV = (email: string) => {
    const {
      setting,
      stats,
      internTasks,
      doneTasks,
      taskPercent,
      internAtt,
      attPercent,
    } = getInternMetrics(email);
    if (!setting) return;

    const esc = (val: any) =>
      `"${String(val === undefined || val === null ? "" : val).replace(
        /"/g,
        '""'
      )}"`;

    const lines: string[] = [];
    lines.push([esc("LAPORAN MAGANG ATELIER DUASISI")].join(","));
    lines.push([esc("Nama Mahasiswa"), esc(setting.name)].join(","));
    lines.push([esc("Email"), esc(setting.email)].join(","));
    lines.push([esc("Kampus"), esc(setting.campus)].join(","));
    lines.push([esc("Proyek"), esc(setting.project)].join(","));
    lines.push(
      [
        esc("Periode Magang"),
        esc(`${setting.startDate} s.d. ${setting.endDate}`),
      ].join(",")
    );
    lines.push(
      [esc("Hari Kerja Efektif"), esc(`${stats.effectiveWorkDays} hari`)].join(
        ","
      )
    );
    lines.push(
      [
        esc("Total Kehadiran"),
        esc(`${internAtt.length} hari (${attPercent}%)`),
      ].join(",")
    );
    lines.push(
      [
        esc("Progres Pekerjaan Harian"),
        esc(`${doneTasks}/${internTasks.length} (${taskPercent}%)`),
      ].join(",")
    );
    lines.push("");
    lines.push(
      [
        esc("DAFTAR PEKERJAAN HARIAN"),
        esc("Tanggal"),
        esc("Proyek"),
        esc("Uraian Pekerjaan"),
        esc("Status"),
      ].join(",")
    );
    internTasks.forEach((t, idx) => {
      lines.push(
        [
          esc(idx + 1),
          esc(t.date),
          esc(t.project || setting.project),
          esc(t.title),
          esc(t.done ? "Selesai" : "Proses"),
        ].join(",")
      );
    });
    lines.push("");
    lines.push(
      [
        esc("RIWAYAT ABSENSI"),
        esc("Tanggal"),
        esc("Check-In"),
        esc("Check-Out"),
        esc("Status"),
      ].join(",")
    );
    internAtt.forEach((a, idx) => {
      lines.push(
        [
          esc(idx + 1),
          esc(a.date),
          esc(a.timestamp),
          esc(a.checkOutTime || "-"),
          esc(a.status),
        ].join(",")
      );
    });

    const csvContent = "\ufeff" + lines.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Rekap_Magang_${setting.name.replace(/\s+/g, "_")}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Filter mahasiswa berdasarkan proyek terpilih
  const filteredInterns = visibleInterns.filter((intern) => {
    if (selectedProjectFilter === "all") return true;
    const setting = settingsMap[intern.email.toLowerCase()];
    const proj = setting ? setting.project : intern.project;
    return proj === selectedProjectFilter;
  });

  // Tugas untuk tampilan Ceklis Harian
  const activeInternKey = selectedInternEmail.toLowerCase();
  const activeInternTasks = tasksList.filter((t) => {
    if (!t.email || t.email.toLowerCase() !== activeInternKey) return false;
    if (!showAllTaskDates && t.date !== taskDateFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* SUB-NAVIGASI TAB MAGANG */}
      <div className="bg-white border border-neutral-200 p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h3 className="text-base font-semibold text-neutral-900">
            Manajemen & Evaluasi Staff Magang
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Pantau jadwal, progres per proyek, ceklis harian, dan ekspor laporan
            akhir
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
            Progres Proyek & Tim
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
          <button
            onClick={() => setSubTab("schedule")}
            className={`px-3.5 py-2 text-xs uppercase tracking-wider cursor-pointer transition-all ${
              subTab === "schedule"
                ? "bg-neutral-900 text-white font-semibold"
                : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
            }`}
          >
            Jadwal & Ekspor Laporan
          </button>
        </div>
      </div>

      {loadingData && (
        <div className="text-center py-6 text-xs text-neutral-400">
          Memuat data magang...
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 1: PROGRES PER PROYEK & PER MAHASISWA                         */}
      {/* ===================================================================== */}
      {subTab === "overview" && (
        <div className="space-y-6">
          {/* Filter Proyek */}
          {isPrincipal && (
            <div className="bg-white border border-neutral-200 p-4 flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-neutral-600 flex items-center gap-1.5">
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
          )}

          {/* Ringkasan Progres Per Proyek (Berdasarkan Tugas Mahasiswa) */}
          {isPrincipal && selectedProjectFilter === "all" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {availableProjects.map((projName) => {
                const members = allInterns.filter((i) => {
                  const s = settingsMap[i.email.toLowerCase()];
                  return (s ? s.project : i.project) === projName;
                });
                if (members.length === 0) return null;
                const projTasks = tasksList.filter(
                  (t) => t.project === projName
                );
                const projDone = projTasks.filter((t) => t.done).length;
                const projPct =
                  projTasks.length > 0
                    ? Math.round((projDone / projTasks.length) * 100)
                    : 0;

                return (
                  <div
                    key={projName}
                    className="bg-white border border-neutral-200 p-5 space-y-3"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-neutral-400">
                          Proyek Magang
                        </span>
                        <h4 className="text-sm font-semibold text-neutral-900 mt-0.5">
                          {projName}
                        </h4>
                      </div>
                      <Briefcase size={16} className="text-neutral-400" />
                    </div>
                    <p className="text-xs text-neutral-500">
                      Tim: {members.map((m) => m.name.split(" ")[0]).join(", ")}
                    </p>
                    <div>
                      <div className="flex justify-between text-xs text-neutral-600 mb-1">
                        <span>
                          Tugas: {projDone}/{projTasks.length}
                        </span>
                        <span className="font-semibold">{projPct}%</span>
                      </div>
                      <div className="w-full bg-neutral-200 h-1.5">
                        <div
                          className="bg-neutral-900 h-full transition-all"
                          style={{ width: `${projPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Kartu Progres Per Mahasiswa Magang */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredInterns.map((intern) => {
              const key = intern.email.toLowerCase();
              const {
                setting,
                stats,
                internTasks,
                doneTasks,
                taskPercent,
                internAtt,
                attPercent,
              } = getInternMetrics(key);

              return (
                <div
                  key={intern.id}
                  className="bg-white border border-neutral-200 p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-4">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h4 className="text-base font-semibold text-neutral-900">
                          {intern.name}
                        </h4>
                        <p className="text-xs text-neutral-500">
                          {setting?.campus || "Universitas Riau"} •{" "}
                          {intern.role}
                        </p>
                      </div>
                      {isPrincipal ? (
                        <select
                          value={setting?.project || intern.project}
                          onChange={(e) =>
                            void handleQuickChangeProject(
                              intern,
                              e.target.value
                            )
                          }
                          title="Klik untuk memindahkan/menukar proyek magang"
                          className="text-[10px] uppercase tracking-wider px-2.5 py-1 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 text-neutral-900 font-semibold shrink-0 cursor-pointer focus:outline-none focus:border-neutral-900"
                        >
                          {Array.from(
                            new Set([
                              ...availableProjects,
                              setting?.project || intern.project,
                            ])
                          )
                            .filter(Boolean)
                            .map((projName) => (
                              <option key={projName} value={projName}>
                                {projName}
                              </option>
                            ))}
                          <option value="__NEW_PROJECT__">
                            + Ketik Nama Proyek Baru...
                          </option>
                        </select>
                      ) : (
                        <span className="text-[10px] uppercase tracking-wider px-2.5 py-1 bg-neutral-100 border border-neutral-200 text-neutral-800 shrink-0">
                          {setting?.project || intern.project}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center bg-neutral-50 border border-neutral-200 p-3">
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Hari Efektif
                        </span>
                        <span className="text-sm font-semibold text-neutral-900">
                          {stats.effectiveWorkDays} Hr
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Sisa Hari
                        </span>
                        <span className="text-sm font-semibold text-neutral-900">
                          {stats.remainingDays} Hr
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-neutral-400">
                          Kehadiran
                        </span>
                        <span className="text-sm font-semibold text-emerald-700">
                          {internAtt.length} Hr ({attPercent}%)
                        </span>
                      </div>
                    </div>

                    <div className="text-xs text-neutral-500 flex items-center gap-1.5">
                      <Calendar size={13} />
                      <span>
                        Periode:{" "}
                        {setting
                          ? `${formatReadableDate(
                              setting.startDate
                            )} – ${formatReadableDate(setting.endDate)}`
                          : "Belum diatur"}
                      </span>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs text-neutral-600 mb-1">
                        <span>
                          Progres Ceklis Pekerjaan ({doneTasks}/
                          {internTasks.length})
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

                  <div className="pt-4 border-t border-neutral-200 flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        setSelectedInternEmail(key);
                        setSubTab("checklist");
                      }}
                      className="text-[10px] uppercase tracking-wider px-3 py-1.5 bg-neutral-900 text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      Buka Ceklis
                    </button>
                    {isPrincipal && (
                      <>
                        <button
                          onClick={() => {
                            setSelectedInternEmail(key);
                            setSubTab("schedule");
                          }}
                          className="text-[10px] uppercase tracking-wider px-3 py-1.5 border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                        >
                          Atur Jadwal
                        </button>
                        <button
                          onClick={() => handleExportGoogleDoc(key)}
                          className="text-[10px] uppercase tracking-wider px-3 py-1.5 border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 flex items-center gap-1 cursor-pointer"
                        >
                          <FileText size={12} /> Doc
                        </button>
                        <button
                          onClick={() => handleExportGoogleSheetCSV(key)}
                          className="text-[10px] uppercase tracking-wider px-3 py-1.5 border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet size={12} /> Sheet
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
                  Mahasiswa Magang
                </label>
                <select
                  value={selectedInternEmail}
                  onChange={(e) => setSelectedInternEmail(e.target.value)}
                  disabled={!isPrincipal}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white disabled:bg-neutral-100"
                >
                  {visibleInterns.map((i) => (
                    <option key={i.email} value={i.email.toLowerCase()}>
                      {i.name} (
                      {settingsMap[i.email.toLowerCase()]?.project || i.project}
                      )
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

            {/* Form Tambah Item Pekerjaan Harian */}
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
                  placeholder="Tambah list pekerjaan harian (contoh: Revisi denah lantai 2 & potongan A-A)..."
                  className="w-full px-4 py-2.5 border border-neutral-300 text-sm focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div className="md:col-span-3">
                <select
                  value={newTaskProject}
                  onChange={(e) => setNewTaskProject(e.target.value)}
                  className="w-full px-3 py-2.5 border border-neutral-300 text-sm bg-white"
                >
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
                  disabled={addingTask}
                  className="w-full bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-2.5 text-xs uppercase tracking-wider font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus size={15} />{" "}
                  {addingTask ? "Menambah..." : "Tambah List"}
                </button>
              </div>
            </form>
          </div>

          {/* Daftar Ceklis */}
          <div className="bg-white border border-neutral-200">
            <div className="p-5 border-b border-neutral-200 flex justify-between items-center">
              <h4 className="text-sm font-semibold text-neutral-900">
                Daftar Ceklis{" "}
                {showAllTaskDates
                  ? "(Semua Tanggal)"
                  : `(${formatReadableDate(taskDateFilter)})`}
              </h4>
              <span className="text-xs text-neutral-500">
                Selesai: {activeInternTasks.filter((t) => t.done).length} /{" "}
                {activeInternTasks.length}
              </span>
            </div>

            <div className="divide-y divide-neutral-200">
              {activeInternTasks.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-400">
                  Belum ada list pekerjaan pada tanggal ini. Tambahkan pekerjaan
                  baru di atas.
                </div>
              ) : (
                activeInternTasks.map((task) => (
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
      {/* SUB-TAB 3: PENGATURAN JADWAL, LIBUR & EKSPOR LAPORAN                  */}
      {/* ===================================================================== */}
      {subTab === "schedule" && editSetting && (
        <div className="space-y-6">
          {/* Pilih Mahasiswa & Tombol Ekspor */}
          <div className="bg-white border border-neutral-200 p-6 space-y-5">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 pb-5 border-b border-neutral-200">
              <div className="w-full md:w-1/2">
                <label className="block text-xs text-neutral-600 mb-1">
                  Pilih Mahasiswa Magang
                </label>
                <select
                  value={selectedInternEmail}
                  onChange={(e) => setSelectedInternEmail(e.target.value)}
                  disabled={!isPrincipal}
                  className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white disabled:bg-neutral-100"
                >
                  {visibleInterns.map((i) => (
                    <option key={i.email} value={i.email.toLowerCase()}>
                      {i.name} — {i.email}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleExportGoogleDoc(editSetting.email)}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-3.5 py-2 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={14} /> Ekspor Google Docs (.doc)
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintPDF(editSetting.email)}
                  className="border border-neutral-900 text-neutral-900 hover:bg-neutral-100 px-3.5 py-2 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer size={14} /> Cetak / PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleExportGoogleSheetCSV(editSetting.email)}
                  className="border border-emerald-700 text-emerald-800 hover:bg-emerald-50 px-3.5 py-2 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet size={14} /> Ekspor Google Sheets (.csv)
                </button>
              </div>
            </div>

            {/* Form Setting Durasi & Penempatan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Asal Kampus / Institusi
                </label>
                <input
                  type="text"
                  disabled={!isPrincipal}
                  value={editSetting.campus}
                  onChange={(e) =>
                    setEditSetting({ ...editSetting, campus: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-neutral-300 text-sm disabled:bg-neutral-100"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Penempatan Proyek
                </label>
                <select
                  disabled={!isPrincipal}
                  value={editSetting.project}
                  onChange={(e) =>
                    setEditSetting({ ...editSetting, project: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-neutral-300 text-sm bg-white disabled:bg-neutral-100"
                >
                  {availableProjects.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Tanggal Mulai Magang
                </label>
                <input
                  type="date"
                  disabled={!isPrincipal}
                  value={editSetting.startDate}
                  onChange={(e) =>
                    setEditSetting({
                      ...editSetting,
                      startDate: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-neutral-300 text-sm disabled:bg-neutral-100"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-600 mb-1">
                  Tanggal Akhir Magang
                </label>
                <input
                  type="date"
                  disabled={!isPrincipal}
                  value={editSetting.endDate}
                  onChange={(e) =>
                    setEditSetting({ ...editSetting, endDate: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-neutral-300 text-sm disabled:bg-neutral-100"
                />
              </div>
            </div>

            {/* Pengaturan Hari Masuk Rutin */}
            <div>
              <label className="block text-xs text-neutral-600 mb-2">
                Hari Masuk Kerja Rutin (Klik untuk aktif/libur rutin)
              </label>
              <div className="flex flex-wrap gap-2">
                {DAY_LABELS.map((d) => {
                  const active = editSetting.workDays.indexOf(d.id) !== -1;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      disabled={!isPrincipal}
                      onClick={() => handleToggleWorkDay(d.id)}
                      className={`px-3.5 py-2 text-xs border transition-all cursor-pointer disabled:cursor-default ${
                        active
                          ? "bg-neutral-900 text-white border-neutral-900 font-semibold"
                          : "bg-neutral-50 text-neutral-400 border-neutral-300"
                      }`}
                    >
                      {d.full}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pengaturan Tanggal Libur Khusus / Tanggal Merah */}
            <div className="pt-4 border-t border-neutral-200 space-y-3">
              <label className="block text-xs font-semibold text-neutral-800">
                Daftar Hari Libur / Tanggal Merah (Sesuai Tanggal & Tahun)
              </label>

              {isPrincipal && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <div className="md:col-span-4">
                    <input
                      type="date"
                      value={newHolidayDate}
                      onChange={(e) => setNewHolidayDate(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 text-sm"
                    />
                  </div>
                  <div className="md:col-span-5">
                    <input
                      type="text"
                      value={newHolidayLabel}
                      onChange={(e) => setNewHolidayLabel(e.target.value)}
                      placeholder="Keterangan (contoh: Libur Tahun Baru / Cuti Bersama)"
                      className="w-full px-3 py-2 border border-neutral-300 text-sm"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <button
                      type="button"
                      onClick={handleAddHoliday}
                      className="w-full bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 text-neutral-900 px-3 py-2 text-xs uppercase tracking-wider cursor-pointer"
                    >
                      + Tambah Libur
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {editSetting.holidays.length === 0 ? (
                  <span className="text-xs text-neutral-400">
                    Belum ada tanggal libur khusus yang ditambahkan.
                  </span>
                ) : (
                  editSetting.holidays.map((h) => (
                    <span
                      key={h.date}
                      className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs"
                    >
                      <strong>{formatReadableDate(h.date)}</strong> ({h.label})
                      {isPrincipal && (
                        <button
                          type="button"
                          onClick={() => handleRemoveHoliday(h.date)}
                          className="text-rose-500 hover:text-rose-800 cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Ringkasan Kalkulasi Otomatis */}
            {(() => {
              const calc = calculateScheduleStats(editSetting);
              return (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-neutral-50 border border-neutral-200 p-4 text-center">
                  <div>
                    <span className="block text-[10px] uppercase text-neutral-400">
                      Durasi Kalender
                    </span>
                    <span className="text-base font-semibold text-neutral-900">
                      {calc.totalCalendarDays} Hari
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-neutral-400">
                      Hari Kerja Efektif
                    </span>
                    <span className="text-base font-semibold text-emerald-700">
                      {calc.effectiveWorkDays} Hari
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-neutral-400">
                      Libur Khusus
                    </span>
                    <span className="text-base font-semibold text-rose-600">
                      {calc.holidayCount} Hari
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-neutral-400">
                      Sisa Hari Kerja
                    </span>
                    <span className="text-base font-semibold text-neutral-900">
                      {calc.remainingDays} Hari
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Catatan Evaluasi Akhir (Muncul di Laporan Ekspor) */}
            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Catatan Evaluasi Principal (Akan Tercetak di Laporan Akhir)
              </label>
              <textarea
                rows={3}
                disabled={!isPrincipal}
                value={editSetting.notes}
                onChange={(e) =>
                  setEditSetting({ ...editSetting, notes: e.target.value })
                }
                placeholder="Tuliskan penilaian sikap, ketepatan gambar kerja, atau rekomendasi akhir magang..."
                className="w-full px-3 py-2 border border-neutral-300 text-sm disabled:bg-neutral-100"
              />
            </div>

            {/* Tombol Simpan */}
            {isPrincipal && (
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSaveSchedule}
                  disabled={savingSchedule}
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-5 py-2.5 text-xs uppercase tracking-wider font-medium flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save size={14} />{" "}
                  {savingSchedule ? "Menyimpan..." : "Simpan Pengaturan"}
                </button>
                <button
                  type="button"
                  onClick={handleApplyScheduleToAll}
                  disabled={savingSchedule}
                  className="border border-neutral-400 hover:bg-neutral-100 text-neutral-800 px-4 py-2.5 text-xs uppercase tracking-wider font-medium cursor-pointer disabled:opacity-50"
                >
                  Terapkan Jadwal & Libur ke Semua Magang
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
