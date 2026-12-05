import React, { useEffect, useState, useMemo } from "react";

interface IntroLoaderProps {
  /** Daftar semua URL foto portofolio dari App.tsx */
  images?: string[];
  /** URL foto pembuka yang wajib tampil pertama (Slow Bar) */
  firstImage?: string;
  /** Jumlah maksimal foto yang diputar (default 16) */
  maxSlides?: number;
  /** Callback saat animasi selesai */
  onComplete: () => void;
  /** Jika true, animasi selalu diputar setiap refresh (untuk testing) */
  forcePlay?: boolean;
}

// URL langsung dari file PNG bolong tengah kamu
const LOGO_CUTOUT_URL =
  "https://lh3.googleusercontent.com/d/1Q678pfLAz_DaQeX5eCGQ3GUW9JEz6zU1";

// PENTING: Samakan warna ini dengan warna bidang solid pada file PNG bolong tengahmu
// Putih: "#ffffff" | Krem: "#f4f1ea" | Hitam: "#000000"
const BG_COLOR = "#ffffff";

// Warna teks bawah (ubah ke "#ffffff" jika BG_COLOR gelap/hitam)
const TEXT_COLOR = "#171717";

const FALLBACK_IMAGES = [
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=80",
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

type Phase = "flip" | "zoom" | "done";

export default function IntroLoader({
  images,
  firstImage,
  maxSlides = 16,
  onComplete,
  forcePlay = false,
}: IntroLoaderProps) {
  // Kunci foto pertama (Slow Bar), lalu acak sisanya
  const slides = useMemo(() => {
    const valid = (images || []).filter(
      (url) => typeof url === "string" && url.trim().length > 0
    );
    const unique = Array.from(new Set(valid));
    const source = unique.length >= 3 ? unique : FALLBACK_IMAGES;

    if (firstImage && firstImage.trim().length > 0) {
      const rest = source.filter((url) => url !== firstImage);
      return [firstImage, ...shuffleArray(rest)].slice(0, maxSlides);
    }
    return shuffleArray(source).slice(0, maxSlides);
  }, [images, firstImage, maxSlides]);

  const [phase, setPhase] = useState<Phase>("flip");
  const [activeIdx, setActiveIdx] = useState<number>(0);

  useEffect(() => {
    if (!forcePlay && sessionStorage.getItem("ad_intro_seen") === "1") {
      setPhase("done");
      onComplete();
      return;
    }

    // Preload PNG bolong tengah & semua foto agar transisi cepat tidak berkedip
    const logoImg = new window.Image();
    logoImg.src = LOGO_CUTOUT_URL;
    slides.forEach((src) => {
      const img = new window.Image();
      img.src = src;
    });

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let current = 0;

    // Tempo akselerasi ala Marvel: mulai pelan (420ms) lalu makin cepat hingga 55ms
    const stepNext = () => {
      if (cancelled) return;

      if (current >= slides.length - 1) {
        timerId = setTimeout(() => {
          if (cancelled) return;
          setPhase("zoom");
          timerId = setTimeout(() => {
            if (cancelled) return;
            sessionStorage.setItem("ad_intro_seen", "1");
            document.body.style.overflow = prevOverflow;
            setPhase("done");
            onComplete();
          }, 750);
        }, 180);
        return;
      }

      const progress = current / Math.max(1, slides.length - 1);
      const delay = Math.max(55, Math.round(420 * Math.pow(1 - progress, 1.8)));

      timerId = setTimeout(() => {
        if (cancelled) return;
        current += 1;
        setActiveIdx(current);
        stepNext();
      }, delay);
    };

    timerId = setTimeout(stepNext, 280);

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      document.body.style.overflow = prevOverflow;
    };
  }, [forcePlay, slides]);

  if (phase === "done") return null;

  const isZooming = phase === "zoom";

  return (
    <div
      onClick={() => {
        sessionStorage.setItem("ad_intro_seen", "1");
        document.body.style.overflow = "";
        setPhase("done");
        onComplete();
      }}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none transition-opacity duration-700 ease-out ${
        isZooming ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{ backgroundColor: BG_COLOR }}
    >
      {/* Wrapper Zoom: Membesar menembus lubang logo A saat selesai */}
      <div
        className="relative w-64 sm:w-80 md:w-[400px] transition-transform duration-700 ease-[cubic-bezier(0.76,0,0.24,1)]"
        style={{
          transform: isZooming ? "scale(5)" : "scale(1)",
        }}
      >
        {/* LAPISAN BELAKANG: Deretan foto sliding (di-inset 2px agar tidak bocor di tepi PNG) */}
        <div className="absolute inset-[2px] overflow-hidden bg-neutral-900">
          {slides.map((src, idx) => {
            const isCurrent = idx === activeIdx;
            const isPrev = idx === activeIdx - 1;

            return (
              <img
                key={src + idx}
                src={src}
                alt="Atelier Duasisi"
                className="absolute inset-0 w-full h-full object-cover"
                style={{
                  opacity: isCurrent ? 1 : 0,
                  transform: isCurrent
                    ? "translateX(0%) scale(1.06)"
                    : isPrev
                    ? "translateX(-18%) scale(1.02)"
                    : "translateX(18%) scale(1.1)",
                  transition:
                    activeIdx < 5
                      ? "transform 220ms cubic-bezier(0.22,1,0.36,1), opacity 160ms ease-out"
                      : "none",
                }}
              />
            );
          })}
        </div>

        {/* LAPISAN DEPAN: PNG Logo Bolong Tengah */}
        <img
          src={LOGO_CUTOUT_URL}
          alt="Atelier Duasisi Logo"
          className="relative z-10 block w-full h-auto pointer-events-none"
        />
      </div>

      {/* Tipografi Minimalis & Counter di Bawah */}
      <div
        className={`mt-6 flex flex-col items-center gap-1.5 transition-opacity duration-300 ${
          isZooming ? "opacity-0" : "opacity-100"
        }`}
        style={{ color: TEXT_COLOR }}
      >
        <span className="text-[11px] font-bold tracking-[0.35em] uppercase">
          ATELIER DUASISI
        </span>
        <span className="text-[10px] font-mono tracking-[0.25em] opacity-60">
          {activeIdx + 1 < 10 ? `0${activeIdx + 1}` : activeIdx + 1} /{" "}
          {slides.length < 10 ? `0${slides.length}` : slides.length}
        </span>
      </div>
    </div>
  );
}
