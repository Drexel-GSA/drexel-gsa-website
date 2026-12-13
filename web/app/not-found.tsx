import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-bold tracking-tight">Page not found</h1>
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-semibold underline">
        Go to the homepage
      </Link>
    </section>
  );
}
