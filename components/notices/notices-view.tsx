"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { noticesApi, type NoticeItem } from "@/lib/api/features";
import { errorMessage } from "@/lib/api/subscription";
import { loadClassOptions, type ClassOption } from "@/lib/class-options";
import { formatDate } from "@/lib/print";
import type { UserRole } from "@/lib/types";
import { useLoad } from "@/lib/use-load";

function NoticeComposer({ onCreated }: { onCreated: () => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<"SCHOOL" | "CLASSES">(
    user?.role === "TEACHER" ? "CLASSES" : "SCHOOL",
  );
  const [classIds, setClassIds] = useState<string[]>([]);
  const [pinned, setPinned] = useState(false);
  const [expiresAt, setExpiresAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !user || classes.length > 0) return;
    loadClassOptions(user.role)
      .then(setClasses)
      .catch((err) => setError(errorMessage(err, "Failed to load classes")));
  }, [open, user, classes.length]);

  const teacher = user?.role === "TEACHER";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (audience === "CLASSES" && classIds.length === 0) {
      setError("Select at least one class");
      return;
    }
    setSaving(true);
    try {
      await noticesApi.create({
        title: title.trim(),
        body: body.trim(),
        audience,
        classIds: audience === "CLASSES" ? classIds : undefined,
        isPinned: pinned,
        expiresAt: expiresAt || null,
      });
      setTitle("");
      setBody("");
      setClassIds([]);
      setPinned(false);
      setExpiresAt("");
      setOpen(false);
      onCreated();
    } catch (err) {
      setError(errorMessage(err, "Failed to post notice"));
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return <Button onClick={() => setOpen(true)}>New notice</Button>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>New notice</CardTitle>
        <CardDescription>
          Parents and students are notified instantly (push, in-app and email).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="notice-title">Title</Label>
            <Input
              id="notice-title"
              value={title}
              maxLength={160}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="notice-body">Message</Label>
            <Textarea
              id="notice-body"
              rows={5}
              value={body}
              maxLength={4000}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Send to</Label>
            <div className="flex gap-2">
              {!teacher ? (
                <Button
                  type="button"
                  size="sm"
                  variant={audience === "SCHOOL" ? "default" : "outline"}
                  onClick={() => setAudience("SCHOOL")}
                >
                  Whole school
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant={audience === "CLASSES" ? "default" : "outline"}
                onClick={() => setAudience("CLASSES")}
              >
                Selected classes
              </Button>
            </div>
            {audience === "CLASSES" ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {classes.map((c) => {
                  const on = classIds.includes(c.id);
                  return (
                    <Button
                      key={c.id}
                      type="button"
                      size="sm"
                      variant={on ? "default" : "outline"}
                      onClick={() =>
                        setClassIds((cur) =>
                          on ? cur.filter((id) => id !== c.id) : [...cur, c.id],
                        )
                      }
                    >
                      {c.label}
                    </Button>
                  );
                })}
                {classes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No classes found.</p>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-2">
              <Label htmlFor="notice-expires">Hide after (optional)</Label>
              <Input
                id="notice-expires"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>
            {!teacher ? (
              <label className="flex items-center gap-2 pb-2 text-sm">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                />
                Pin to top
              </label>
            ) : null}
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <div className="flex gap-2">
            <Button disabled={saving}>{saving ? "Posting..." : "Post notice"}</Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function NoticeCard({
  notice,
  canManage,
  onChanged,
}: {
  notice: NoticeItem;
  canManage: boolean;
  onChanged: () => void;
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      onChanged();
    } catch (err) {
      setError(errorMessage(err, "Action failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center gap-2">
          {notice.isPinned ? <Badge>Pinned</Badge> : null}
          <Badge variant="outline">
            {notice.audience === "SCHOOL" ? "Whole school" : notice.classLabels.join(", ")}
          </Badge>
        </div>
        <CardTitle className="text-base">{notice.title}</CardTitle>
        <CardDescription>
          {notice.createdByName ? `${notice.createdByName} · ` : ""}
          {formatDate(notice.createdAt)}
          {notice.expiresAt ? ` · until ${formatDate(notice.expiresAt)}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="whitespace-pre-wrap text-sm">{notice.body}</p>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {canManage ? (
          <div className="flex gap-2">
            {user?.role === "ADMIN" ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => run(() => noticesApi.setPinned(notice.id, !notice.isPinned))}
              >
                {notice.isPinned ? "Unpin" : "Pin"}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Delete this notice?")) {
                  void run(() => noticesApi.remove(notice.id));
                }
              }}
            >
              Delete
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function NoticesView({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad(() => noticesApi.list(), []);
  const canPost = user?.role === "ADMIN" || user?.role === "TEACHER";

  return (
    <DashboardShell allowedRoles={allowedRoles}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Notices</h1>
            <p className="text-sm text-muted-foreground">
              Announcements from the school and your teachers.
            </p>
          </div>
        </div>
        {canPost ? <NoticeComposer onCreated={reload} /> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {loading && !data ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
        {data && data.notices.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No notices yet.
          </p>
        ) : null}
        {data?.notices.map((n) => (
          <NoticeCard
            key={n.id}
            notice={n}
            canManage={
              user?.role === "ADMIN" || (user?.role === "TEACHER" && n.createdById === user.id)
            }
            onChanged={reload}
          />
        ))}
      </div>
    </DashboardShell>
  );
}
