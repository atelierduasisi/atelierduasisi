import React, { useEffect, useState, useMemo } from "react";

interface IntroLoaderProps {
  /** Daftar semua URL foto portofolio dari App.tsx */
  images?: string[];
  /** URL foto pembuka yang wajib tampil pertama (Slow Bar) */
  firstImage?: string;
  /** Jumlah maksimal foto yang diputar (default 15) */
  maxSlides?: number;
  /** Callback saat animasi selesai */
  onComplete: () => void;
  /** Jika true, animasi selalu diputar setiap refresh (untuk testing) */
  forcePlay?: boolean;
}

const STUDIO_LOGO_URL =
  "https://lh3.googleusercontent.com/d/1vvDEhKNalvn0WCR1JI_FBV3C2FjdnQvF";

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

type Phase = "box" | "flash" | "expand" | "exit" | "done";

export default function IntroLoader({
  images,
  firstImage,
  maxSlides = 15,
  onComplete,
  forcePlay = false,
}: IntroLoaderProps) {
  // Kunci foto pertama (Slow Bar), lalu acak sisanya hingga maxSlides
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

  const [phase, setPhase] = useState<Phase>("box");
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);

  useEffect(() => {
    if (!forcePlay && sessionStorage.getItem("ad_intro_seen") === "1") {
      setPhase("done");
      onComplete();
      return;
    }

    const logoImg = new window.Image();
    logoImg.src = STUDIO_LOGO_URL;
    slides.forEach((src) => {
      const img = new window.Image();
      img.src = src;
    });

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Kecepatan flash lebih cepat karena jumlah foto lebih banyak
    const flashSpeed = slides.length > 10 ? 130 : 170;
    const tFlash = setTimeout(() => setPhase("flash"), 750);

    // Beri jeda 300ms di foto pertama (Slow Bar) sebelum mulai flash cepat
    let flashInterval: ReturnType<typeof setInterval> | null = null;
    const tStartInterval = setTimeout(() => {
      let idx = 0;
      flashInterval = setInterval(() => {
        idx += 1;
        if (idx < slides.length) {
          setActiveSlideIdx(idx);
        } else if (flashInterval) {
          clearInterval(flashInterval);
        }
      }, flashSpeed);
    }, 1050);

    const expandDelay = 1050 + (slides.length - 1) * flashSpeed + 180;
    const tExpand = setTimeout(() => {
      if (flashInterval) clearInterval(flashInterval);
      setActiveSlideIdx(slides.length - 1);
      setPhase("expand");
    }, expandDelay);

    const tExit = setTimeout(() => setPhase("exit"), expandDelay + 1150);

    const tDone = setTimeout(() => {
      sessionStorage.setItem("ad_intro_seen", "1");
      document.body.style.overflow = prevOverflow;
      setPhase("done");
      onComplete();
    }, expandDelay + 1750);

    return () => {
      clearTimeout(tFlash);
      clearTimeout(tStartInterval);
      clearTimeout(tExpand);
      clearTimeout(tExit);
      clearTimeout(tDone);
      if (flashInterval) clearInterval(flashInterval);
      document.body.style.overflow = prevOverflow;
    };
  }, [forcePlay, slides]);

  if (phase === "done") return null;

  const isExpanded = phase === "expand" || phase === "exit";

  return (
    <div
      onClick={() => {
        sessionStorage.setItem("ad_intro_seen", "1");
        document.body.style.overflow = "";
        setPhase("done");
        onComplete();
      }}
      className={`fixed inset-0 z-[9999] overflow-hidden cursor-pointer select-none transition-opacity duration-700 ease-out ${
        phase === "exit" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{ backgroundColor: "#141414" }}
    >
      {/* FASE 1: Kotak krem melebar + Logo Asli Atelier Duasisi */}
      <div
        className="absolute inset-0 flex items-center justify-center transition-all duration-700 ease-[cubic-bezier(0.76,0,0.24,1)]"
        style={{
          backgroundColor: "#f4f1ea",
          clipPath:
            phase === "box" ? "inset(40% 44% 40% 44%)" : "inset(0% 0% 0% 0%)",
        }}
      >
        <img
          src={STUDIO_LOGO_URL}
          alt="Atelier Duasisi"
          className={`absolute h-10 md:h-12 w-auto object-contain transition-opacity duration-300 ${
            phase === "box" ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Header Editorial saat fase flash */}
        <div
          className={`absolute top-6 left-6 right-6 flex justify-between items-center border-b border-neutral-900/20 pb-3 transition-opacity duration-500 ${
            phase === "flash" ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="flex items-center gap-3">
            <img
              src={STUDIO_LOGO_URL}
              alt="Atelier Duasisi"
              className="h-7 w-auto object-contain"
            />
            <span className="text-[11px] font-bold tracking-[0.3em] uppercase text-neutral-900">
              ATELIER DUASISI
            </span>
          </div>
          <span className="text-[10px] tracking-[0.22em] uppercase text-neutral-500 hidden sm:inline">
            ARCHITECTURE &amp; INTERIOR — PEKANBARU
          </span>
        </div>

        {/* FASE 2 & 3: Rapid Flash Foto Portofolio -> Expand Full-Screen */}
        <div
          className="relative overflow-hidden bg-neutral-900 transition-all duration-1000 ease-[cubic-bezier(0.76,0,0.24,1)]"
          style={{
            width: isExpanded ? "100vw" : "min(62vw, 680px)",
            height: isExpanded ? "100vh" : "min(56vh, 440px)",
            opacity: phase === "box" ? 0 : 1,
            transform: phase === "box" ? "scale(0.92)" : "scale(1)",
          }}
        >
          {slides.map((src, idx) => (
            <img
              key={src + idx}
              src={src}
              alt="Atelier Duasisi Portfolio"
              className="absolute inset-0 w-full h-full object-cover"
              style={{
                opacity: idx === activeSlideIdx ? 1 : 0,
                transform: isExpanded ? "scale(1.04)" : "scale(1)",
                transition: isExpanded
                  ? "transform 1.2s cubic-bezier(0.22,1,0.36,1)"
                  : "none",
              }}
            />
          ))}

          <div
            className={`absolute inset-0 bg-black/35 transition-opacity duration-700 ${
              isExpanded ? "opacity-100" : "opacity-0"
            }`}
          />

          <div
            className={`absolute inset-6 md:inset-10 border border-white/25 pointer-events-none flex flex-col justify-between p-5 md:p-8 text-white transition-all duration-700 ${
              isExpanded ? "opacity-100 scale-100" : "opacity-0 scale-95"
            }`}
          >
            <div className="flex justify-between items-start">
              <img
                src={STUDIO_LOGO_URL}
                alt="Atelier Duasisi"
                className="h-9 md:h-11 w-auto object-contain brightness-0 invert"
              />
              <span className="text-[10px] uppercase tracking-[0.28em] text-white/80">
                EST. 2020 • PEKANBARU
              </span>
            </div>

            <div className="flex flex-col items-center justify-center gap-3 text-center">
              <img
                src={STUDIO_LOGO_URL}
                alt="Atelier Duasisi"
                className="h-14 md:h-20 w-auto object-contain brightness-0 invert drop-shadow-md"
              />
              <div className="w-full max-w-md flex justify-between items-center border-t border-b border-white/25 py-2.5 text-[10px] md:text-xs uppercase tracking-[0.28em] text-white/90">
                <span>Atelier</span>
                <span>Duasisi</span>
                <span>Architecture</span>
              </div>
            </div>

            <div className="flex justify-between items-end">
              <span className="text-4xl md:text-6xl font-light tracking-tight leading-none">
                A
              </span>
              <span className="text-[10px] uppercase tracking-[0.24em] text-white/75">
                ARCHITECTURE &amp; INTERIOR
              </span>
              <span className="text-4xl md:text-6xl font-light tracking-tight leading-none">
                D
              </span>
            </div>
          </div>
        </div>

        {/* Counter bawah */}
        <div
          className={`absolute bottom-6 left-6 right-6 flex justify-between items-center text-[10px] font-mono tracking-[0.2em] uppercase text-neutral-600 transition-opacity duration-300 ${
            phase === "flash" ? "opacity-100" : "opacity-0"
          }`}
        >
          <span>
            {Math.min(activeSlideIdx + 1, slides.length) < 10
              ? `0${Math.min(activeSlideIdx + 1, slides.length)}`
              : Math.min(activeSlideIdx + 1, slides.length)}{" "}
            / {slides.length < 10 ? `0${slides.length}` : slides.length}
          </span>
          <span>Click anywhere to skip</span>
        </div>
      </div>
    </div>
  );
}
