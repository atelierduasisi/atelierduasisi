import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Send,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertCircle,
  FolderKanban,
  FileText,
  Image as ImageIcon,
  Link2,
  Trash2,
  Lock,
  ExternalLink,
  Calendar,
} from "lucide-react";
import { db } from "./firebase";
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  query,
  where,
  onSnapshot,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { inferWorkflowPhase, getWorkflowPhaseDef } from "./ProjectHubModal";

interface MemberInfo {
  name: string;
  email: string;
  role?: string;
  project?: string;
  photoUrl?: string;
}

interface MemberDetailModalProps {
  member: MemberInfo;
  currentUser: any;
  senderName: string;
  isPrincipal: boolean;
  projectsList: any[];
  initialTab?: "attendance" | "progress" | "chat";
  onClose: () => void;
  onOpenProject?: (projectId: string) => void;
}

function getInitials(name: string): string {
  const parts = (name || "").trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "TM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getCurrentMonthStr(): string {
  const d = new Date();
  const m = d.getMonth() + 1;
  return `${d.getFullYear()}-${m < 10 ? "0" + m : m}`;
}

function formatDateIndo(isoDate: string): string {
  if (!isoDate || isoDate.indexOf("-") === -1) return isoDate || "-";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function compressPrivatePhoto(file: File): Promise<string> {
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
        if (!ctx) return reject(new Error("Canvas tidak tersedia"));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length > 400000 && quality > 0.35) {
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

export default function MemberDetailModal({
  member,
  currentUser,
  senderName,
  isPrincipal,
  projectsList,
  initialTab,
  onClose,
  onOpenProject,
}: MemberDetailModalProps) {
  const myEmail = (currentUser?.email || "").toLowerCase();
  const memberEmailLower = (member.email || "").toLowerCase();
  const memberNameLower = (member.name || "").toLowerCase().trim();

  // Kunci keamanan UI: non-Admin hanya boleh membuka data/chat miliknya sendiri
  const isAllowed = isPrincipal || myEmail === memberEmailLower;

  const [tab, setTab] = useState<"attendance" | "progress" | "chat">(
    initialTab || (isPrincipal ? "attendance" : "chat")
  );

  // State Absensi per Orang
  const [attendanceLogs, setAttendanceLogs] = useState<any[]>([]);
  const [loadingAttendance, setLoadingAttendance] = useState(true);
  const [monthFilter, setMonthFilter] = useState<string>(getCurrentMonthStr());

  // State Laporan Harian per Orang
  const [memberReports, setMemberReports] = useState<any[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);

  // State Chat Pribadi 1-on-1
  const [privateMsgs, setPrivateMsgs] = useState<any[]>([]);
  const [loadingChat, setLoadingChat] = useState(true);
  const [msgText, setMsgText] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState("");
  const [attachLink, setAttachLink] = useState("");
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [sending, setSending] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // 1. Muat Riwayat Absensi Real-time Khusus Anggota Ini
  useEffect(() => {
    if (!isAllowed || !memberEmailLower) return;
    setLoadingAttendance(true);
    const q = query(
      collection(db, "attendance"),
      where("email", "==", memberEmailLower)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: any[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        list.sort((a, b) =>
          String(b.date || "").localeCompare(String(a.date || ""))
        );
        setAttendanceLogs(list);
        setLoadingAttendance(false);
      },
      (err) => {
        console.error("Gagal memuat riwayat absensi anggota:", err);
        setLoadingAttendance(false);
      }
    );
    return () => unsub();
  }, [isAllowed, memberEmailLower]);

  // 2. Muat Laporan Desain Harian Khusus Anggota Ini
  useEffect(() => {
    if (!isAllowed || !memberEmailLower) return;
    let active = true;
    const loadReports = async () => {
      try {
        setLoadingReports(true);
        const snap = await getDocs(collection(db, "daily_reports"));
        const list: any[] = [];
        snap.forEach((d) => {
          const r = d.data() as any;
          const repEmail = (r.email || "").toLowerCase();
          const repName = (r.name || "").toLowerCase().trim();
          const isMatch =
            (repEmail && repEmail === memberEmailLower) ||
            repName === memberNameLower ||
            repName === memberEmailLower ||
            (memberNameLower.length >= 5 &&
              repName.indexOf(memberNameLower) !== -1) ||
            (repName.length >= 5 && memberNameLower.indexOf(repName) !== -1);
          if (isMatch) {
            list.push({ id: d.id, ...r });
          }
        });
        list.sort((a, b) => {
          const tA =
            a.createdAt && a.createdAt.seconds ? a.createdAt.seconds : 0;
          const tB =
            b.createdAt && b.createdAt.seconds ? b.createdAt.seconds : 0;
          return tB - tA;
        });
        if (active) setMemberReports(list);
      } catch (err) {
        console.error("Gagal memuat laporan harian anggota:", err);
      } finally {
        if (active) setLoadingReports(false);
      }
    };
    void loadReports();
    return () => {
      active = false;
    };
  }, [isAllowed, memberEmailLower, memberNameLower]);

  // 3. Muat Chat Pribadi 1-on-1 (Principal <-> Anggota) Real-time
  useEffect(() => {
    if (!isAllowed || !memberEmailLower) return;
    setLoadingChat(true);
    const q = query(
      collection(db, "private_chats"),
      where("memberEmail", "==", memberEmailLower)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: any[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
        setPrivateMsgs(list);
        setLoadingChat(false);
      },
      (err) => {
        console.error("Gagal memuat chat pribadi:", err);
        setLoadingChat(false);
      }
    );
    return () => unsub();
  }, [isAllowed, memberEmailLower]);

  useEffect(() => {
    if (tab === "chat" && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [privateMsgs.length, tab]);

  if (!isAllowed) return null;

  // Filter Proyek yang Dipegang Anggota Ini
  const memberProjects = projectsList.filter((p) => {
    const assigned: string[] = Array.isArray(p.assignedEmails)
      ? p.assignedEmails.map((em: string) => (em || "").toLowerCase())
      : [];
    if (assigned.indexOf(memberEmailLower) !== -1) return true;
    if (assigned.length === 0) {
      const teamParts = (p.team || "")
        .toLowerCase()
        .split(/[,&]+/)
        .map((s: string) => s.trim())
        .filter((s: string) => s.length >= 3);
      return teamParts.some((part: string) => {
        if (part === "muhammad" || part === "tim studio utama") return false;
        return (
          memberNameLower.indexOf(part) !== -1 ||
          part.indexOf(memberNameLower) !== -1
        );
      });
    }
    return false;
  });

  // Filter Absensi Berdasarkan Bulan
  const availableMonths: string[] = [];
  attendanceLogs.forEach((log) => {
    const ym = String(log.date || "").slice(0, 7);
    if (ym && ym.length === 7 && availableMonths.indexOf(ym) === -1) {
      availableMonths.push(ym);
    }
  });
  const currentYm = getCurrentMonthStr();
  if (availableMonths.indexOf(currentYm) === -1) {
    availableMonths.unshift(currentYm);
  }

  const filteredAttendance =
    monthFilter === "all"
      ? attendanceLogs
      : attendanceLogs.filter(
          (log) => String(log.date || "").slice(0, 7) === monthFilter
        );

  const countHadir = filteredAttendance.filter(
    (l) => l.status === "Hadir" || l.status === "Selesai"
  ).length;
  const countIzin = filteredAttendance.filter(
    (l) => l.status === "Izin"
  ).length;

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const compressed = await compressPrivatePhoto(file);
      setPendingPhoto(compressed);
    } catch (err) {
      console.error(err);
      alert("Gagal memproses foto. Gunakan format JPG, PNG, atau WEBP.");
    }
    e.target.value = "";
  };

  const handleSendPrivateMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim() && !pendingPhoto && !attachLink.trim()) return;
    try {
      setSending(true);
      const now = new Date();
      await addDoc(collection(db, "private_chats"), {
        memberEmail: memberEmailLower,
        memberName: member.name,
        senderEmail: myEmail,
        senderName,
        senderRole: isPrincipal ? "Principal" : member.role || "Staff / Magang",
        text: msgText.trim(),
        imageData: pendingPhoto || "",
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
      setMsgText("");
      setPendingPhoto("");
      setAttachLink("");
      setShowLinkInput(false);
    } catch (err) {
      console.error("Gagal mengirim pesan pribadi:", err);
      alert("Gagal mengirim pesan pribadi. Coba lagi.");
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMsg = async (msgId: string) => {
    if (!window.confirm("Hapus pesan pribadi ini?")) return;
    try {
      await deleteDoc(doc(db, "private_chats", msgId));
    } catch (err) {
      console.error("Gagal menghapus pesan:", err);
    }
  };

  const renderStatusPill = (status: string) => {
    if (status === "Hadir") {
      return (
        <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200">
          Sedang Bekerja
        </span>
      );
    }
    if (status === "Selesai") {
      return (
        <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 bg-neutral-100 text-neutral-700 border border-neutral-300">
          Hadir (Selesai)
        </span>
      );
    }
    if (status === "Izin") {
      return (
        <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 bg-rose-50 text-rose-800 border border-rose-200">
          Izin Tidak Hadir
        </span>
      );
    }
    return (
      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-neutral-100 text-neutral-500 border border-neutral-200">
        {status || "-"}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-2 md:p-5">
      <div className="bg-white border border-neutral-300 w-full max-w-4xl h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* HEADER PROFIL ANGGOTA */}
        <div className="p-4 md:p-5 border-b border-neutral-200 bg-neutral-50 space-y-3 shrink-0">
          <div className="flex justify-between items-start gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {member.photoUrl ? (
                <img
                  src={member.photoUrl}
                  alt={member.name}
                  className="w-12 h-12 rounded-full object-cover border border-neutral-300 shrink-0"
                />
              ) : (
                <span className="w-12 h-12 rounded-full bg-neutral-900 text-white text-sm font-semibold flex items-center justify-center shrink-0">
                  {getInitials(member.name)}
                </span>
              )}
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400 block">
                  {isPrincipal
                    ? "Data Personal & Evaluasi Anggota"
                    : "Ruang Pribadi dengan Principal"}
                </span>
                <h3 className="text-base md:text-lg font-semibold text-neutral-900 truncate">
                  {isPrincipal
                    ? member.name
                    : "Ar. M. Iswandi, ST., IAI. (Principal)"}
                </h3>
                <p className="text-xs text-neutral-500 truncate">
                  {isPrincipal
                    ? `${member.role || "Tim Studio"} • ${member.email}`
                    : `Akun Anda: ${member.name} (${member.email})`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-neutral-500 hover:text-neutral-900 cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          {/* SUB-TAB NAVIGASI */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setTab("attendance")}
              className={`px-3.5 py-2 text-[11px] uppercase tracking-wider font-medium inline-flex items-center gap-1.5 cursor-pointer border ${
                tab === "attendance"
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
              }`}
            >
              <Calendar size={13} /> Absensi ({attendanceLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("progress")}
              className={`px-3.5 py-2 text-[11px] uppercase tracking-wider font-medium inline-flex items-center gap-1.5 cursor-pointer border ${
                tab === "progress"
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
              }`}
            >
              <FolderKanban size={13} /> Progres & Laporan (
              {memberProjects.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`px-3.5 py-2 text-[11px] uppercase tracking-wider font-medium inline-flex items-center gap-1.5 cursor-pointer border ${
                tab === "chat"
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-100"
              }`}
            >
              <Lock size={12} /> Chat Pribadi ({privateMsgs.length})
            </button>
          </div>
        </div>

        {/* ================================================================ */}
        {/* TAB 1: RIWAYAT ABSENSI & IZIN PER ORANG                          */}
        {/* ================================================================ */}
        {tab === "attendance" && (
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 bg-neutral-50">
            <div className="flex flex-wrap justify-between items-center gap-3 bg-white border border-neutral-200 p-4">
              <div>
                <h4 className="text-sm font-semibold text-neutral-900">
                  Rekap Kehadiran — {member.name}
                </h4>
                <p className="text-xs text-neutral-500">
                  Pilih bulan untuk melihat detail absen masuk, pulang, dan
                  izin.
                </p>
              </div>
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="px-3 py-1.5 border border-neutral-300 text-xs bg-neutral-50 cursor-pointer"
              >
                <option value="all">Semua Riwayat</option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    Bulan: {ym}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white border border-neutral-200 p-4">
                <span className="text-[10px] uppercase tracking-wider text-emerald-700 font-semibold">
                  Total Hadir
                </span>
                <p className="text-2xl font-light text-emerald-700 mt-1">
                  {countHadir}{" "}
                  <span className="text-xs text-neutral-400">Hari</span>
                </p>
              </div>
              <div className="bg-white border border-neutral-200 p-4">
                <span className="text-[10px] uppercase tracking-wider text-rose-700 font-semibold">
                  Total Izin
                </span>
                <p className="text-2xl font-light text-rose-700 mt-1">
                  {countIzin}{" "}
                  <span className="text-xs text-neutral-400">Hari</span>
                </p>
              </div>
              <div className="bg-white border border-neutral-200 p-4">
                <span className="text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
                  Total Tercatat
                </span>
                <p className="text-2xl font-light text-neutral-900 mt-1">
                  {filteredAttendance.length}{" "}
                  <span className="text-xs text-neutral-400">Hari</span>
                </p>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 divide-y divide-neutral-200">
              {loadingAttendance ? (
                <div className="p-8 text-center text-xs text-neutral-400">
                  Memuat riwayat absensi...
                </div>
              ) : filteredAttendance.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-400">
                  Belum ada catatan absensi pada periode ini.
                </div>
              ) : (
                filteredAttendance.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 hover:bg-neutral-50"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-neutral-900">
                        {formatDateIndo(log.date)}
                      </p>
                      {log.status === "Izin" ? (
                        <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 inline-block">
                          <AlertCircle
                            size={12}
                            className="inline mr-1 -mt-0.5"
                          />
                          <strong>Alasan:</strong>{" "}
                          {log.reason || "Tidak ada keterangan"}
                        </p>
                      ) : (
                        <p className="text-xs text-neutral-500 flex items-center gap-3">
                          <span>
                            <Clock size={11} className="inline mr-1" />
                            Masuk: {log.checkInTime || log.timestamp || "-"}
                          </span>
                          {log.checkOutTime && (
                            <span>• Pulang: {log.checkOutTime}</span>
                          )}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0">
                      {renderStatusPill(log.status)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: PROGRES PROYEK & LAPORAN HARIAN PER ORANG                 */}
        {/* ================================================================ */}
        {tab === "progress" && (
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 bg-neutral-50">
            {/* BAGIAN A: PROYEK YANG DIPEGANG */}
            <div className="space-y-3">
              <h4 className="text-xs uppercase tracking-wider font-semibold text-neutral-600">
                Proyek yang Dipegang ({memberProjects.length})
              </h4>
              {memberProjects.length === 0 ? (
                <div className="bg-white border border-neutral-200 p-6 text-center text-xs text-neutral-400">
                  Belum ada proyek yang ditugaskan khusus ke {member.name}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {memberProjects.map((proj) => {
                    const phaseDef = getWorkflowPhaseDef(
                      inferWorkflowPhase(proj)
                    );
                    const tasksArr = Array.isArray(proj.tasks)
                      ? proj.tasks
                      : [];
                    const doneTasks = tasksArr.filter(
                      (t: any) => t.status === "done"
                    ).length;
                    const updatedByMember = tasksArr.filter(
                      (t: any) =>
                        t.updatedBy &&
                        String(t.updatedBy)
                          .toLowerCase()
                          .indexOf(memberNameLower) !== -1
                    ).length;

                    return (
                      <div
                        key={proj.id}
                        className="bg-white border border-neutral-200 p-4 space-y-3"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <span
                              className={`text-[9px] uppercase tracking-wider px-2 py-0.5 border font-semibold ${phaseDef.badgeClass}`}
                            >
                              {phaseDef.step} • {phaseDef.shortTitle}
                            </span>
                            <h5 className="text-sm font-semibold text-neutral-900 mt-1.5">
                              {proj.name}
                            </h5>
                            <p className="text-[11px] text-neutral-500">
                              {proj.packageLabel || proj.category}
                            </p>
                          </div>
                          {onOpenProject && (
                            <button
                              type="button"
                              onClick={() => onOpenProject(proj.id)}
                              className="text-[10px] uppercase tracking-wider px-2.5 py-1 border border-neutral-900 text-neutral-900 hover:bg-neutral-900 hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              Buka <ExternalLink size={11} />
                            </button>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-neutral-600 truncate pr-2">
                              {proj.status}
                            </span>
                            <span className="font-bold text-neutral-900">
                              {proj.progress || 0}%
                            </span>
                          </div>
                          <div className="w-full bg-neutral-200 h-1.5 overflow-hidden">
                            <div
                              className="bg-neutral-900 h-full"
                              style={{ width: `${proj.progress || 0}%` }}
                            />
                          </div>
                          {tasksArr.length > 0 && (
                            <p className="text-[10px] text-neutral-500 pt-1">
                              <CheckCircle2
                                size={11}
                                className="inline text-emerald-600 mr-1 -mt-0.5"
                              />
                              Checklist selesai: {doneTasks}/{tasksArr.length}
                              {updatedByMember > 0 &&
                                ` • ${updatedByMember} item di-update oleh ${member.name}`}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* BAGIAN B: RIWAYAT LAPORAN DESAIN HARIAN */}
            <div className="space-y-3">
              <h4 className="text-xs uppercase tracking-wider font-semibold text-neutral-600">
                Riwayat Laporan Progres Harian ({memberReports.length})
              </h4>
              <div className="bg-white border border-neutral-200 divide-y divide-neutral-200">
                {loadingReports ? (
                  <div className="p-6 text-center text-xs text-neutral-400">
                    Memuat laporan harian...
                  </div>
                ) : memberReports.length === 0 ? (
                  <div className="p-6 text-center text-xs text-neutral-400">
                    Belum ada laporan desain harian dari {member.name}.
                  </div>
                ) : (
                  memberReports.map((rep) => (
                    <div key={rep.id} className="p-4 space-y-1.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 bg-neutral-100 text-neutral-800 font-medium inline-flex items-center gap-1">
                          <FileText size={10} />{" "}
                          {rep.project || "Proyek Studio"}
                        </span>
                        <span className="text-[10px] text-neutral-400">
                          {rep.date} • {rep.timestamp}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-700 whitespace-pre-wrap leading-relaxed bg-neutral-50 border border-neutral-200 p-3">
                        {rep.description}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: CHAT PRIBADI 1-ON-1 (PRINCIPAL <-> ANGGOTA)               */}
        {/* ================================================================ */}
        {tab === "chat" && (
          <>
            <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 flex items-center gap-2 shrink-0">
              <Lock size={13} className="shrink-0" />
              <span>
                <strong>Ruang Chat Pribadi:</strong> Percakapan ini bersifat
                tertutup dan hanya dapat dilihat oleh <strong>Principal</strong>{" "}
                dan <strong>{member.name}</strong>.
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-3 bg-[#efeae2]">
              {loadingChat ? (
                <div className="text-center py-12 text-xs text-neutral-500">
                  Memuat obrolan pribadi...
                </div>
              ) : privateMsgs.length === 0 ? (
                <div className="text-center py-14 text-xs text-neutral-600 bg-white/85 max-w-md mx-auto p-6 border border-neutral-200 space-y-1">
                  <MessageSquare
                    size={22}
                    className="mx-auto text-neutral-400 mb-2"
                  />
                  <p className="font-medium text-neutral-800">
                    Belum ada pesan pribadi.
                  </p>
                  <p>
                    Gunakan ruang ini untuk diskusi personal, evaluasi kinerja,
                    izin khusus, atau arahan privat di luar grup proyek.
                  </p>
                </div>
              ) : (
                privateMsgs.map((msg) => {
                  const isMine = msg.senderEmail === myEmail;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`max-w-[88%] sm:max-w-[75%] rounded-sm border p-3 space-y-2 shadow-sm ${
                          isMine
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-900 border-neutral-200"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[10px]">
                          <span className="font-semibold">
                            {msg.senderName}
                          </span>
                          <span className="opacity-65">{msg.senderRole}</span>
                        </div>

                        {msg.imageData && (
                          <div
                            onClick={() => setLightboxImg(msg.imageData)}
                            className="cursor-pointer overflow-hidden border border-black/15"
                          >
                            <img
                              src={msg.imageData}
                              alt="Foto Pribadi"
                              className="max-h-60 w-full object-contain"
                            />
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
                            className={`inline-flex items-center gap-1 text-[11px] underline break-all ${
                              isMine ? "text-neutral-200" : "text-neutral-700"
                            }`}
                          >
                            <Link2 size={12} /> Buka Lampiran
                          </a>
                        )}

                        <div className="flex items-center justify-between gap-4 pt-1 text-[10px] text-neutral-400">
                          <span>
                            {msg.dateStr} • {msg.timeStr}
                          </span>
                          {(isMine || isPrincipal) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMsg(msg.id)}
                              className="hover:text-rose-500 cursor-pointer"
                              title="Hapus pesan"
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

            {/* INPUT CHAT PRIBADI */}
            <form
              onSubmit={handleSendPrivateMsg}
              className="p-3.5 border-t border-neutral-200 bg-white space-y-2 shrink-0"
            >
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleSelectPhoto}
              />

              {pendingPhoto && (
                <div className="flex items-center gap-3 bg-neutral-50 border border-neutral-200 p-2">
                  <img
                    src={pendingPhoto}
                    alt="Preview"
                    className="h-12 w-16 object-cover border border-neutral-300"
                  />
                  <span className="text-xs text-neutral-600 flex-1">
                    Foto siap dikirim
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingPhoto("")}
                    className="text-rose-600 text-xs px-2 cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="px-2.5 py-1.5 border border-neutral-300 bg-white hover:bg-neutral-100 text-xs text-neutral-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ImageIcon size={13} /> Foto
                </button>
                <button
                  type="button"
                  onClick={() => setShowLinkInput(!showLinkInput)}
                  className="px-2.5 py-1.5 border border-neutral-300 bg-white hover:bg-neutral-100 text-xs text-neutral-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Link2 size={13} /> Link File
                </button>
              </div>

              {showLinkInput && (
                <input
                  type="url"
                  value={attachLink}
                  onChange={(e) => setAttachLink(e.target.value)}
                  placeholder="Tempel link dokumen / Google Drive..."
                  className="w-full px-3 py-1.5 border border-neutral-300 text-xs focus:outline-none focus:border-neutral-900"
                />
              )}

              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendPrivateMsg(e as any);
                    }
                  }}
                  placeholder={`Tulis pesan pribadi untuk ${
                    isPrincipal ? member.name : "Principal"
                  }... (Enter untuk kirim)`}
                  className="flex-1 px-3 py-2 border border-neutral-300 text-xs sm:text-sm focus:outline-none focus:border-neutral-900 resize-none"
                />
                <button
                  type="submit"
                  disabled={
                    sending ||
                    (!msgText.trim() && !pendingPhoto && !attachLink.trim())
                  }
                  className="bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-2 text-xs uppercase tracking-wider font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-stretch"
                >
                  <Send size={14} /> {sending ? "..." : "Kirim"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {lightboxImg && (
        <div
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={lightboxImg}
            alt="Zoom"
            className="max-h-[90vh] max-w-[92vw] object-contain"
          />
        </div>
      )}
    </div>
  );
}
