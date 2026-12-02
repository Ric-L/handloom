import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Play, Clock, Sparkles, Award, MapPin, RotateCcw, ArrowRight } from "lucide-react";
import { DOCUMENTARY_POSTER_URL, DOCUMENTARY_VIDEO_URL } from "../lib/constants";

const HIGHLIGHTS = [
  { icon: Clock, label: "07:08 Documentary" },
  { icon: Sparkles, label: "Living Handloom Craft" },
  { icon: Award, label: "Artisan Skilling" },
  { icon: MapPin, label: "Imphal, Manipur" },
];

/**
 * Full-bleed documentary showcase placed immediately below the homepage hero.
 * Displays an editorial poster overlay before playback, plays inline on click,
 * and shows a warm Replay + Apply end-screen when the video finishes.
 */
export function DocumentaryShowcase() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasToken = Boolean(typeof window !== "undefined" && localStorage.getItem("token"));

  const handleStartPlay = () => {
    setHasEnded(false);
    setIsPlaying(true);
  };

  const handleReplay = () => {
    setHasEnded(false);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play();
    }
  };

  const handleResetCover = () => {
    setHasEnded(false);
    setIsPlaying(false);
  };

  return (
    <section
      id="documentary"
      aria-labelledby="documentary-heading"
      className="relative w-full min-h-[calc(100vh-6.25rem)] flex items-stretch overflow-hidden bg-[#2A211B] border-b border-[#D9C5A3]"
    >
      {!isPlaying ? (
        <button
          type="button"
          onClick={handleStartPlay}
          aria-label="Watch the Documentary: Stories Woven Into Our Heritage"
          className="group relative w-full min-h-[calc(100vh-6.25rem)] flex flex-col justify-between cursor-pointer text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D9C5A3]"
        >
          <img
            src={DOCUMENTARY_POSTER_URL}
            alt="Manipuri artisan weaving on a traditional wooden loom"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:transform-none"
          />

          {/* Atmospheric Warm Scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#1C1612]/60 via-[#1C1612]/45 to-[#1C1612]/85 transition-opacity duration-300 group-hover:opacity-90 motion-reduce:transition-none"
          />

          {/* Centered Play Button + Editorial Overlay (disappears on play) */}
          <div className="relative z-10 w-full max-w-7xl mx-auto flex-1 flex flex-col justify-between px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
            <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.16em] uppercase text-[#E6DAC3]/85">
              <span>MHHDC Heritage Film</span>
              <span className="px-3 py-1 rounded-full border border-[#D9C5A3]/40 bg-[#1C1612]/50 text-[#F5EFE3]">
                Watch the Documentary
              </span>
            </div>

            <div className="my-auto flex flex-col items-center space-y-4 sm:space-y-5 px-2 py-8">
              <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#F5EFE3]/95 text-[#3B3028] border border-[#D9C5A3] shadow-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none">
                <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-current ml-1" aria-hidden="true" />
              </span>

              <div className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#D9C5A3]">
                <span className="w-5 h-[1px] bg-[#D9C5A3]/70" aria-hidden="true" />
                <span>OUR HERITAGE · OUR CRAFT</span>
                <span className="w-5 h-[1px] bg-[#D9C5A3]/70" aria-hidden="true" />
              </div>

              <h2
                id="documentary-heading"
                className="font-serif text-3xl sm:text-5xl lg:text-[54px] text-[#F5EFE3] leading-[1.08] tracking-tight max-w-3xl"
              >
                Stories Woven Into Our Heritage
              </h2>

              <p className="text-sm sm:text-base text-[#E6DAC3]/95 max-w-xl leading-relaxed">
                Discover the artistry, traditions and people behind Manipur&apos;s rich handloom and handicraft heritage.
              </p>
            </div>

            {/* Subtle Bottom Highlights Row */}
            <div className="pt-4 border-t border-[#D9C5A3]/25 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-6 text-left sm:text-center">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center sm:justify-center gap-2 text-xs sm:text-sm text-[#E6DAC3]/90"
                  >
                    <Icon className="w-4 h-4 text-[#D9C5A3] shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </button>
      ) : (
        <div className="relative w-full h-[calc(100vh-6.25rem)] bg-black flex items-center justify-center">
          <video
            ref={videoRef}
            src={DOCUMENTARY_VIDEO_URL}
            poster={DOCUMENTARY_POSTER_URL}
            controls
            autoPlay
            playsInline
            preload="metadata"
            onEnded={() => setHasEnded(true)}
            onPlay={() => setHasEnded(false)}
            className="w-full h-full object-contain"
            aria-label="Stories Woven Into Our Heritage documentary video"
          >
            Your browser does not support video playback.{" "}
            <a href={DOCUMENTARY_VIDEO_URL} className="underline text-[#D9C5A3]">
              Download the documentary
            </a>
            .
          </video>

          {hasEnded && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6 text-center">
              <img
                src={DOCUMENTARY_POSTER_URL}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[#1C1612]/80 backdrop-blur-[2px]"
              />
              <div className="relative z-10 max-w-xl mx-auto space-y-5">
                <div className="flex items-center justify-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#D9C5A3]">
                  <span className="w-5 h-[1px] bg-[#D9C5A3]/70" aria-hidden="true" />
                  <span>THANK YOU FOR WATCHING</span>
                  <span className="w-5 h-[1px] bg-[#D9C5A3]/70" aria-hidden="true" />
                </div>

                <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-[#F5EFE3] leading-tight">
                  Ready to Begin Your Craft Journey?
                </h2>

                <p className="text-sm sm:text-base text-[#E6DAC3]/90 leading-relaxed">
                  Apply for residential skill training under MHHDC or replay the documentary anytime.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#D9C5A3]/60 bg-[#2A211B]/80 hover:bg-[#3B3028] text-[#F5EFE3] font-semibold text-sm transition cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Replay Documentary</span>
                  </button>

                  <Link
                    to={hasToken ? "/dashboard" : "/apply"}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#8B5E3C] hover:bg-[#734C30] text-[#F5EFE3] font-semibold text-sm shadow-md transition"
                  >
                    <span>{hasToken ? "Open Candidate Portal" : "Register & Apply Now"}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={handleResetCover}
                  className="text-xs text-[#D9C5A3]/80 hover:text-[#F5EFE3] underline underline-offset-4 transition cursor-pointer"
                >
                  Return to documentary cover
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
