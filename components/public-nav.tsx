import Link from "next/link";

const links = [
  { href: "/ice", label: "Ice for rent", id: "ice" },
  { href: "/how-it-works", label: "How it works", id: "how" },
  { href: "/captains", label: "Captains", id: "captains" },
] as const;

export function PublicNav({ current }: { current?: (typeof links)[number]["id"] }) {
  return (
    <nav aria-label="Site" className="ml-auto flex items-center gap-x-4 gap-y-2">
      {links.map((link) => {
        const active = current === link.id;
        return (
          <Link
            key={link.id}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center text-base font-semibold ${active ? "text-white" : "text-white/80 hover:text-white"}`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
