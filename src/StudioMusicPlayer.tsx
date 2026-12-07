import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, SkipForward } from "lucide-react";

interface StudioMusicPlayerProps {
  currentView: "landing" | "login" | "portal";
}

// DAFTAR PLAYLIST LAGU STUDIO (Tambah atau kurangi sesuai file di folder public/music/)
const PLAYLIST = [
  { title: "01 — Morning Sketch", src: "/music/track-01.mp3" },
  { title: "02 — Concrete & Wood", src: "/music/track-02.mp3" },
  { title: "03 — Slow Bar Afternoon", src: "/music/track-03.mp3" },
  { title: "04 — Quiet Studio", src: "/music/track-04.mp3" },
];

export default function StudioMusicPlayer({
  currentView,
}: StudioMusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTrackIdx, setCurrentTrackIdx] = useState<number>(() =>
    Math.floor(Math.random() * PLAYLIST.length)
  );
  const userMutedRef = useRef(false);

  const TARGET_VOLUME = 0.3; // Volume latar lembut 30%
  const currentTrack = PLAYLIST[currentTrackIdx] || PLAYLIST[0];

  const fadeInAudio = (audio: HTMLAudioElement) => {
    audio.volume = 0;
    const step = 0.03;
    const timer = setInterval(() => {
      if (audio.volume + step >= TARGET_VOLUME) {
        audio.volume = TARGET_VOLUME;
        clearInterval(timer);
      } else {
        audio.volume = Number((audio.volume + step).toFixed(2));
      }
    }, 80);
  };

  // Pilih lagu acak berikutnya (tidak mengulang lagu yang sedang diputar)
  const playNextRandomTrack = () => {
    if (PLAYLIST.length <= 1) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play();
      }
      return;
    }
    let nextIdx = currentTrackIdx;
    while (nextIdx === currentTrackIdx) {
      nextIdx = Math.floor(Math.random() * PLAYLIST.length);
    }
    setCurrentTrackIdx(nextIdx);
  };

  // Putar otomatis saat lagu berganti (jika status sedang Play)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isPlaying || userMutedRef.current) return;

    audio.volume = TARGET_VOLUME;
    audio.play().catch(() => {
      setIsPlaying(false);
    });
  }, [currentTrackIdx]);

  // Auto-start lembut pada interaksi pertama pengunjung
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const tryAutoStart = () => {
      if (userMutedRef.current || !audio.paused) return;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          fadeInAudio(audio);
          removeListeners();
        })
        .catch(() => {});
    };

    const removeListeners = () => {
      window.removeEventListener("pointerdown", tryAutoStart);
      window.removeEventListener("keydown", tryAutoStart);
    };

    tryAutoStart();
    window.addEventListener("pointerdown", tryAutoStart);
    window.addEventListener("keydown", tryAutoStart);

    return () => removeListeners();
  }, []);

  const handleToggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      userMutedRef.current = true;
      audio.pause();
      setIsPlaying(false);
    } else {
      userMutedRef.current = false;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          fadeInAudio(audio);
        })
        .catch((err) => {
          console.error("Gagal memutar audio:", err);
        });
    }
  };

  const handleSkipNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    userMutedRef.current = false;
    setIsPlaying(true);
    playNextRandomTrack();
  };

  const positionClass =
    currentView === "portal" ? "bottom-20 right-6" : "bottom-6 left-6";

  return (
    <>
      <audio
        ref={audioRef}
        src={currentTrack.src}
        preload="auto"
        onEnded={playNextRandomTrack}
      />

      <div
        className={`fixed ${positionClass} z-50 flex items-center gap-1.5 rounded-full shadow-lg border px-3 py-2 transition-all duration-300 ${
          isPlaying
            ? "bg-neutral-900/90 text-white border-neutral-700 backdrop-blur-md"
            : "bg-white/90 text-neutral-700 border-neutral-300 backdrop-blur-md"
        }`}
      >
        <button
          type="button"
          onClick={handleToggleSound}
          title={
            isPlaying
              ? `Sedang diputar: ${currentTrack.title} (Klik untuk matikan)`
              : "Putar Musik Latar"
          }
          className="flex items-center gap-2 px-1 cursor-pointer"
        >
          {isPlaying ? (
            <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <VolumeX className="w-4 h-4 text-neutral-400 shrink-0" />
          )}
          <span className="text-[10px] font-semibold tracking-[0.18em] uppercase whitespace-nowrap">
            {isPlaying ? currentTrack.title : "Sound Off"}
          </span>
        </button>

        {isPlaying && PLAYLIST.length > 1 && (
          <button
            type="button"
            onClick={handleSkipNext}
            title="Ganti Lagu Berikutnya"
            className="p-1 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white transition-colors cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </>
  );
}
