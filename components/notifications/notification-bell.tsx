"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { notificationsApi } from "@/lib/api/features";
import { cn } from "@/lib/utils";

/** Bell with unread count; polls lightly and refreshes when the tab regains focus. */
export function NotificationBell({
  href,
  className,
}: {
  href: string;
  className?: string;
}) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await notificationsApi.list({ limit: 1, unread: true });
        if (active) setCount(res.unreadCount);
      } catch {
        // Bell is best-effort; ignore failures (e.g. subscription blocked).
      }
    }
    void load();
    const timer = window.setInterval(load, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <Link
      href={href}
      aria-label={count > 0 ? `${count} unread notifications` : "Notifications"}
      className={cn(
        "relative inline-flex size-9 items-center justify-center rounded-full border bg-background hover:bg-muted",
        className,
      )}
    >
      <Bell className="size-4" />
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-white">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
