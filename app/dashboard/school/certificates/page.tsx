"use client";

import { useMemo, useState } from "react";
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
import { certificatesApi, type CertificateType } from "@/lib/api/features";
import { schoolApi } from "@/lib/api/school";
import { errorMessage } from "@/lib/api/subscription";
import { printCertificate } from "@/lib/documents";
import { formatDate } from "@/lib/print";
import { useLoad } from "@/lib/use-load";

const ROLES = ["ADMIN" as const];

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : String(v));
const obj = (v: unknown): Row => (v && typeof v === "object" ? (v as Row) : {});

const TYPE_LABEL: Record<CertificateType, string> = {
  BONAFIDE: "Bonafide certificate",
  CHARACTER: "Character certificate",
  TRANSFER: "Transfer certificate (TC)",
};

export default function CertificatesPage() {
  const students = useLoad(() => schoolApi.students.list({ all: true }), []);
  const issued = useLoad(() => certificatesApi.list(), []);

  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState("");
  const [type, setType] = useState<CertificateType>("BONAFIDE");
  const [issuedOn, setIssuedOn] = useState(new Date().toISOString().slice(0, 10));
  const [purpose, setPurpose] = useState("");
  const [conduct, setConduct] = useState("Good");
  const [remarks, setRemarks] = useState("");
  const [reason, setReason] = useState("");
  const [lastClass, setLastClass] = useState("");
  const [leavingDate, setLeavingDate] = useState(new Date().toISOString().slice(0, 10));
  const [duesCleared, setDuesCleared] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (students.data?.students ?? [])
      .map((s) => ({
        id: str(s.id),
        name: str(obj(s.user).name),
        admission: str(s.admissionNumber),
        left: s.isCurrentlyStudying === false,
      }))
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.admission.toLowerCase().includes(q))
      .slice(0, 200);
  }, [students.data, query]);

  async function issue(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId) {
      setError("Select a student");
      return;
    }
    if (
      type === "TRANSFER" &&
      !window.confirm(
        "Issuing a Transfer Certificate marks the student as having left the school and removes them from their class. Continue?",
      )
    ) {
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const details: Record<string, unknown> =
        type === "BONAFIDE"
          ? { purpose, remarks }
          : type === "CHARACTER"
            ? { conduct, remarks, purpose }
            : { reason, conduct, remarks, lastClassStudied: lastClass, dateOfLeaving: leavingDate, duesCleared };
      const { certificate } = await certificatesApi.issue({
        studentProfileId: studentId,
        type,
        issuedOn,
        details,
      });
      setMessage(`${certificate.number} issued.`);
      await printCertificate(certificate);
      await issued.reload();
      if (type === "TRANSFER") await students.reload();
    } catch (err) {
      setError(errorMessage(err, "Failed to issue certificate"));
    } finally {
      setSaving(false);
    }
  }

  async function reprint(id: string) {
    try {
      const { certificate } = await certificatesApi.get(id);
      await printCertificate(certificate);
    } catch (err) {
      setError(errorMessage(err, "Failed to open certificate"));
    }
  }

  return (
    <DashboardShell allowedRoles={ROLES}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Certificates</h1>
          <p className="text-sm text-muted-foreground">
            Issue numbered Bonafide, Character and Transfer certificates. Student details are saved
            on the certificate at the time of issue.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Issue a certificate</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 md:grid-cols-2" onSubmit={issue}>
              <div className="space-y-1">
                <Label htmlFor="cert-search">Find student</Label>
                <Input
                  id="cert-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name or admission number"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cert-student">Student</Label>
                <NativeSelect
                  id="cert-student"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  required
                >
                  <option value="">Select student ({options.length})</option>
                  {options.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.admission}
                      {s.left ? " (left)" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cert-type">Type</Label>
                <NativeSelect
                  id="cert-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as CertificateType)}
                >
                  {(Object.keys(TYPE_LABEL) as CertificateType[]).map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABEL[t]}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cert-date">Issue date</Label>
                <Input
                  id="cert-date"
                  type="date"
                  value={issuedOn}
                  onChange={(e) => setIssuedOn(e.target.value)}
                  required
                />
              </div>

              {type !== "TRANSFER" ? (
                <div className="space-y-1 md:col-span-2">
                  <Label>Purpose (optional)</Label>
                  <Input
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g. Passport application, scholarship"
                  />
                </div>
              ) : null}
              {type !== "BONAFIDE" ? (
                <div className="space-y-1">
                  <Label>Conduct</Label>
                  <Input value={conduct} onChange={(e) => setConduct(e.target.value)} />
                </div>
              ) : null}
              {type === "TRANSFER" ? (
                <>
                  <div className="space-y-1">
                    <Label>Date of leaving</Label>
                    <Input
                      type="date"
                      value={leavingDate}
                      onChange={(e) => setLeavingDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Class last studied</Label>
                    <Input
                      value={lastClass}
                      onChange={(e) => setLastClass(e.target.value)}
                      placeholder="Defaults to the current class"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Reason for leaving</Label>
                    <Input value={reason} onChange={(e) => setReason(e.target.value)} />
                  </div>
                  <label className="flex items-center gap-2 text-sm md:col-span-2">
                    <input
                      type="checkbox"
                      checked={duesCleared}
                      onChange={(e) => setDuesCleared(e.target.checked)}
                    />
                    All school dues have been cleared
                  </label>
                </>
              ) : null}
              <div className="space-y-1 md:col-span-2">
                <Label>Remarks (optional)</Label>
                <Textarea
                  rows={2}
                  value={remarks}
                  maxLength={500}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>
              {error ? <p className="text-sm text-destructive md:col-span-2">{error}</p> : null}
              {message ? <p className="text-sm text-green-600 md:col-span-2">{message}</p> : null}
              <div className="md:col-span-2">
                <Button disabled={saving}>{saving ? "Issuing..." : "Issue & print"}</Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Issued certificates</CardTitle>
            <CardDescription>Latest 200. Reprint any time.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            {issued.data?.certificates.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing issued yet.</p>
            ) : null}
            {issued.data?.certificates.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div className="flex items-center gap-3">
                  <Badge variant="outline">{c.number}</Badge>
                  <div>
                    <p className="font-medium">{c.studentName ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {TYPE_LABEL[c.type]} · {formatDate(c.issuedOn)}
                    </p>
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => reprint(c.id)}>
                  Reprint
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
