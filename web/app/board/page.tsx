import type { Metadata } from "next";
import Link from "next/link";
import { BoardDirectory } from "@/components/board/board-directory";
import { PageHeader, type HeaderStat } from "@/components/sections/page-header";
import { departmentsOf, type BoardPerson } from "@/lib/board";
import { headshot } from "@/lib/board-photos";
import { getSiteContent } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";

const title = "Meet the Board";
const intro = "The graduate students who plan events, fund travel and speak up for graduate students across Drexel.";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  return buildMetadata(seo, { path: "/board/", title, description: intro });
}

export default async function BoardPage() {
  const { settings } = await getSiteContent();
  const term = settings?.currentBoardTerm;
  const people: BoardPerson[] = (term?.members ?? []).map((m) => ({
    key: m._key, name: m.name, role: m.role, department: m.department, bio: m.bio?.trim() || null, photo: headshot(m.headshot, m.name),
  }));
  const departments = departmentsOf(people);
  const stats: HeaderStat[] | undefined = people.length
    ? [{ value: String(people.length), label: "Board members" }, { value: String(departments.length), label: "Departments" }, ...(term?.academicYear ? [{ value: term.academicYear, label: "Academic year" }] : [])]
    : undefined;
  return (
    <>
      <PageHeader title={title} intro={intro} stats={stats} />
      <div className="mx-auto w-full max-w-7xl px-5 pb-20 sm:px-8 md:pb-28">
        {people.length ? (
          <BoardDirectory people={people} departments={departments} />
        ) : (
          <p className="pt-16 text-lg text-slate-700">The board for this year will be listed here soon.</p>
        )}
        <aside className="mt-20 flex flex-col items-start gap-4 border-t-4 border-drexel-gold bg-drexel-navy p-7 text-white sm:flex-row sm:items-center sm:justify-between sm:p-9">
          <div>
            <p className="text-2xl leading-tight font-semibold">Want to join the board?</p>
            <p className="mt-1 text-slate-200">Applications, volunteering and other ways to get involved.</p>
          </div>
          <Link href="/get-involved/" className="inline-flex min-h-12 items-center gap-2 bg-drexel-gold px-6 font-semibold text-drexel-navy hover:bg-white">Get involved <span aria-hidden="true">→</span></Link>
        </aside>
      </div>
    </>
  );
}
