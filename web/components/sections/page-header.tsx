import Link from "next/link";

export function PageHeader({ title, intro, eyebrow }: { title: string; intro: string; eyebrow?: string }) {
  return (
    <header className="relative overflow-hidden bg-drexel-navy text-white">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-drexel-gold" />
      <div className="mx-auto max-w-6xl px-5 pt-8 pb-12 sm:px-8 sm:pb-14">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-sm text-white/80">
            <li>
              <Link href="/" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">Home</Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-semibold text-white">{title}</li>
          </ol>
        </nav>
        {eyebrow && <p className="mt-4 text-sm font-semibold tracking-widest text-drexel-gold uppercase">{eyebrow}</p>}
        <h1 className="font-display mt-2 text-5xl leading-none text-white sm:text-7xl">{title}</h1>
        <div aria-hidden="true" className="mt-5 h-1.5 w-20 bg-drexel-gold" />
        <p className="mt-5 max-w-3xl text-lg leading-relaxed text-white/90">{intro}</p>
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
