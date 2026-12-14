import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export type HeaderStat = { value: string; label: string };

/**
 * Section page hero. Two-column on lg+: copy on the left, a branded panel (seal + optional stats)
 * on the right so the navy band is never half empty. Stacks on small screens with stats inline.
 */
export function PageHeader({ title, intro, eyebrow, stats, children }: {
  title: string;
  intro: string;
  eyebrow?: string;
  stats?: HeaderStat[];
  children?: ReactNode;
}) {
  return (
    <header className="hero-drift relative isolate overflow-hidden bg-drexel-navy text-white">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-drexel-gold" />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:48px_48px] [mask-image:linear-gradient(to_left,black,transparent_70%)]"
      />
      <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-5 pt-6 pb-14 sm:px-8 md:pb-20 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="motion-safe:animate-fade-up">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
              <li>
                <Link href="/" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline">Home</Link>
              </li>
              <li aria-hidden="true" className="text-drexel-gold">/</li>
              <li aria-current="page" className="font-semibold text-white">{title}</li>
            </ol>
          </nav>
          <p className="mt-4 text-xs font-bold tracking-[0.18em] text-drexel-gold uppercase">{eyebrow ?? "Drexel Graduate Student Association"}</p>
          <h1 className="font-display mt-3 text-[clamp(2.5rem,5vw+1rem,4.75rem)] leading-[0.95] text-balance text-white">{title}</h1>
          <div aria-hidden="true" className="mt-6 h-1.5 w-20 bg-drexel-gold" />
          <p className="mt-6 max-w-prose text-[1.0625rem] leading-relaxed text-slate-200 sm:text-lg">{intro}</p>
          {children && <div className="mt-8 flex flex-wrap gap-3">{children}</div>}
          {stats && stats.length > 0 && (
            <dl className="mt-8 grid max-w-md grid-cols-2 gap-px border border-white/15 bg-white/15 lg:hidden">
              {stats.map((s) => (
                <div key={s.label} className="bg-drexel-navy p-4">
                  <dt className="text-xs font-bold tracking-[0.14em] text-slate-300 uppercase">{s.label}</dt>
                  <dd className="font-display mt-1 text-3xl leading-none text-drexel-gold">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div aria-hidden="true" className="relative hidden lg:block motion-safe:animate-fade-up [animation-delay:150ms]">
          <div className="relative aspect-square w-full">
            <div className="absolute inset-0 rounded-full border border-white/15" />
            <div className="absolute inset-[9%] rounded-full border-2 border-drexel-gold/70" />
            <div className="absolute inset-[18%] rounded-full bg-white/[0.04] ring-1 ring-white/10" />
            <Image src="/gsa-seal.png" alt="" width={240} height={240} unoptimized priority className="absolute inset-[26%] size-[48%] object-contain drop-shadow-[0_10px_30px_rgba(0,0,0,0.35)]" />
            {stats?.slice(0, 2).map((s, i) => (
              <div key={s.label} className={`absolute border-t-4 border-drexel-gold bg-white px-4 py-3 text-drexel-navy shadow-lg ${i === 0 ? "top-[6%] -left-4" : "-right-2 bottom-[8%]"}`}>
                <p className="font-display text-3xl leading-none">{s.value}</p>
                <p className="mt-1 text-xs font-bold tracking-[0.14em] text-slate-600 uppercase">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

export function ExternalIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <path d="M11 3h6v6M17 3l-8 8M8 5H4v11h11v-4" />
    </svg>
  );
}

export function ArrowIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.25" className={`${className} transition-transform duration-300 ease-out motion-safe:group-hover:translate-x-1 motion-safe:group-focus-visible:translate-x-1`}>
      <path d="M3 10h13M11 5l5 5-5 5" />
    </svg>
  );
}
