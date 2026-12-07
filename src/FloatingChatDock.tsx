import React, { useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  X,
  Minus,
  ArrowLeft,
  Send,
  Search,
} from "lucide-react";

export interface ChatMemberItem {
  id: string;
  name: string;
  role?: string;
  avatar?: string;
  status?: string;
  unreadCount?: number;
  lastMessage?: string;
}

export interface DirectChatMessage {
  id: string;
  senderId: string;
  receiverId?: string;
  text: string;
  timestampLabel?: string;
}

interface FloatingChatDockProps {
  currentUserId: string;
  members: ChatMemberItem[];
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  activeMember: ChatMemberItem | null;
  onSelectMember: (member: ChatMemberItem | null) => void;
  messages: DirectChatMessage[];
  onSendMessage: (receiverId: string, text: string) => Promise<void> | void;
}

function getInitials(name: string): string {
  const parts = (name || "AD").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function FloatingChatDock({
  currentUserId,
  members,
  isOpen,
  onToggleOpen,
  activeMember,
  onSelectMember,
  messages,
  onSendMessage,
}: FloatingChatDockProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Total pesan belum dibaca dari semua anggota tim
  const totalUnread = members.reduce(
    (sum, m) => sum + (m.unreadCount || 0),
    0
  );

  // Filter daftar anggota di inbox melayang
  const filteredMembers = members.filter((m) => {
    if (m.id === currentUserId) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (m.name || "").toLowerCase().indexOf(q) !== -1 ||
      (m.role || "").toLowerCase().indexOf(q) !== -1
    );
  });

  // Auto-scroll ke pesan paling bawah saat ada chat baru atau buka room
  useEffect(() => {
    if (isOpen && activeMember && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [isOpen, activeMember, messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed || !activeMember || sending) return;

    try {
      setSending(true);
      setDraftText("");
      await onSendMessage(activeMember.id, trimmed);
    } finally {
      setSending(false);
    }
  };

  // =========================================================================
  // 1. TAMPILAN TERTUTUP (FLOATING PILL ALA INSTAGRAM WEB DI POJOK KANAN BAWAH)
  // =========================================================================
  if (!isOpen) {
    const previewAvatars = filteredMembers.slice(0, 3);

    return (
      <button
        type="button"
        onClick={() => onToggleOpen(true)}
        className="fixed bottom-5 right-6 z-50 flex items-center gap-3.5 bg-neutral-900 hover:bg-neutral-800 text-white px-4 py-3 rounded-full shadow-2xl border border-neutral-700/80 transition-all duration-200 cursor-pointer group"
      >
        <div className="relative flex items-center">
          <MessageCircle className="w-5 h-5 text-white" />
          {totalUnread > 0 && (
            <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          )}
        </div>

        <span className="text-xs font-semibold tracking-[0.14em] uppercase">
          Messages
        </span>

        {previewAvatars.length > 0 && (
          <div className="flex -space-x-2 pl-1">
            {previewAvatars.map((m) =>
              m.avatar ? (
                <img
                  key={m.id}
                  src={m.avatar}
                  alt={m.name}
                  className="w-6 h-6 rounded-full object-cover ring-2 ring-neutral-900"
                />
              ) : (
                <div
                  key={m.id}
                  className="w-6 h-6 rounded-full bg-neutral-700 text-[9px] font-bold flex items-center justify-center ring-2 ring-neutral-900"
                >
                  {getInitials(m.name)}
                </div>
              )
            )}
          </div>
        )}
      </button>
    );
  }

  // =========================================================================
  // 2. TAMPILAN TERBUKA (FLOATING CHAT WINDOW MELAYANG)
  // =========================================================================
  return (
    <div className="fixed bottom-5 right-6 z-50 w-[340px] sm:w-[380px] h-[480px] bg-white border border-neutral-300 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
      {/* HEADER */}
      <div className="bg-neutral-900 text-white px-4 py-3.5 flex items-center justify-between shrink-0">
        {activeMember ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onSelectMember(null)}
              title="Kembali ke Daftar Chat"
              className="p-1 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            {activeMember.avatar ? (
              <img
                src={activeMember.avatar}
                alt={activeMember.name}
                className="w-8 h-8 rounded-full object-cover border border-neutral-700 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-neutral-700 text-[11px] font-bold flex items-center justify-center shrink-0">
                {getInitials(activeMember.name)}
              </div>
            )}

            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">
                {activeMember.name}
              </p>
              <p className="text-[10px] text-neutral-400 truncate">
                {activeMember.role || "Tim Atelier Duasisi"}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-neutral-300" />
            <span className="text-xs font-semibold tracking-[0.18em] uppercase">
              Chat Tim Studio
            </span>
            {totalUnread > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white text-neutral-900 text-[10px] font-bold">
                {totalUnread}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleOpen(false)}
            title="Perkecil Chat"
            className="p-1.5 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white transition-colors cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectMember(null);
              onToggleOpen(false);
            }}
            title="Tutup"
            className="p-1.5 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* BODY: MODE DAFTAR ANGGOTA VS MODE OBROLAN 1-ON-1 */}
      {!activeMember ? (
        <div className="flex-1 flex flex-col overflow-hidden bg-white">
          {/* Kolom Pencarian */}
          <div className="p-3 border-b border-neutral-200 bg-neutral-50">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari staff atau anak magang..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900"
              />
            </div>
          </div>

          {/* List Anggota */}
          <div className="flex-1 overflow-y-auto divide-y divide-neutral-100">
            {filteredMembers.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-neutral-400 p-6 text-center">
                Tidak ada anggota tim ditemukan.
              </div>
            ) : (
              filteredMembers.map((member) => {
                const unread = member.unreadCount || 0;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => onSelectMember(member)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-neutral-50 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {member.avatar ? (
                        <img
                          src={member.avatar}
                          alt={member.name}
                          className="w-10 h-10 rounded-full object-cover border border-neutral-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-neutral-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                          {getInitials(member.name)}
                        </div>
                      )}

                      <div className="min-w-0">
                        <p
                          className={`text-xs truncate ${
                            unread > 0
                              ? "font-bold text-neutral-900"
                              : "font-medium text-neutral-800"
                          }`}
                        >
                          {member.name}
                        </p>
                        <p
                          className={`text-[11px] truncate mt-0.5 ${
                            unread > 0
                              ? "font-semibold text-neutral-900"
                              : "text-neutral-400"
                          }`}
                        >
                          {member.lastMessage ||
                            member.role ||
                            "Klik untuk mulai chat pribadi"}
                        </p>
                      </div>
                    </div>

                    {unread > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-neutral-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Area Bubble Pesan */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-neutral-50">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6">
                <p className="text-xs font-medium text-neutral-500">
                  Belum ada pesan dengan {activeMember.name}
                </p>
                <p className="text-[11px] text-neutral-400 mt-1">
                  Kirim pesan pribadi atau arahan proyek di bawah.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = msg.senderId === currentUserId;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isMine ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                        isMine
                          ? "bg-neutral-900 text-white rounded-br-sm"
                          : "bg-white text-neutral-900 border border-neutral-200 rounded-bl-sm shadow-xs"
                      }`}
                    >
                      {msg.text}
                    </div>
                    {msg.timestampLabel && (
                      <span className="text-[9px] text-neutral-400 mt-1 px-1">
                        {msg.timestampLabel}
                      </span>
                    )}
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Kirim Pesan */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 bg-white border-t border-neutral-200 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={`Pesan untuk ${activeMember.name.split(" ")[0]}...`}
              className="flex-1 px-3.5 py-2 text-xs bg-neutral-100 rounded-full focus:outline-none focus:bg-white focus:ring-1 focus:ring-neutral-900"
            />
            <button
              type="submit"
              disabled={!draftText.trim() || sending}
              className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </>
      )}
    </div>
  );
}
