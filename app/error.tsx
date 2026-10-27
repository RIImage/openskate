"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-screen max-w-lg place-content-center gap-3 px-4">
      <h1 className="font-display text-5xl uppercase">Something went sideways</h1>
      <p className="text-slate-600">The last action may not have saved. Try it again.</p>
      <button type="button" onClick={reset} className="h-11 rounded-full bg-ink px-4 font-semibold text-white">
        Try again
      </button>
    </main>
  );
}
