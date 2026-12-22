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
import { Textarea } from "@/components/ui/textarea";
import { admissionsApi, type AdmissionRow, type AdmissionStatus } from "@/lib/api/features";
import { schoolApi } from "@/lib/api/school";
import { errorMessage } from "@/lib/api/subscription";
import { CLASS_LEVELS, formatClassLabel } from "@/lib/class-levels";
import { formatDate } from "@/lib/print";
import { useLoad } from "@/lib/use-load";

const ROLES = ["ADMIN" as const];

const STATUSES: AdmissionStatus[] = ["ENQUIRY", "APPLIED", "ACCEPTED", "ENROLLED", "REJECTED"];
const STATUS_LABEL: Record<AdmissionStatus, string> = {
  ENQUIRY: "Enquiry",
  APPLIED: "Applied",
  ACCEPTED: "Accepted",
  ENROLLED: "Enrolled",
  REJECTED: "Rejected",
};

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : String(v));

type ClassChoice = { id: string; academicYearId: string; label: string };

function AddEnquiryForm({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k: string, v: string) => setForm((cur) => ({ ...cur, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await admissionsApi.create({ ...form, status: form.status || "ENQUIRY" });
      setForm({});
      setOpen(false);
      onCreated();
    } catch (err) {
      setError(errorMessage(err, "Failed to save"));
    } finally {
      setSaving(false);
    }
  }

  if (!open) return <Button onClick={() => setOpen(true)}>Add enquiry / application</Button>;
  return (
    <Card>
      <CardHeader>
        <CardTitle>New admission record</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
          <div className="space-y-1">
            <Label>Student name *</Label>
            <Input value={form.studentName ?? ""} onChange={(e) => set("studentName", e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label>Applying for class</Label>
            <NativeSelect
              value={form.appliedClassLevel ?? ""}
              onChange={(e) => set("appliedClassLevel", e.target.value)}
            >
              <option value="">—</option>
              {CLASS_LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label>Date of birth</Label>
            <Input type="date" value={form.dateOfBirth ?? ""} onChange={(e) => set("dateOfBirth", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Gender</Label>
            <NativeSelect value={form.gender ?? ""} onChange={(e) => set("gender", e.target.value)}>
              <option value="">—</option>
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label>Father&apos;s name</Label>
            <Input value={form.fatherName ?? ""} onChange={(e) => set("fatherName", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Mother&apos;s name</Label>
            <Input value={form.motherName ?? ""} onChange={(e) => set("motherName", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Guardian phone</Label>
            <Input value={form.guardianPhone ?? ""} onChange={(e) => set("guardianPhone", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Guardian email</Label>
            <Input type="email" value={form.guardianEmail ?? ""} onChange={(e) => set("guardianEmail", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Previous school</Label>
            <Input value={form.previousSchool ?? ""} onChange={(e) => set("previousSchool", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Stage</Label>
            <NativeSelect value={form.status ?? "ENQUIRY"} onChange={(e) => set("status", e.target.value)}>
              {STATUSES.filter((s) => s !== "ENROLLED").map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1 md:col-span-2">
            <Label>Notes</Label>
            <Textarea rows={2} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
          </div>
          {error ? <p className="text-sm text-destructive md:col-span-2">{error}</p> : null}
          <div className="flex gap-2 md:col-span-2">
            <Button disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function EnrollForm({
  admission,
  classes,
  onDone,
}: {
  admission: AdmissionRow;
  classes: ClassChoice[];
  onDone: (message: string) => void;
}) {
  const [classId, setClassId] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [createParent, setCreateParent] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const klass = classes.find((c) => c.id === classId);
    if (!klass) return;
    setSaving(true);
    setError("");
    try {
      const res = await admissionsApi.enroll(admission.id, {
        classId: klass.id,
        academicYearId: klass.academicYearId,
        admissionNumber: admissionNumber.trim() || undefined,
        createParentAccount: createParent,
      });
      let msg = `${admission.studentName} enrolled with admission number ${res.admissionNumber}.`;
      if (res.parent?.password) {
        msg += ` Parent login: ${res.parent.loginId} / ${res.parent.password} (shown once).`;
      } else if (res.parent) {
        msg += ` Linked to existing parent login ${res.parent.loginId}.`;
      }
      if (res.parentWarning) msg += ` Parent account not created: ${res.parentWarning}`;
      onDone(msg);
    } catch (err) {
      setError(errorMessage(err, "Failed to enroll"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-3 rounded-xl border bg-muted/30 p-3 md:grid-cols-3">
      <div className="space-y-1">
        <Label>Class *</Label>
        <NativeSelect value={classId} onChange={(e) => setClassId(e.target.value)} required>
          <option value="">Select class</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="space-y-1">
        <Label>Admission number</Label>
        <Input
          value={admissionNumber}
          onChange={(e) => setAdmissionNumber(e.target.value)}
          placeholder="Auto (ADM0001)"
        />
      </div>
      <label className="flex items-end gap-2 pb-2 text-sm">
        <input type="checkbox" checked={createParent} onChange={(e) => setCreateParent(e.target.checked)} />
        Create parent login
      </label>
      {error ? <p className="text-sm text-destructive md:col-span-3">{error}</p> : null}
      <div className="md:col-span-3">
        <Button size="sm" disabled={saving || !classId}>
          {saving ? "Enrolling..." : "Enroll student"}
        </Button>
      </div>
    </form>
  );
}

export default function AdmissionsPage() {
  const [filter, setFilter] = useState<AdmissionStatus | "ALL">("ALL");
  const { data, error, loading, reload } = useLoad(
    () => admissionsApi.list(filter === "ALL" ? undefined : filter),
    [filter],
  );
  const [classes, setClasses] = useState<ClassChoice[]>([]);
  const [schoolKey, setSchoolKey] = useState("");
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    schoolApi.classes
      .list()
      .then((res) =>
        setClasses(
          res.classes.map((c: Row) => ({
            id: str(c.id),
            academicYearId: str(c.academicYearId),
            label: formatClassLabel(str(c.classLevel), c.section ? str(c.section) : null),
          })),
        ),
      )
      .catch(() => undefined);
    schoolApi
      .me()
      .then((res) => {
        const s = res.school as Row;
        setSchoolKey(str(s.code) || str(s.id));
      })
      .catch(() => undefined);
  }, []);

  const applyUrl = useMemo(
    () =>
      schoolKey && typeof window !== "undefined"
        ? `${window.location.origin}/apply/${encodeURIComponent(schoolKey)}`
        : "",
    [schoolKey],
  );

  async function setStatus(a: AdmissionRow, status: AdmissionStatus) {
    setActionError("");
    try {
      await admissionsApi.update(a.id, { status });
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, "Failed to update"));
    }
  }

  async function remove(a: AdmissionRow) {
    if (!window.confirm(`Delete the record for ${a.studentName}?`)) return;
    try {
      await admissionsApi.remove(a.id);
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, "Failed to delete"));
    }
  }

  return (
    <DashboardShell allowedRoles={ROLES}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Admissions</h1>
          <p className="text-sm text-muted-foreground">
            Track enquiries through to enrolment. Share the public form so parents can apply online.
          </p>
        </div>

        {applyUrl ? (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Public admission form</CardTitle>
              <CardDescription>Share this link or put it on your website / WhatsApp.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Input readOnly value={applyUrl} className="max-w-xl" onFocus={(e) => e.currentTarget.select()} />
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigator.clipboard.writeText(applyUrl).then(() => setMessage("Link copied."))}
              >
                Copy
              </Button>
            </CardContent>
          </Card>
        ) : null}

        <AddEnquiryForm onCreated={reload} />

        <div className="flex flex-wrap gap-2">
          {(["ALL", ...STATUSES] as const).map((s) => (
            <Button
              key={s}
              size="sm"
              variant={filter === s ? "default" : "outline"}
              onClick={() => setFilter(s)}
            >
              {s === "ALL" ? "All" : STATUS_LABEL[s]}
              {s !== "ALL" ? ` (${data?.counts[s] ?? 0})` : ""}
            </Button>
          ))}
        </div>

        {message ? <p className="text-sm text-green-600">{message}</p> : null}
        {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {loading && !data ? <p className="text-sm text-muted-foreground">Loading...</p> : null}

        <div className="space-y-3">
          {data?.admissions.map((a) => (
            <Card key={a.id}>
              <CardContent className="pt-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{a.studentName}</p>
                    <p className="text-sm text-muted-foreground">
                      {a.appliedClassLevel ? `Class ${a.appliedClassLevel} · ` : ""}
                      {a.dateOfBirth ? `DOB ${formatDate(a.dateOfBirth)} · ` : ""}
                      Applied {formatDate(a.createdAt)}
                      {a.source === "PUBLIC_FORM" ? " · via online form" : ""}
                    </p>
                    <p className="text-sm">
                      {a.guardianName || a.fatherName || a.motherName || "—"}
                      {a.guardianPhone ? ` · ${a.guardianPhone}` : ""}
                      {a.guardianEmail ? ` · ${a.guardianEmail}` : ""}
                    </p>
                    {a.notes ? <p className="mt-1 text-sm text-muted-foreground">{a.notes}</p> : null}
                  </div>
                  <Badge
                    variant={a.status === "REJECTED" ? "destructive" : "secondary"}
                    className={a.status === "ENROLLED" ? "bg-green-600 text-white" : undefined}
                  >
                    {STATUS_LABEL[a.status]}
                  </Badge>
                </div>
                {a.status !== "ENROLLED" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(["APPLIED", "ACCEPTED", "REJECTED"] as AdmissionStatus[])
                      .filter((s) => s !== a.status)
                      .map((s) => (
                        <Button key={s} size="sm" variant="outline" onClick={() => setStatus(a, s)}>
                          Mark {STATUS_LABEL[s].toLowerCase()}
                        </Button>
                      ))}
                    {a.status !== "REJECTED" ? (
                      <Button
                        size="sm"
                        onClick={() => setEnrolling(enrolling === a.id ? null : a.id)}
                      >
                        Enroll
                      </Button>
                    ) : null}
                    <Button size="sm" variant="destructive" onClick={() => remove(a)}>
                      Delete
                    </Button>
                  </div>
                ) : null}
                {enrolling === a.id ? (
                  <EnrollForm
                    admission={a}
                    classes={classes}
                    onDone={(msg) => {
                      setMessage(msg);
                      setEnrolling(null);
                      void reload();
                    }}
                  />
                ) : null}
              </CardContent>
            </Card>
          ))}
          {data && data.admissions.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              No records here yet.
            </p>
          ) : null}
        </div>
      </div>
    </DashboardShell>
  );
}
