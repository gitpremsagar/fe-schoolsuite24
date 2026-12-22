"use client";

import { useEffect, useMemo, useState } from "react";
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
import { parentsApi, type ParentStudentRow } from "@/lib/api/features";
import { errorMessage } from "@/lib/api/subscription";
import { loadClassOptions, type ClassOption } from "@/lib/class-options";
import { downloadCsv, todayStamp } from "@/lib/files";
import { useLoad } from "@/lib/use-load";

const ROLES = ["ADMIN" as const];
const BATCH = 40;

type Credential = {
  studentName: string;
  parentName: string;
  loginId: string;
  password: string;
};

function LinkParentForm({
  student,
  onDone,
  onCredentials,
}: {
  student: ParentStudentRow;
  onDone: () => void;
  onCredentials: (c: Credential) => void;
}) {
  const [name, setName] = useState(student.guardianName ?? "");
  const [email, setEmail] = useState(student.guardianEmail ?? "");
  const [phone, setPhone] = useState(student.guardianPhone ?? "");
  const [relation, setRelation] = useState("Father");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await parentsApi.link(student.id, {
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        relation,
      });
      if (res.credentials) {
        onCredentials({
          studentName: student.name,
          parentName: name.trim(),
          loginId: res.credentials.loginId,
          password: res.credentials.password,
        });
      }
      onDone();
    } catch (err) {
      setError(errorMessage(err, "Failed to link parent"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border bg-muted/30 p-3 sm:grid-cols-2">
      <div className="space-y-1">
        <Label>Parent name</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="space-y-1">
        <Label>Relation</Label>
        <NativeSelect value={relation} onChange={(e) => setRelation(e.target.value)}>
          {["Father", "Mother", "Guardian", "Other"].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </NativeSelect>
      </div>
      <div className="space-y-1">
        <Label>Email (optional)</Label>
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Phone (login if no email)</Label>
        <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      {error ? <p className="text-sm text-destructive sm:col-span-2">{error}</p> : null}
      <div className="sm:col-span-2">
        <Button size="sm" disabled={saving}>
          {saving ? "Saving..." : "Add parent login"}
        </Button>
      </div>
    </form>
  );
}

export default function ParentAccountsPage() {
  const [classId, setClassId] = useState("");
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [skipped, setSkipped] = useState<Array<{ studentName: string; reason: string }>>([]);

  useEffect(() => {
    loadClassOptions("ADMIN").then(setClasses).catch(() => undefined);
  }, []);

  const { data, error, loading, reload } = useLoad(
    () => parentsApi.list(classId || undefined),
    [classId],
  );
  useEffect(() => setSelected(new Set()), [data]);

  const students = data?.students ?? [];
  const withoutParent = useMemo(() => students.filter((s) => s.parents.length === 0), [students]);

  function toggle(id: string) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function invite(ids: string[]) {
    if (ids.length === 0) return;
    setBusy(true);
    setActionError("");
    setMessage("");
    setSkipped([]);
    try {
      let created = 0;
      let emailed = 0;
      const creds: Credential[] = [];
      const skip: Array<{ studentName: string; reason: string }> = [];
      for (let i = 0; i < ids.length; i += BATCH) {
        const res = await parentsApi.invite(ids.slice(i, i + BATCH));
        created += res.created;
        emailed += res.emailed;
        creds.push(...res.credentials);
        skip.push(...res.skipped);
      }
      setCredentials((cur) => [...cur, ...creds]);
      setSkipped(skip);
      setMessage(
        `${created} parent account(s) created${emailed ? `, ${emailed} invite email(s) sent` : ""}.` +
          (creds.length > 0
            ? " Download the login sheet below: passwords are shown only once."
            : ""),
      );
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, "Failed to create parent accounts"));
    } finally {
      setBusy(false);
    }
  }

  async function unlink(studentId: string, parentUserId: string) {
    if (!window.confirm("Remove this parent's access to this student?")) return;
    try {
      await parentsApi.unlink(studentId, parentUserId);
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, "Failed to unlink"));
    }
  }

  async function resetPassword(student: ParentStudentRow, parentUserId: string, parentName: string) {
    if (!window.confirm(`Generate a new password for ${parentName}?`)) return;
    try {
      const res = await parentsApi.resetPassword(parentUserId);
      setCredentials((cur) => [
        ...cur,
        { studentName: student.name, parentName, loginId: res.loginId, password: res.password },
      ]);
      setMessage(`New password generated for ${parentName}. See the login sheet below.`);
    } catch (err) {
      setActionError(errorMessage(err, "Failed to reset password"));
    }
  }

  return (
    <DashboardShell allowedRoles={ROLES}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Parent accounts</h1>
          <p className="text-sm text-muted-foreground">
            Give parents a login for the mobile web app. Accounts are created from each student’s
            guardian email or phone; siblings share one login.
          </p>
        </div>

        {data ? (
          <div className="grid grid-cols-3 gap-3 sm:max-w-xl">
            <Card>
              <CardContent className="pt-4">
                <p className="text-2xl font-semibold">{data.summary.total}</p>
                <p className="text-xs text-muted-foreground">Students</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-2xl font-semibold text-green-600">{data.summary.withParent}</p>
                <p className="text-xs text-muted-foreground">With parent login</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-2xl font-semibold">{data.summary.withContact}</p>
                <p className="text-xs text-muted-foreground">Have guardian contact</p>
              </CardContent>
            </Card>
          </div>
        ) : null}

        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48 space-y-1">
            <Label htmlFor="pc-class">Class</Label>
            <NativeSelect
              id="pc-class"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
            >
              <option value="">All classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Button
            disabled={busy || selected.size === 0}
            onClick={() => invite([...selected])}
          >
            {busy ? "Working..." : `Create logins for selected (${selected.size})`}
          </Button>
          <Button
            variant="outline"
            disabled={busy || withoutParent.length === 0}
            onClick={() => invite(withoutParent.map((s) => s.id))}
          >
            Create for all without parent ({withoutParent.length})
          </Button>
          {data && !data.mailConfigured ? (
            <Badge variant="secondary">Email not configured: share passwords manually</Badge>
          ) : null}
        </div>

        {message ? <p className="text-sm text-green-600">{message}</p> : null}
        {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {skipped.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Skipped students</CardTitle>
              <CardDescription>
                Add a guardian email or phone number to these students, then try again.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {skipped.map((s, i) => (
                <p key={i}>
                  <span className="font-medium">{s.studentName}:</span> {s.reason}
                </p>
              ))}
            </CardContent>
          </Card>
        ) : null}

        {credentials.length > 0 ? (
          <Card className="border-amber-300 bg-amber-50/50">
            <CardHeader>
              <CardTitle className="text-base">Login sheet ({credentials.length})</CardTitle>
              <CardDescription>
                Passwords are shown only now. Download and share them securely. Parents should change
                their password after first login.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() =>
                    downloadCsv(
                      `parent-logins-${todayStamp()}`,
                      credentials.map((c) => ({
                        Student: c.studentName,
                        Parent: c.parentName,
                        "Login (email or phone)": c.loginId,
                        "Temporary password": c.password,
                      })),
                    )
                  }
                >
                  Download CSV
                </Button>
                <Button size="sm" variant="outline" onClick={() => setCredentials([])}>
                  Clear
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <tbody>
                    {credentials.map((c, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-1.5 pr-3">{c.studentName}</td>
                        <td className="py-1.5 pr-3">{c.parentName}</td>
                        <td className="py-1.5 pr-3 font-mono">{c.loginId}</td>
                        <td className="py-1.5 font-mono">{c.password}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Students</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading && !data ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
            {students.map((s) => (
              <div key={s.id} className="rounded-xl border p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${s.name}`}
                    checked={selected.has(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {s.name}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        {s.className} · {s.admissionNumber}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Guardian: {s.guardianName ?? "—"}
                      {s.guardianPhone ? ` · ${s.guardianPhone}` : ""}
                      {s.guardianEmail ? ` · ${s.guardianEmail}` : ""}
                    </p>
                  </div>
                  {s.parents.length > 0 ? (
                    <Badge className="bg-green-600 text-white">{s.parents.length} parent login</Badge>
                  ) : (
                    <Badge variant="secondary">No login</Badge>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setExpanded(expanded === s.id ? null : s.id)}
                  >
                    {expanded === s.id ? "Close" : "Manage"}
                  </Button>
                </div>
                {expanded === s.id ? (
                  <div className="mt-3 space-y-3">
                    {s.parents.map((p) => (
                      <div
                        key={p.userId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 p-2 text-sm"
                      >
                        <div>
                          <p className="font-medium">
                            {p.name}
                            {p.relation ? ` (${p.relation})` : ""}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {p.email ?? p.phone ?? "—"}
                            {!p.isActive ? " · disabled" : ""}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => resetPassword(s, p.userId, p.name)}
                          >
                            Reset password
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => unlink(s.id, p.userId)}
                          >
                            Unlink
                          </Button>
                        </div>
                      </div>
                    ))}
                    <LinkParentForm
                      student={s}
                      onDone={() => reload()}
                      onCredentials={(c) => setCredentials((cur) => [...cur, c])}
                    />
                  </div>
                ) : null}
              </div>
            ))}
            {data && students.length === 0 ? (
              <p className="text-sm text-muted-foreground">No students found.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
