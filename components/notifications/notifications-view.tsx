"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { notificationsApi, type NotificationItem } from "@/lib/api/features";
import { errorMessage } from "@/lib/api/subscription";
import {
  disablePush,
  enablePush,
  getCurrentSubscription,
  isPushSupported,
} from "@/lib/push";
import type { UserRole } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function PreferencesCard() {
  const { data, error, reload } = useLoad(() => notificationsApi.preferences(), []);
  const [thisDevice, setThisDevice] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const supported = typeof window !== "undefined" && isPushSupported();

  useEffect(() => {
    if (!supported) {
      setThisDevice(false);
      return;
    }
    getCurrentSubscription()
      .then((sub) => setThisDevice(Boolean(sub)))
      .catch(() => setThisDevice(false));
  }, [supported]);

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      await fn();
      setMessage(ok);
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, "Something went wrong"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notification settings</CardTitle>
        <CardDescription>Choose how the school reaches you.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {error ? <p className="text-destructive">{error}</p> : null}
        {data ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">Push notifications on this device</p>
                <p className="text-xs text-muted-foreground">
                  {!supported
                    ? "This browser does not support push. On iPhone, add the app to your Home Screen first."
                    : !data.pushConfigured || !data.publicKey
                      ? "Push is not set up on the server yet."
                      : thisDevice
                        ? "Enabled on this device."
                        : "Get instant alerts for absences, results, fees and notices."}
                </p>
              </div>
              {supported && data.pushConfigured && data.publicKey ? (
                thisDevice ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await disablePush();
                        setThisDevice(false);
                      }, "Push turned off for this device.")
                    }
                  >
                    Turn off
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await enablePush(data.publicKey!);
                        setThisDevice(true);
                      }, "Push notifications enabled.")
                    }
                  >
                    Enable
                  </Button>
                )
              ) : null}
            </div>
            <label className="flex items-center justify-between gap-2">
              <span>
                <span className="font-medium">Receive push notifications</span>
                <span className="block text-xs text-muted-foreground">
                  Master switch for all your devices.
                </span>
              </span>
              <input
                type="checkbox"
                checked={data.notifyPush}
                disabled={busy}
                onChange={(e) =>
                  run(
                    () => notificationsApi.updatePreferences({ notifyPush: e.target.checked }).then(() => undefined),
                    "Preferences saved.",
                  )
                }
              />
            </label>
            <label className="flex items-center justify-between gap-2">
              <span>
                <span className="font-medium">Receive emails</span>
                <span className="block text-xs text-muted-foreground">
                  Only sent if your account has an email address.
                </span>
              </span>
              <input
                type="checkbox"
                checked={data.notifyEmail}
                disabled={busy}
                onChange={(e) =>
                  run(
                    () => notificationsApi.updatePreferences({ notifyEmail: e.target.checked }).then(() => undefined),
                    "Preferences saved.",
                  )
                }
              />
            </label>
          </>
        ) : null}
        {message ? <p className="text-green-600">{message}</p> : null}
        {actionError ? <p className="text-destructive">{actionError}</p> : null}
      </CardContent>
    </Card>
  );
}

export function NotificationsView({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const router = useRouter();
  const { data, error, loading, reload } = useLoad(
    () => notificationsApi.list({ limit: 50 }),
    [],
  );
  const [busy, setBusy] = useState(false);

  async function open(n: NotificationItem) {
    if (!n.readAt) {
      await notificationsApi.markRead({ ids: [n.id] }).catch(() => undefined);
    }
    if (n.link) router.push(n.link);
    else void reload();
  }

  async function markAll() {
    setBusy(true);
    try {
      await notificationsApi.markRead({ all: true });
      await reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardShell allowedRoles={allowedRoles}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Notifications</h1>
            <p className="text-sm text-muted-foreground">
              {data ? `${data.unreadCount} unread` : "Latest updates from your school."}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !data || data.unreadCount === 0}
            onClick={markAll}
          >
            Mark all as read
          </Button>
        </div>

        <PreferencesCard />

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {loading && !data ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
        {data && data.notifications.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            You are all caught up.
          </p>
        ) : null}
        <div className="space-y-2">
          {data?.notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => open(n)}
              className={cn(
                "block w-full rounded-xl border p-3 text-left transition hover:bg-muted/50",
                !n.readAt && "border-primary/40 bg-primary/5",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{n.title}</p>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {timeAgo(n.createdAt)}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>
              {!n.readAt ? (
                <Badge className="mt-2" variant="secondary">
                  New
                </Badge>
              ) : null}
            </button>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
