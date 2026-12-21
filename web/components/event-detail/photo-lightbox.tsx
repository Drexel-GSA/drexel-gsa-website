"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type MouseEvent } from "react";

export type LightboxPhoto = { src: string; full: string; alt: string; w: number; h: number };

const btn =
  "inline-flex min-h-11 min-w-11 items-center justify-center bg-white/10 text-white hover:bg-drexel-gold hover:text-drexel-navy motion-safe:transition-colors";

export function PhotoLightbox({ photos }: { photos: LightboxPhoto[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  const count = photos.length;

  const go = (delta: number) => setIndex((i) => i === null || !count ? i : (i + delta + count) % count);

  const open = (e: MouseEvent<HTMLAnchorElement>, i: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    opener.current = e.currentTarget;
    setIndex(i);
  };

  const close = () => dialogRef.current?.close();

  const isOpen = index !== null;
  useEffect(() => {
    // Render the photo and controls before showing the modal, so focus never lands in an empty dialog.
    if (!isOpen || !dialogRef.current || dialogRef.current.open) return;
    dialogRef.current.showModal();
    closeButton.current?.focus({ preventScroll: true });
  }, [isOpen]);

  // Preload neighbours.
  useEffect(() => {
    if (index === null || count < 2) return;
    for (const d of [1, -1]) {
      const img = new window.Image();
      img.src = photos[(index + d + count) % count].full;
    }
  }, [index, count, photos]);

  const current = index === null ? null : photos[index];

  return (
    <>
      <ul className="mt-6 columns-2 gap-3 sm:columns-3 lg:gap-4">
        {photos.map((photo, i) => {
          // Uncropped thumbnail for the masonry layout (keeps natural aspect ratio).
          const thumb = photo.full.replace(/([?&])w=\d+/, "$1w=700");
          return (
            <li key={photo.full} className="mb-3 break-inside-avoid lg:mb-4">
              <a
                href={photo.full}
                onClick={(e) => open(e, i)}
                aria-label={`Open photo ${i + 1} of ${count}: ${photo.alt}`}
                className="group relative block overflow-hidden bg-slate-200 focus-visible:outline-drexel-blue"
              >
                <Image
                  src={thumb}
                  alt={photo.alt}
                  width={photo.w}
                  height={photo.h}
                  loading="lazy"
                  unoptimized
                  className="h-auto w-full motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-hover:scale-105"
                />
                <span aria-hidden="true" className="absolute inset-0 bg-drexel-navy/0 group-hover:bg-drexel-navy/20 motion-safe:transition-colors" />
              </a>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label="Photo viewer"
        onClose={() => { setIndex(null); opener.current?.focus({ preventScroll: true }); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            go(e.key === "ArrowRight" ? 1 : -1);
          }
        }}
        onClick={(e) => e.target === e.currentTarget && close()}
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
        className="m-0 h-full max-h-none w-full max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80 open:flex open:flex-col"
      >
        {current && index !== null && (
          <>
            <div className="flex items-center justify-between gap-3 px-4 py-2">
              <p className="font-display text-lg font-bold tracking-wide" aria-hidden="true">{index + 1} / {count}</p>
              <p role="status" className="sr-only">Photo {index + 1} of {count}. {current.alt}</p>
              <button ref={closeButton} type="button" onClick={close} className={btn} aria-label="Close photo viewer">
                <span aria-hidden="true" className="text-2xl">✕</span>
              </button>
            </div>
            <figure className="flex min-h-0 flex-1 flex-col items-center justify-center px-14">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={current.full}
                src={current.full}
                alt={current.alt}
                width={current.w}
                height={current.h}
                className="max-h-[80vh] min-h-0 w-auto max-w-full object-contain motion-safe:animate-[lightbox-fade_200ms_ease-out]"
              />
              <figcaption className="mt-3 max-w-3xl text-center text-sm text-slate-200">{current.alt}</figcaption>
            </figure>
            {count > 1 && (
              <>
                <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className={`${btn} absolute top-1/2 left-2 -translate-y-1/2`}>
                  <span aria-hidden="true" className="text-3xl">‹</span>
                </button>
                <button type="button" onClick={() => go(1)} aria-label="Next photo" className={`${btn} absolute top-1/2 right-2 -translate-y-1/2`}>
                  <span aria-hidden="true" className="text-3xl">›</span>
                </button>
              </>
            )}
            <style>{"@keyframes lightbox-fade{from{opacity:0}to{opacity:1}}"}</style>
          </>
        )}
      </dialog>
    </>
  );
}
