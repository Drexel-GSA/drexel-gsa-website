import Image from "next/image";
import Link from "next/link";
import { publicUrl } from "@/lib/sanity";
import { navigation } from "./navigation";
import { BackToTop } from "./back-to-top";

type Link_ = { _key?: string | null; label?: string | null; url?: string | null };

const linkClass = "inline-flex min-h-11 items-center underline decoration-white/40 underline-offset-4 hover:text-drexel-gold hover:decoration-drexel-gold";
type IconKind = "instagram" | "linkedin" | "facebook" | "youtube" | "x" | "dragonlink" | "email" | "link";

function iconFor(label: string, href: string): IconKind {
  const t = `${label} ${href}`.toLowerCase();
  if (t.includes("instagram")) return "instagram";
  if (t.includes("linkedin")) return "linkedin";
  if (t.includes("facebook")) return "facebook";
  if (t.includes("youtube")) return "youtube";
  if (t.includes("x.com") || t.includes("twitter")) return "x";
  return "link";
}

function Icon({ kind }: { kind: IconKind }) {
  const p = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<IconKind, React.ReactNode> = {
    instagram: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" /></>,
    linkedin: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M8 10v7M8 7v.01M12 17v-7m0 3.5a3 3 0 0 1 6 0V17" /></>,
    facebook: <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z" />,
    youtube: <><rect x="2.5" y="5" width="19" height="14" rx="4" /><path d="m10 9 5 3-5 3z" /></>,
    x: <path d="M4 4l16 16M20 4 4 20" />,
    dragonlink: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
    email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  };
  return (
    <span aria-hidden="true" className="mr-3 flex size-8 shrink-0 items-center justify-center border border-white/20 text-drexel-gold motion-safe:transition-colors motion-safe:duration-300 group-hover:border-drexel-gold group-hover:bg-drexel-gold group-hover:text-drexel-navy">
      <svg {...p} className="size-4">{paths[kind]}</svg>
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
              <li key={key}><a className={connectClass} href={href}><Icon kind={iconFor(label, href)} /><span className={connectText}>{label}</span></a></li>
            ))}
            <li><a className={connectClass} href={dragonLink}><Icon kind="dragonlink" /><span className={connectText}>DragonLink</span></a></li>
            <li><a className={connectClass} href={`mailto:${email}`}><Icon kind="email" /><span className={connectText}>{email}</span></a></li>
          </ul>
        </section>
      </div>
      <div className="border-t border-white/15">
        <p className="mx-auto w-full max-w-7xl px-5 py-4 text-xs text-slate-300 sm:px-8">
          Graduate Student Association, Drexel University · Philadelphia, PA
        </p>
      </div>
      <BackToTop />
    </footer>
  );
}
