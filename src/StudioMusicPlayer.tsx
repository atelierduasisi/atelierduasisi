import React, { useEffect, useRef, useState } from "react";
import {
  Volume2,
  VolumeX,
  SkipForward,
  Music,
  ChevronUp,
  ChevronDown,
  Check,
} from "lucide-react";

interface StudioMusicPlayerProps {
  currentView: "landing" | "login" | "portal";
  embeddedInSidebar?: boolean;
}

interface TrackItem {
  title: string;
  src: string;
}

const GITHUB_OWNER = "atelierduasisi";
const GITHUB_REPO = "atelierduasisi";

const DEFAULT_PLAYLIST: TrackItem[] = [
  { title: "Track 01", src: "/music/track-01.mp3" },
  { title: "Track 02", src: "/music/track-02.mp3" },
  { title: "Track 04", src: "/music/track-04.mp3" },
  { title: "Track 05", src: "/music/track-05.mp3" },
  { title: "Track 06", src: "/music/track-06.mp3" },
  { title: "Track 07", src: "/music/track-07.mp3" },
  { title: "Track 08", src: "/music/track-08.mp3" },
  { title: "Track 09", src: "/music/track-09.mp3" },
  { title: "Track 10", src: "/music/track-10.mp3" },
  { title: "Track 11", src: "/music/track-11.mp3" },
  { title: "Track 12", src: "/music/track-12.mp3" },
  { title: "Track 13", src: "/music/track-13.mp3" },
  { title: "Track 14", src: "/music/track-14.mp3" },
];

async function fetchRepoMusicAutomatically(): Promise<TrackItem[]> {
  const validExts = [".mp3", ".wav", ".ogg", ".m4a"];
  const map = new Map<string, TrackItem>();
  DEFAULT_PLAYLIST.forEach((t) => map.set(t.src.toLowerCase(), t));

  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/public/music`
    );
    if (res.ok) {
      const files = await res.json();
      if (Array.isArray(files)) {
        files.forEach((f: any) => {
          const fileName = String(f.name || "");
          if (!validExts.some((ext) => fileName.toLowerCase().endsWith(ext))) {
            return;
          }
          const cleanTitle = fileName
            .replace(/\.[^/.]+$/, "")
            .replace(/[-_]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          const src = `/music/${encodeURIComponent(fileName)}`;
          map.set(src.toLowerCase(), {
            title: cleanTitle || fileName,
            src,
          });
        });
      }
    }
  } catch {
    // Abaikan jika repo Private atau offline
  }

  return Array.from(map.values()).sort((a, b) =>
    a.title.localeCompare(b.title, undefined, { numeric: true })
  );
}

export default function StudioMusicPlayer({
  currentView,
  embeddedInSidebar = false,
}: StudioMusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const consecutiveErrorsRef = useRef<number>(0);
  const userMutedRef = useRef<boolean>(false);

  const [playlist, setPlaylist] = useState<TrackItem[]>(DEFAULT_PLAYLIST);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [currentTrackIdx, setCurrentTrackIdx] = useState<number>(() =>
    Math.floor(Math.random() * DEFAULT_PLAYLIST.length)
  );

  const TARGET_VOLUME = 0.45;
  const currentTrack = playlist[currentTrackIdx] || playlist[0];

  const clearFadeTimer = () => {
    if (fadeTimerRef.current !== null) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  };

  // Fade-in halus selama ±2.5 detik dari volume 0 ke 45%
  const fadeInAudio = (audio: HTMLAudioElement) => {
    clearFadeTimer();
    audio.volume = 0;
    const step = 0.015;
    fadeTimerRef.current = window.setInterval(() => {
      if (!audioRef.current) {
        clearFadeTimer();
        return;
      }
      if (audio.volume + step >= TARGET_VOLUME) {
        audio.volume = TARGET_VOLUME;
        clearFadeTimer();
      } else {
        audio.volume = Number((audio.volume + step).toFixed(3));
      }
    }, 80);
  };

  const playNextRandomTrack = () => {
    if (playlist.length <= 1) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play();
      }
      return;
    }
    let nextIdx = currentTrackIdx;
    while (nextIdx === currentTrackIdx) {
      nextIdx = Math.floor(Math.random() * playlist.length);
    }
    setCurrentTrackIdx(nextIdx);
  };

  const handleAudioError = () => {
    clearFadeTimer();
    consecutiveErrorsRef.current += 1;
    if (consecutiveErrorsRef.current >= playlist.length) {
      setIsPlaying(false);
      return;
    }
    playNextRandomTrack();
  };

  // Auto-scan lagu baru di folder public/music/ saat komponen dimuat
  useEffect(() => {
    let active = true;
    void fetchRepoMusicAutomatically().then((tracks) => {
      if (active && tracks.length > 0) {
        setPlaylist(tracks);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isPlaying || userMutedRef.current) return;

    audio.volume = TARGET_VOLUME;
    audio.play().catch(() => {
      setIsPlaying(false);
    });
  }, [currentTrackIdx]);

  // Tutup dropdown daftar lagu jika klik di luar widget
  useEffect(() => {
    if (!showPlaylist) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowPlaylist(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [showPlaylist]);

  // Langsung aktif pada interaksi pertama
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const tryAutoStart = () => {
      if (
        userMutedRef.current ||
        !audio.paused ||
        consecutiveErrorsRef.current >= playlist.length
      ) {
        return;
      }
      audio.volume = 0;
      audio
        .play()
        .then(() => {
          consecutiveErrorsRef.current = 0;
          setIsPlaying(true);
          fadeInAudio(audio);
          removeListeners();
        })
        .catch(() => {});
    };

    const removeListeners = () => {
      window.removeEventListener("pointerdown", tryAutoStart);
      window.removeEventListener("touchstart", tryAutoStart);
      window.removeEventListener("click", tryAutoStart);
      window.removeEventListener("keydown", tryAutoStart);
    };

    tryAutoStart();
    window.addEventListener("pointerdown", tryAutoStart, { passive: true });
    window.addEventListener("touchstart", tryAutoStart, { passive: true });
    window.addEventListener("click", tryAutoStart, { passive: true });
    window.addEventListener("keydown", tryAutoStart, { passive: true });

    return () => {
      removeListeners();
      clearFadeTimer();
    };
  }, [playlist.length]);

  const handleToggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      userMutedRef.current = true;
      clearFadeTimer();
      audio.pause();
      setIsPlaying(false);
    } else {
      userMutedRef.current = false;
      consecutiveErrorsRef.current = 0;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          fadeInAudio(audio);
        })
        .catch(() => {
          setIsPlaying(false);
        });
    }
  };

  const handleSelectTrack = (idx: number) => {
    userMutedRef.current = false;
    consecutiveErrorsRef.current = 0;
    setShowPlaylist(false);

    if (idx === currentTrackIdx) {
      const audio = audioRef.current;
      if (audio && audio.paused) {
        audio
          .play()
          .then(() => {
            setIsPlaying(true);
            fadeInAudio(audio);
          })
          .catch(() => {});
      }
      return;
    }

    setIsPlaying(true);
    setCurrentTrackIdx(idx);
  };

  const handleSkipNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    userMutedRef.current = false;
    consecutiveErrorsRef.current = 0;
    setIsPlaying(true);
    playNextRandomTrack();
  };

  const isSidebarMode = embeddedInSidebar || currentView === "portal";

  const wrapperClass = embeddedInSidebar
    ? "relative w-full"
    : isSidebarMode
    ? "fixed bottom-[172px] left-3 w-[232px] z-40"
    : "fixed bottom-6 left-6 z-50";

  return (
    <div ref={containerRef} className={wrapperClass}>
      <audio
        ref={audioRef}
        src={currentTrack.src}
        preload="metadata"
        onPlaying={() => {
          consecutiveErrorsRef.current = 0;
        }}
        onEnded={playNextRandomTrack}
        onError={handleAudioError}
      />

      {/* POPUP DAFTAR LAGU (MUNCUL KE ATAS) */}
      {showPlaylist && (
        <div className="mb-2 w-full bg-neutral-900 border border-neutral-700 shadow-2xl overflow-hidden text-white">
          <div className="px-3 py-2 border-b border-neutral-800 flex items-center justify-between bg-neutral-950">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-400 flex items-center gap-1.5">
              <Music className="w-3 h-3 text-emerald-400" /> Pilih Lagu Studio
            </span>
            <span className="text-[10px] text-neutral-500">
              {playlist.length} Track
            </span>
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-neutral-800/80">
            {playlist.map((track, idx) => {
              const active = idx === currentTrackIdx;
              return (
                <button
                  key={track.src}
                  type="button"
                  onClick={() => handleSelectTrack(idx)}
                  className={`w-full px-3 py-2 text-left text-[11px] flex items-center justify-between transition-colors cursor-pointer ${
                    active
                      ? "bg-emerald-950/60 text-emerald-300 font-semibold"
                      : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
                  }`}
                >
                  <span className="tracking-wider uppercase truncate pr-2">
                    {track.title}
                  </span>
                  {active && isPlaying ? (
                    <span className="text-[9px] uppercase tracking-widest text-emerald-400 flex items-center gap-1 shrink-0">
                      Diputar <Check className="w-3 h-3" />
                    </span>
                  ) : active ? (
                    <span className="text-[9px] uppercase tracking-widest text-neutral-500 shrink-0">
                      Jeda
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* BAR UTAMA PEMUTAR MUSIK */}
      <div
        className={`flex items-center justify-between gap-1 border px-2.5 py-2 transition-all duration-300 ${
          isSidebarMode ? "w-full rounded-none" : "rounded-full shadow-lg"
        } ${
          isPlaying
            ? "bg-neutral-900/95 text-white border-neutral-700"
            : "bg-neutral-900/85 text-neutral-300 border-neutral-800"
        }`}
      >
        {/* Tombol Play / Mute */}
        <button
          type="button"
          onClick={handleToggleSound}
          title={isPlaying ? "Matikan Suara" : "Putar Musik Latar"}
          className="p-1 hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
        >
          {isPlaying ? (
            <Volume2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <VolumeX className="w-4 h-4 text-neutral-400" />
          )}
        </button>

        {/* Klik Nama Lagu untuk Buka Daftar Pilihan Lagu */}
        <button
          type="button"
          onClick={() => setShowPlaylist((prev) => !prev)}
          title="Klik untuk memilih lagu"
          className="flex-1 flex items-center justify-between gap-1.5 px-1.5 py-0.5 hover:bg-neutral-800 text-left transition-colors cursor-pointer min-w-0"
        >
          <span className="text-[10px] font-semibold tracking-[0.18em] uppercase truncate">
            {isPlaying ? currentTrack.title : `${currentTrack.title} (OFF)`}
          </span>
          {showPlaylist ? (
            <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          )}
        </button>

        {/* Tombol Lagu Berikutnya */}
        {playlist.length > 1 && (
          <button
            type="button"
            onClick={handleSkipNext}
            title="Lagu Acak Berikutnya"
            className="p-1 hover:bg-neutral-800 text-neutral-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
