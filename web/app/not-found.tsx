import type { Metadata } from "next";
import Link from "next/link";

const suggestions = [
  { href: "/events/", label: "Events", text: "See what’s coming up and browse past event photos." },
  { href: "/resources/", label: "Resources", text: "Find support and official Drexel resources for graduate students." },
  { href: "/contact/", label: "Contact", text: "Reach the GSA Executive Board with a question." },
];

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true }, alternates: { canonical: null } };

export default function NotFound() {
  return (
    <>
      <section className="bg-drexel-navy text-white">
        <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
          <p className="font-display text-lg font-bold tracking-[0.2em] text-drexel-gold uppercase">Error 404</p>
          <h1 className="mt-2 border-l-4 border-drexel-gold pl-4 text-[clamp(2.5rem,5vw+1rem,4.75rem)] leading-[0.95] text-white">Page not found</h1>
          <p className="mt-4 max-w-xl text-lg text-slate-200">
            The page you’re looking for may have moved or no longer exists. Try one of these instead.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-11 items-center bg-drexel-gold px-5 font-display text-lg font-bold tracking-wide text-drexel-navy uppercase hover:bg-white motion-safe:transition-colors"
          >
            Go to the homepage
          </Link>
        </div>
      </section>
      <section aria-labelledby="suggestions-title" className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 md:py-24">
        <h2 id="suggestions-title" className="text-3xl">Popular pages</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-3">
          {suggestions.map(({ href, label, text }) => (
            <li key={href}>
              <Link
                href={href}
                className="block h-full border border-slate-200 border-t-4 border-t-drexel-gold bg-white p-5 shadow-sm hover:-translate-y-1 hover:shadow-lg motion-safe:transition motion-safe:duration-300"
              >
                <span className="font-display text-2xl font-bold tracking-wide text-drexel-navy uppercase underline-grow">{label}</span>
                <span className="mt-2 block text-slate-700">{text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
