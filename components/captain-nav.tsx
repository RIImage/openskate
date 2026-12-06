import Link from "next/link";
import { CalendarDays, CircleUser, Inbox, Users, Wallet } from "lucide-react";

const items = [
  { href: "/app", label: "Skates", icon: CalendarDays },
  { href: "/app/requests", label: "Requests", icon: Inbox },
  { href: "/app/balances", label: "Balances", icon: Wallet },
  { href: "/app/contacts", label: "People", icon: Users },
  { href: "/app/account", label: "Account", icon: CircleUser },
];

export function CaptainNav({ pending = 0 }: { pending?: number }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="relative flex min-h-20 flex-col items-center justify-center gap-1 px-1 text-sm font-semibold text-ink">
              <item.icon className="h-6 w-6" aria-hidden="true" />
              {item.label}
              {item.href === "/app/requests" && pending > 0 ? (
                <span className="absolute right-[22%] top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-puck px-1 text-xs font-bold text-white">
                  {pending}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
