import Image from "next/image";
import Link from "next/link";
import { publicUrl } from "@/lib/sanity";
import { navigation } from "./navigation";
import { BackToTop } from "./back-to-top";
import { iconFor, SocialSvg, type IconKind } from "./social-icons";

type Link_ = { _key?: string | null; label?: string | null; url?: string | null };

const linkClass = "inline-flex min-h-11 items-center underline decoration-white/40 underline-offset-4 hover:text-drexel-gold hover:decoration-drexel-gold";
function Icon({ kind }: { kind: IconKind }) {
  return (
    <span aria-hidden="true" className="mr-3 flex size-8 shrink-0 items-center justify-center border border-white/20 text-drexel-gold motion-safe:transition-colors motion-safe:duration-300 group-hover:border-drexel-gold group-hover:bg-drexel-gold group-hover:text-drexel-navy">
      <SocialSvg kind={kind} />
    </span>
  );
}

const connectClass = "group inline-flex min-h-11 items-center hover:text-drexel-gold";
const connectText = "underline decoration-white/40 underline-offset-4 group-hover:decoration-drexel-gold";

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
    <footer className="mt-16 border-t-4 border-drexel-gold bg-drexel-navy text-white">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-12 sm:px-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr] md:py-16">
        <section aria-labelledby="footer-about" className="sm:col-span-2 lg:col-span-1">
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
            {[{ href: "/", label: "Home" }, ...navigation].map(({ href, label }) => (
              <li key={href}><Link className={linkClass} href={href}>{label}</Link></li>
            ))}
            <li><Link className={linkClass} href="/contact/">Contact</Link></li>
            <li><Link className={linkClass} href="/campus-map/">Campus map</Link></li>
            <li><Link className={linkClass} href="/governance/">Constitution &amp; bylaws</Link></li>
          </ul>
        </nav>
        <section aria-labelledby="footer-connect">
          <h2 id="footer-connect" className={heading}>Connect</h2>
          <ul className="mt-2 text-sm">
            {social.map(({ key, label, href }) => (
              <li key={key}><a className={connectClass} href={href}><Icon kind={iconFor(label, href)} /><span className={connectText}>{label}</span></a></li>
            ))}
            <li><a className={connectClass} href={dragonLink}><Icon kind="dragonlink" /><span className={connectText}>DragonLink</span></a></li>
            <li><a className={connectClass} href={`mailto:${email}`}><Icon kind="email" /><span className={connectText}>{email}</span></a></li>
          </ul>
        </section>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 text-xs text-slate-300 sm:px-8">
          <p>Graduate Student Association, Drexel University · Philadelphia, PA</p>
          <nav aria-label="Site information" className="flex flex-wrap gap-4">
            <Link className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-drexel-gold" href="/portal/">Board portal <span className="ml-1">(members only)</span></Link>
            <Link className="inline-flex min-h-11 items-center hover:text-drexel-gold" href="/privacy/">Privacy</Link>
            <Link className="inline-flex min-h-11 items-center hover:text-drexel-gold" href="/terms/">Terms</Link>
          </nav>
        </div>
      </div>
      <BackToTop />
    </footer>
  );
}
