"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { portalApi, type PortalChild } from "@/lib/api/features";
import { errorMessage, isSubscriptionInactive } from "@/lib/api/subscription";
import { cn } from "@/lib/utils";

const PORTAL_ROLES = ["PARENT", "STUDENT"] as const;
const SELECTED_KEY = "school_suite_selected_child";

/**
 * Shared frame for every parent/student portal page: loads the linked children,
 * shows a child switcher (siblings) and renders `children(child)` for the selected one.
 */
export function PortalPage({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: (child: PortalChild) => React.ReactNode;
}) {
  const router = useRouter();
  const [list, setList] = useState<PortalChild[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    portalApi
      .children()
      .then((res) => {
        if (!active) return;
        setList(res.children);
        const saved =
          typeof window !== "undefined"
            ? window.localStorage.getItem(SELECTED_KEY)
            : null;
        const initial =
          res.children.find((c) => c.id === saved)?.id ?? res.children[0]?.id ?? null;
        setSelectedId(initial);
      })
      .catch((err) => {
        if (!active) return;
        if (isSubscriptionInactive(err)) {
          router.replace("/access-blocked");
          return;
        }
        setError(errorMessage(err, "Failed to load your profile"));
        setList([]);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    window.localStorage.setItem(SELECTED_KEY, id);
  }, []);

  const child = list?.find((c) => c.id === selectedId) ?? null;

  return (
    <DashboardShell allowedRoles={[...PORTAL_ROLES]}>
      <div className="space-y-5">
        <InstallPrompt />
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>

        {list && list.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Student">
            {list.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={c.id === selectedId}
                onClick={() => select(c.id)}
                className={cn(
                  "shrink-0 rounded-full border px-4 py-1.5 text-sm transition",
                  c.id === selectedId
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background hover:bg-muted",
                )}
              >
                {c.name}
                {c.classLabel ? (
                  <span className="ml-1 opacity-70">· {c.classLabel}</span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {list === null ? (
          <p className="text-sm text-muted-foreground">Loading...</p>
        ) : child ? (
          <div key={child.id}>{children(child)}</div>
        ) : !error ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No student is linked to this account yet. Please contact the school office.
          </p>
        ) : null}
      </div>
    </DashboardShell>
  );
}
