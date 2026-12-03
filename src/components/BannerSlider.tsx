import { useEffect, useState } from "react";

const TOTAL = 5;
const INTERVAL_MS = 4000;

export function BannerSlider() {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);

  // Geser otomatis tiap 4 detik (berhenti sebentar kalau kursor di atas banner)
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setCurrent((c) => (c + 1) % TOTAL);
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [current, paused]);

  const prev = () => setCurrent((c) => (c - 1 + TOTAL) % TOTAL);
  const next = () => setCurrent((c) => (c + 1) % TOTAL);

  return (
    <div
      className="relative mb-10 w-full overflow-hidden rounded-3xl border border-border"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="flex transition-transform duration-500 ease-in-out"
        style={{ transform: `translateX(-${current * 100}%)` }}
      >
        {Array.from({ length: TOTAL }).map((_, i) => (
          <div
            key={i}
            className="flex h-56 min-w-full items-center justify-center bg-secondary font-display text-xl text-muted-foreground md:h-96"
          >
            Banner {i + 1}
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={prev}
        aria-label="Sebelumnya"
        className="absolute left-3 top-1/2 h-10 w-10 -translate-y-1/2 rounded-full bg-background/80 shadow hover:bg-background"
      >
        ‹
      </button>
      <button
        type="button"
        onClick={next}
        aria-label="Berikutnya"
        className="absolute right-3 top-1/2 h-10 w-10 -translate-y-1/2 rounded-full bg-background/80 shadow hover:bg-background"
      >
        ›
      </button>

      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
        {Array.from({ length: TOTAL }).map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setCurrent(i)}
            aria-label={`Slide ${i + 1}`}
            className={`h-3 w-3 rounded-full ${i === current ? "bg-primary" : "bg-background/70"}`}
          />
        ))}
      </div>
    </div>
  );
}

export default BannerSlider;