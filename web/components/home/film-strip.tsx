import Link from "next/link";
import { FilmMotion } from "./film-motion";

/** One frame of film: an event photo that links to its event. Any photo shape works; it is cropped to the frame. */
export type Frame = { key: string; src: string; srcSet: string; alt: string; href: string; event: string };

// Edge codes printed on real 35 mm negatives, for the look only.
const STOCK = ["5113 PPB", "EKT 25-1", "5100", "KODAK SAFETY"];
// Sprocket holes: light rounded squares every 28 px, drawn with a gradient so they cost no images.
// (Written out in full so Tailwind can find the classes.)
const holesY = "bg-[repeating-linear-gradient(to_bottom,transparent_0_9px,rgb(244_239_228)_9px_19px,transparent_19px_28px)]";
const holesX = "bg-[repeating-linear-gradient(to_right,transparent_0_9px,rgb(244_239_228)_9px_19px,transparent_19px_28px)]";
const edge = "pointer-events-none font-mono text-[8px] leading-none tracking-wider text-amber-300/75 select-none";

/** The photo: a light film tone, full color on hover or focus. */
function Picture({ f, eager, sizes }: { f: Frame; eager?: boolean; sizes: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={f.src} srcSet={f.srcSet} sizes={sizes} alt={f.alt} loading={eager ? undefined : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async"
      className="size-full object-cover saturate-[0.7] sepia-[0.18] contrast-[1.05] transition duration-500 group-hover:scale-[1.03] group-hover:saturate-100 group-hover:sepia-0 group-focus-visible:saturate-100 group-focus-visible:sepia-0" />
  );
}

/**
 * A vertical strip that drifts slowly. The frames are listed twice and every frame carries its own bottom margin
 * (no flex gap), so moving exactly half the height lines the second set up with the first: a seamless loop.
 */
function Strip({ frames, start, reverse, tilt, speed }: { frames: Frame[]; start: number; reverse?: boolean; tilt: string; speed: string }) {
  const loop = [...frames, ...frames];
  return (
    <div className={`relative h-[34rem] w-56 shrink-0 overflow-hidden rounded-sm bg-[#141414] shadow-2xl shadow-black/60 ring-1 ring-black xl:w-64 ${tilt} [mask-image:linear-gradient(to_bottom,transparent,black_10%,black_90%,transparent)]`}>
      <ul className={`flex flex-col px-10 ${speed} motion-safe:animate-[film-up_var(--film-speed)_linear_infinite] ${reverse ? "[animation-direction:reverse]" : ""} hover:[animation-play-state:paused] focus-within:[animation-play-state:paused] group-data-[paused]/film:[animation-play-state:paused]`}>
        {loop.map((f, i) => {
          const copy = i >= frames.length;
          const n = start + (i % frames.length);
          return (
            <li key={`${f.key}-${i}`} aria-hidden={copy || undefined} className="relative mb-4">
              {/* Edge printing sits between the holes and the picture, like a real negative. */}
              <span aria-hidden="true" className={`${edge} absolute top-0 -left-[13px] [writing-mode:vertical-rl] rotate-180`}>{STOCK[n % STOCK.length]}</span>
              <span aria-hidden="true" className={`${edge} absolute -right-[13px] bottom-0 [writing-mode:vertical-rl]`}>{n}<span className="opacity-70">A</span></span>
              <Link href={f.href} tabIndex={copy ? -1 : undefined} aria-label={copy ? undefined : `${f.alt}. From ${f.event}`}
                className="group block aspect-[4/3] overflow-hidden rounded-[2px] bg-neutral-800 outline-offset-4 focus-visible:outline-3 focus-visible:outline-drexel-gold">
                <Picture f={f} eager={!copy && i === 0 && start === 12} sizes="16rem" />
              </Link>
            </li>
          );
        })}
      </ul>
      <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-2 w-2.5 rounded-sm ${holesY}`} />
      <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-2 w-2.5 rounded-sm ${holesY}`} />
    </div>
  );
}

/**
 * Old-film photo strip.
 * Desktop: two vertical strips drifting at different speeds in opposite directions, with a pause button; they stop
 * on hover or keyboard focus and stay still for people who turn off motion.
 * Phone: one sideways strip to swipe, with the same holes and edge printing.
 * Every frame links to the event the photo came from.
 */
export function FilmStrip({ frames }: { frames: Frame[] }) {
  if (!frames.length) return null;
  // Each strip needs at least 4 frames to fill its height; short lists repeat.
  const fill = (list: Frame[], n: number) => Array.from({ length: Math.max(n, list.length) }, (_, i) => list[i % list.length]);
  const half = Math.ceil(frames.length / 2);
  const left = fill(frames.length >= 6 ? frames.slice(0, half) : frames, 4);
  const right = fill(frames.length >= 6 ? frames.slice(half) : [...frames].reverse(), 4);
  return (
    <>
      <div className="hidden lg:block">
        <FilmMotion>
          <div className="relative flex h-[36rem] items-center justify-center gap-6">
            <Strip frames={left} start={12} tilt="-rotate-3 translate-y-4" speed="[--film-speed:80s]" />
            <Strip frames={right} start={31} reverse tilt="rotate-2 -translate-y-6" speed="[--film-speed:95s]" />
          </div>
        </FilmMotion>
      </div>
      <div className="relative -mx-5 overflow-hidden bg-[#141414] py-3 sm:-mx-8 lg:hidden">
        <span aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-1.5 h-2.5 ${holesX}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute inset-x-0 bottom-1.5 h-2.5 ${holesX}`} />
        <ul className="flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 py-5 [scrollbar-width:none] sm:px-8 [&::-webkit-scrollbar]:hidden" aria-label="Photos from recent events. Swipe for more.">
          {frames.map((f, i) => (
            <li key={f.key} className="relative w-[64vw] max-w-72 shrink-0 snap-start">
              <span aria-hidden="true" className={`${edge} absolute -top-[12px] left-1`}>{STOCK[i % STOCK.length]}</span>
              <span aria-hidden="true" className={`${edge} absolute right-1 -bottom-[12px]`}>{12 + i}A</span>
              <Link href={f.href} aria-label={`${f.alt}. From ${f.event}`} className="group block aspect-[4/3] overflow-hidden rounded-[2px] bg-neutral-800 outline-offset-2 focus-visible:outline-3 focus-visible:outline-drexel-gold">
                <Picture f={f} eager={i === 0} sizes="64vw" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
