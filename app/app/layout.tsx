import Link from "next/link";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { CaptainNav } from "@/components/captain-nav";
import { RequestAlerts } from "@/components/request-alerts";
import { getRepo } from "@/lib/repo";

export default async function CaptainLayout({ children }: { children: React.ReactNode }) {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const pending = (await repo.listJoinRequests(profile.id)).filter((row) => row.status === "pending" && !row.seenAt).length;
  return (
    <div className="min-h-screen overflow-x-clip pb-24">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <Wordmark />
          <div className="flex items-center gap-3">
            {profile.role === "admin" ? (
              <Link href="/admin" className="text-sm font-semibold text-glacier">
                Admin
              </Link>
            ) : null}
            <p className="text-sm font-semibold">{profile.fullName.split(" ")[0]}</p>
          </div>
        </div>
      </header>
      <div className="mx-auto grid w-full min-w-0 max-w-lg gap-4 px-4 py-4">{children}</div>
      <RequestAlerts />
      <CaptainNav pending={pending} />
    </div>
  );
}
