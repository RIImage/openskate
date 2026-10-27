export default function Loading() {
  return (
    <main className="mx-auto grid max-w-lg gap-3 px-4 py-8">
      <div className="h-8 w-40 animate-pulse rounded-full bg-line" />
      <div className="h-28 animate-pulse rounded-3xl bg-white" />
      <div className="h-28 animate-pulse rounded-3xl bg-white" />
    </main>
  );
}
