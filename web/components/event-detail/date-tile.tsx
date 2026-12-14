/** Branded stand-in for an event image: big date block over a quiet seal/stripe pattern. */
export function DateTile({
  month,
  day,
  weekday,
  year,
  time,
  past,
}: {
  month: string | null;
  day: string | null;
  weekday: string | null;
  year: string | null;
  time: string | null;
  past: boolean;
}) {
  return (
    <div className="relative isolate overflow-hidden border border-white/15 bg-drexel-navy-dark shadow-2xl shadow-black/30">
      <div aria-hidden="true" className={`h-1.5 ${past ? "bg-slate-400" : "bg-drexel-gold"}`} />
      {/* Diagonal pinstripe + seal watermark */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-[0.07] [background-image:repeating-linear-gradient(135deg,#fff_0_1px,transparent_1px_14px)]"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/gsa-seal.png"
        alt=""
        aria-hidden="true"
        className="absolute -right-16 -bottom-16 -z-10 w-72 opacity-[0.09] grayscale motion-safe:animate-[tile-spin_120s_linear_infinite]"
      />
      <div className="flex aspect-[4/5] flex-col p-8 sm:aspect-[5/4] lg:aspect-[4/5]">
        <p className="font-display text-sm font-bold tracking-[0.18em] text-drexel-gold uppercase">
          {past ? "Took place" : "Save the date"}
        </p>
        {day ? (
          <div className="mt-auto">
            <p className="font-display text-3xl font-bold tracking-[0.12em] text-white uppercase">{month}</p>
            <p className="font-display text-[clamp(7rem,12vw,10rem)] leading-[0.8] font-bold text-drexel-gold">{day}</p>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 border-t border-white/20 pt-4">
              <p className="font-display text-2xl font-bold tracking-wide text-white uppercase">{weekday}</p>
              <p className="text-slate-200">
                {time}
                {year && <span className="text-slate-300"> · {year}</span>}
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-auto font-display text-6xl font-bold text-drexel-gold uppercase">Date TBA</p>
        )}
      </div>
      <style>{"@keyframes tile-spin{to{transform:rotate(360deg)}}"}</style>
    </div>
  );
}
