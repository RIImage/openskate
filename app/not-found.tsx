import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-screen max-w-lg place-content-center gap-3 px-4">
      <h1 className="font-display text-5xl uppercase">Page not found</h1>
      <p className="text-slate-600">That link doesn&apos;t match a skate or a captain.</p>
      <Link href="/" className="font-semibold text-glacier">
        Browse open spots
      </Link>
    </main>
  );
}
