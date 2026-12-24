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
      <div>
        <FilmMotion>
          <div className="relative flex h-[36rem] items-center justify-center gap-6">
            <Strip frames={left} start={12} tilt="-rotate-3 translate-y-4" speed="[--film-speed:80s]" />
            <Strip frames={right} start={31} reverse tilt="rotate-2 -translate-y-6" speed="[--film-speed:95s]" />
          </div>
        </FilmMotion>
      </div>
    </>
  );
}

/**
 * Phone version: a slim strip under the buttons that drifts sideways (same seamless trick: frames listed twice,
 * each with its own right margin). Swipe-free, so it can't fight page scrolling; pause button included.
 */
export function FilmStripPhone({ frames }: { frames: Frame[] }) {
  if (!frames.length) return null;
  const list = Array.from({ length: Math.max(6, frames.length) }, (_, i) => frames[i % frames.length]);
  const loop = [...list, ...list];
  return (
    <FilmMotion place="right-0 -bottom-12">
      <div className="relative -mx-5 -rotate-1 overflow-hidden bg-[#141414] py-4 shadow-xl shadow-black/40 sm:-mx-8 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
        <span aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-1 h-2 ${holesX}`} />
        <span aria-hidden="true" className={`pointer-events-none absolute inset-x-0 bottom-1 h-2 ${holesX}`} />
        <ul className="flex w-max py-2.5 [--film-speed:60s] motion-safe:animate-[film-left_var(--film-speed)_linear_infinite] group-data-[paused]/film:[animation-play-state:paused]">
          {loop.map((f, i) => {
            const copy = i >= list.length;
            const n = 12 + (i % list.length);
            return (
              <li key={`${f.key}-${i}`} aria-hidden={copy || undefined} className="relative mr-2.5 w-36 shrink-0">
                <span aria-hidden="true" className={`${edge} absolute -top-[10px] left-0.5 text-[7px]`}>{STOCK[n % STOCK.length]}</span>
                <span aria-hidden="true" className={`${edge} absolute right-0.5 -bottom-[10px] text-[7px]`}>{n}A</span>
                <Link href={f.href} tabIndex={copy ? -1 : undefined} aria-label={copy ? undefined : `${f.alt}. From ${f.event}`}
                  className="group block aspect-[4/3] overflow-hidden rounded-[2px] bg-neutral-800 outline-offset-2 focus-visible:outline-3 focus-visible:outline-drexel-gold">
                  <Picture f={f} eager={!copy && i < 3} sizes="9rem" />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </FilmMotion>
  );
}
