import type { Metadata } from "next";
import { ApplyForm } from "@/components/forms/apply-form";
import { PageHeader } from "@/components/sections/page-header";
import { DEFAULT_OG_IMAGE } from "@/lib/seo";
import { officialLinks } from "@/lib/site";

export const dynamic = "force-static";

const description = "Apply to join the Graduate Student Association board: chairs, committee members and volunteers, all year round.";
export const metadata: Metadata = {
  title: "Join the GSA Board",
  description,
  alternates: { canonical: "/apply/" },
  openGraph: { title: "Join the GSA Board | Drexel GSA", description, url: "/apply/", images: [DEFAULT_OG_IMAGE] },
};

export default function ApplyPage() {
  return (
    <>
      <PageHeader title="Join the GSA Board" eyebrow="Applications are always open" intro={description} />
      <div className="mx-auto grid w-full max-w-6xl gap-12 px-5 py-12 sm:px-8 md:py-16 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <ApplyForm email={officialLinks.email} />
        <aside className="space-y-6 text-slate-700 lg:pt-2">
          <section>
            <h2 className="text-xl font-bold text-drexel-navy">What happens next</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              <li>The board reads new applications twice a month.</li>
              <li>We invite you to a short conversation, about 20 minutes.</li>
              <li>For a board seat, the President nominates and the board votes, as the GSA constitution sets out.</li>
              <li>You hear from us either way.</li>
            </ol>
          </section>
          <section>
            <h2 className="text-xl font-bold text-drexel-navy">Your information</h2>
            <p className="mt-3">Only the GSA board sees your application. Thirty days after a decision we delete your answers, interview notes and resume.</p>
          </section>
          <p>Questions? Email <a className="font-semibold text-drexel-blue underline underline-offset-2" href={`mailto:${officialLinks.email}`}>{officialLinks.email}</a>.</p>
        </aside>
      </div>
    </>
  );
}
