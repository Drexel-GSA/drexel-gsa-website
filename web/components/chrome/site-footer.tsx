import Image from "next/image";
import Link from "next/link";
import { publicUrl } from "@/lib/sanity";
import { navigation } from "./navigation";
import { BackToTop } from "./back-to-top";

type Link_ = { _key?: string | null; label?: string | null; url?: string | null };

const linkClass = "inline-flex min-h-11 items-center underline decoration-white/40 underline-offset-4 hover:text-drexel-gold hover:decoration-drexel-gold";
const heading = "font-display text-lg font-bold tracking-wide text-drexel-gold uppercase";

export function SiteFooter({
  dragonLink,
  email,
  socialLinks,
}: {
  dragonLink: string;
  email: string;
  socialLinks?: Link_[] | null;
}) {
  const social = (socialLinks ?? []).flatMap(({ _key, label, url }) => {
    const href = publicUrl(url);
    return href && label?.trim() ? [{ key: _key ?? href, label, href }] : [];
  });

  return (
    <footer className="mt-12 border-t-4 border-drexel-gold bg-drexel-navy text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:px-8 md:grid-cols-3">
        <section aria-labelledby="footer-about">
          <div className="flex items-center gap-3">
            <Image src="/gsa-seal.png" alt="" width={56} height={56} unoptimized loading="lazy" className="h-14 w-14" />
            <h2 id="footer-about" className="font-display text-xl leading-tight font-bold tracking-wide text-white uppercase">
              Graduate Student Association
              <span className="block text-sm font-semibold tracking-[0.2em] text-drexel-gold">Drexel University</span>
            </h2>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-200">
            The GSA represents Drexel graduate students, hosts events across campus, and supports graduate student organizations.
          </p>
        </section>
        <nav aria-labelledby="footer-links">
          <h2 id="footer-links" className={heading}>Quick links</h2>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 text-sm">
            {navigation.map(({ href, label }) => (
              <li key={href}><Link className={linkClass} href={href}>{label}</Link></li>
            ))}
            <li><Link className={linkClass} href="/contact/">Contact</Link></li>
          </ul>
        </nav>
        <section aria-labelledby="footer-connect">
          <h2 id="footer-connect" className={heading}>Connect</h2>
          <ul className="mt-2 text-sm">
            {social.map(({ key, label, href }) => (
              <li key={key}><a className={linkClass} href={href}>{label}</a></li>
            ))}
            <li><a className={linkClass} href={dragonLink}>DragonLink</a></li>
            <li><a className={linkClass} href={`mailto:${email}`}>{email}</a></li>
          </ul>
        </section>
      </div>
      <div className="border-t border-white/15">
        <p className="mx-auto max-w-6xl px-5 py-4 text-xs text-slate-300 sm:px-8">
          Graduate Student Association, Drexel University · Philadelphia, PA
        </p>
      </div>
      <BackToTop />
    </footer>
  );
}
