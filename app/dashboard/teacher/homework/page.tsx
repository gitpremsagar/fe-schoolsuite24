"use client";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { homeworkApi } from "@/lib/api/features";
import { schoolApi } from "@/lib/api/school";
import { errorMessage } from "@/lib/api/subscription";
import { loadClassOptions, type ClassOption } from "@/lib/class-options";
import { useLoad } from "@/lib/use-load";

const ROLES = ["TEACHER" as const, "ADMIN" as const];

export default function TeacherHomeworkPage() {
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<Array<{ id: string; name: string }>>([]);
  const [classId, setClassId] = useState("");
  const [kind, setKind] = useState<"HOMEWORK" | "DIARY">("HOMEWORK");
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    // Teachers load their own classes; admins (who can open this page too) load all.
    loadClassOptions("TEACHER")
      .catch(() => loadClassOptions("ADMIN"))
      .then((opts) => {
        setClasses(opts);
        if (opts[0]) setClassId((cur) => cur || opts[0]!.id);
      })
      .catch(() => undefined);
    schoolApi.subjects
      .list()
      .then((res) =>
        setSubjects(res.subjects.map((s) => ({ id: String(s.id), name: String(s.name ?? "") }))),
      )
      .catch(() => undefined);
  }, []);

  const { data, error, loading, reload } = useLoad(
    () => (classId ? homeworkApi.list(classId) : Promise.resolve({ items: [] })),
    [classId],
  );

  async function post(e: React.FormEvent) {
    e.preventDefault();
    if (!classId) {
      setActionError("Choose a class first.");
      return;
    }
    setSaving(true);
    setActionError("");
    setMessage("");
    try {
      await homeworkApi.create({
        classId,
        kind,
        subjectId: kind === "HOMEWORK" && subjectId ? subjectId : null,
        title: title.trim(),
        description: description.trim(),
        dueDate: kind === "HOMEWORK" && dueDate ? dueDate : null,
      });
      setTitle("");
      setDescription("");
      setDueDate("");
      setMessage("Posted. Parents and students have been notified.");
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, "Could not post"));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this entry?")) return;
    try {
      await homeworkApi.remove(id);
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, "Could not delete"));
    }
  }

  return (
    <DashboardShell allowedRoles={ROLES}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Homework &amp; diary</h1>
          <p className="text-sm text-muted-foreground">
            Post homework or a diary note for a class. Parents and students see it in their app and
            get a notification.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>New entry</CardTitle>
            <CardDescription>Visible to everyone in the selected class.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-3 md:grid-cols-2" onSubmit={post}>
              <div className="space-y-1">
                <Label htmlFor="hw-class">Class</Label>
                <NativeSelect id="hw-class" value={classId} onChange={(e) => setClassId(e.target.value)}>
                  {classes.length === 0 ? <option value="">No classes assigned</option> : null}
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="hw-kind">Type</Label>
                <NativeSelect
                  id="hw-kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as "HOMEWORK" | "DIARY")}
                >
                  <option value="HOMEWORK">Homework</option>
                  <option value="DIARY">Diary note</option>
                </NativeSelect>
              </div>
              {kind === "HOMEWORK" ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="hw-subject">Subject</Label>
                    <NativeSelect id="hw-subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                      <option value="">General</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="hw-due">Due date</Label>
                    <Input id="hw-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                  </div>
                </>
              ) : null}
              <div className="space-y-1 md:col-span-2">
                <Label htmlFor="hw-title">Title</Label>
                <Input id="hw-title" required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label htmlFor="hw-desc">Details</Label>
                <Textarea id="hw-desc" rows={4} required value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              {actionError ? <p className="text-sm text-destructive md:col-span-2">{actionError}</p> : null}
              {message ? <p className="text-sm text-emerald-600 md:col-span-2">{message}</p> : null}
              <div className="md:col-span-2">
                <Button disabled={saving || !classId}>{saving ? "Posting..." : "Post"}</Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Recent entries</h2>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {loading && !data ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
          {data && data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing posted for this class yet.</p>
          ) : null}
          {data?.items.map((item) => (
            <Card key={item.id} size="sm">
              <CardContent className="flex items-start justify-between gap-3 pt-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={item.kind === "HOMEWORK" ? "default" : "secondary"}>
                      {item.kind === "HOMEWORK" ? "Homework" : "Diary"}
                    </Badge>
                    {item.subject ? <Badge variant="outline">{item.subject}</Badge> : null}
                    {item.dueDate ? (
                      <span className="text-xs text-muted-foreground">
                        Due {new Date(item.dueDate).toLocaleDateString("en-IN")}
                      </span>
                    ) : null}
                  </div>
                  <p className="font-medium">{item.title}</p>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.postedBy ? `${item.postedBy} · ` : ""}
                    {new Date(item.createdAt).toLocaleString("en-IN")}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => remove(item.id)}>
                  Delete
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
