"use client";

import { useMemo, useState } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { schoolApi } from "@/lib/api/school";
import { errorMessage } from "@/lib/api/subscription";
import { formatClassLabel } from "@/lib/class-levels";
import { printStudentIdCards, type StudentIdCardInput } from "@/lib/documents";
import { formatDate } from "@/lib/print";
import { useLoad } from "@/lib/use-load";

const ROLES = ["ADMIN" as const];

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : String(v));
const obj = (v: unknown): Row => (v && typeof v === "object" ? (v as Row) : {});

type StudentRow = StudentIdCardInput & { id: string; classLabel: string; studying: boolean };

function toRow(s: Row): StudentRow {
  const enrollments = Array.isArray(s.enrollments) ? (s.enrollments as Row[]) : [];
  const enrollment = obj(enrollments[0]);
  const klass = obj(enrollment.class);
  const year = obj(enrollment.academicYear);
  const classLabel = klass.classLevel
    ? formatClassLabel(str(klass.classLevel), klass.section ? str(klass.section) : null)
    : "";
  return {
    id: str(s.id),
    name: str(obj(s.user).name),
    admissionNumber: str(s.admissionNumber),
    className: classLabel,
    classLabel,
    academicYear: str(year.name),
    rollNumber: str(enrollment.rollNumber ?? s.rollNumber),
    dateOfBirth: s.dateOfBirth ? formatDate(str(s.dateOfBirth)) : "",
    bloodGroup: str(s.bloodGroup),
    guardianName: str(s.guardianName || s.fatherName),
    guardianPhone: str(s.guardianPhone || obj(s.user).phone),
    studying: s.isCurrentlyStudying !== false,
  };
}

export default function StudentIdCardsPage() {
  const { data, error, loading } = useLoad(() => schoolApi.students.list(), []);
  const school = useLoad(() => schoolApi.me(), []);
  const [classFilter, setClassFilter] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [printError, setPrintError] = useState("");
  const [busy, setBusy] = useState(false);

  const students = useMemo(
    () => (data?.students ?? []).map(toRow).filter((s) => s.studying && s.classLabel),
    [data],
  );
  const classOptions = useMemo(
    () => [...new Set(students.map((s) => s.classLabel))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    [students],
  );
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter(
      (s) =>
        (!classFilter || s.classLabel === classFilter) &&
        (!q || s.name.toLowerCase().includes(q) || s.admissionNumber.toLowerCase().includes(q)),
    );
  }, [students, classFilter, query]);

  const allVisibleSelected = visible.length > 0 && visible.every((s) => selected.has(s.id));

  function toggle(id: string) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function print() {
    const cards = students.filter((s) => selected.has(s.id));
    if (cards.length === 0) return;
    setBusy(true);
    setPrintError("");
    try {
      const sch = (school.data?.school ?? {}) as Row;
      await printStudentIdCards(
        {
          name: str(sch.name) || "School",
          logoUrl: sch.logoUrl ? str(sch.logoUrl) : null,
        },
        cards,
      );
    } catch (err) {
      setPrintError(errorMessage(err, "Failed to open the print view"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardShell allowedRoles={ROLES}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Student ID cards</h1>
          <p className="text-sm text-muted-foreground">
            Select students and print credit-card sized ID cards (8 per A4 sheet). Each card carries a
            QR code with the admission number.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48 space-y-1">
            <Label htmlFor="idc-class">Class</Label>
            <NativeSelect
              id="idc-class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
            >
              <option value="">All classes</option>
              {classOptions.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-56 space-y-1">
            <Label htmlFor="idc-search">Search</Label>
            <Input
              id="idc-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name or admission no."
            />
          </div>
          <Button
            variant="outline"
            onClick={() =>
              setSelected((cur) => {
                const next = new Set(cur);
                if (allVisibleSelected) visible.forEach((s) => next.delete(s.id));
                else visible.forEach((s) => next.add(s.id));
                return next;
              })
            }
            disabled={visible.length === 0}
          >
            {allVisibleSelected ? "Deselect shown" : "Select shown"}
          </Button>
          <Button onClick={print} disabled={busy || selected.size === 0}>
            {busy ? "Preparing..." : `Print ID cards (${selected.size})`}
          </Button>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {printError ? <p className="text-sm text-destructive">{printError}</p> : null}

        <Card>
          <CardHeader>
            <CardTitle>
              Students <span className="text-sm font-normal text-muted-foreground">({visible.length})</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading && !data ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((s) => (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-sm hover:bg-muted/40"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{s.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {s.classLabel} · {s.admissionNumber}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
