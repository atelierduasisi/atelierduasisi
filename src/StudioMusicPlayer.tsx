import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, SkipForward } from "lucide-react";

interface StudioMusicPlayerProps {
  currentView: "landing" | "login" | "portal";
}

const PLAYLIST = [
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

export default function StudioMusicPlayer({
  currentView,
}: StudioMusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTrackIdx, setCurrentTrackIdx] = useState<number>(() =>
    Math.floor(Math.random() * PLAYLIST.length)
  );
  const userMutedRef = useRef(false);

  const TARGET_VOLUME = 0.45; // Volume latar nyaman 45%
  const currentTrack = PLAYLIST[currentTrackIdx] || PLAYLIST[0];

  const fadeInAudio = (audio: HTMLAudioElement) => {
    audio.volume = 0.05;
    const step = 0.05;
    const timer = setInterval(() => {
      if (audio.volume + step >= TARGET_VOLUME) {
        audio.volume = TARGET_VOLUME;
        clearInterval(timer);
      } else {
        audio.volume = Number((audio.volume + step).toFixed(2));
      }
    }, 70);
  };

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

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isPlaying || userMutedRef.current) return;

    audio.volume = TARGET_VOLUME;
    audio.play().catch(() => {
      setIsPlaying(false);
    });
  }, [currentTrackIdx]);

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
        onError={playNextRandomTrack}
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
