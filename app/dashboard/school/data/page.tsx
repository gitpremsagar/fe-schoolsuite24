"use client";

import { useEffect, useRef, useState } from "react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminToolsApi, type ImportResult } from "@/lib/api/features";
import { schoolApi } from "@/lib/api/school";
import { errorMessage } from "@/lib/api/subscription";
import { downloadCsv, downloadXlsx, todayStamp } from "@/lib/files";
import {
  STAFF_SPEC,
  STUDENT_SPEC,
  downloadTemplate,
  parseImportFile,
  type ImportSpec,
} from "@/lib/import-sheets";

const ROLES = ["ADMIN" as const];

type Failure = { row: number; email?: string; error: string };
type Phase = "idle" | "checking" | "checked" | "importing" | "done";

function ImportCard({ spec, title }: { spec: ImportSpec; title: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Array<Record<string, string>>>([]);
  const [fileName, setFileName] = useState("");
  const [unknown, setUnknown] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState("");
  const [failures, setFailures] = useState<Failure[]>([]);
  const [created, setCreated] = useState(0);
  const [credentials, setCredentials] = useState<NonNullable<ImportResult["credentials"]>>([]);
  const [error, setError] = useState("");

  const call = (batch: Array<Record<string, unknown>>, offset: number, dryRun: boolean) =>
    spec.key === "students"
      ? adminToolsApi.importStudents(batch, { rowOffset: offset, dryRun })
      : adminToolsApi.importStaff(batch, { rowOffset: offset, dryRun });

  function reset() {
    setRows([]);
    setFileName("");
    setUnknown([]);
    setFailures([]);
    setCreated(0);
    setCredentials([]);
    setProgress("");
    setError("");
    setPhase("idle");
    if (inputRef.current) inputRef.current.value = "";
  }

  /** Run all rows through the API in batches. */
  async function run(parsed: Array<Record<string, string>>, dryRun: boolean) {
    const all: Failure[] = [];
    const creds: NonNullable<ImportResult["credentials"]> = [];
    let ok = 0;

    // The API only detects duplicates inside one batch, so also check the whole file here.
    if (dryRun) {
      const seen = new Map<string, number>();
      parsed.forEach((row, i) => {
        const key = (spec.key === "students" ? row.admissionNumber : row.email)?.toLowerCase();
        if (!key) return;
        if (seen.has(key)) {
          all.push({
            row: i + 2,
            email: row.email,
            error: `Duplicate of row ${seen.get(key)} in this file`,
          });
        } else {
          seen.set(key, i + 2);
        }
      });
    }

    for (let start = 0; start < parsed.length; start += spec.batchSize) {
      const batch = parsed.slice(start, start + spec.batchSize);
      setProgress(
        `${dryRun ? "Checking" : "Importing"} rows ${start + 1}-${start + batch.length} of ${parsed.length}...`,
      );
      const res = await call(batch, start + 2, dryRun);
      ok += res.created;
      for (const f of res.failed) {
        if (!all.some((x) => x.row === f.row)) all.push(f);
      }
      if (res.credentials) creds.push(...res.credentials);
    }
    all.sort((a, b) => a.row - b.row);
    return { ok, all, creds };
  }

  async function onFile(file: File) {
    reset();
    setFileName(file.name);
    setPhase("checking");
    try {
      const parsed = await parseImportFile(file, spec);
      setRows(parsed.rows);
      setUnknown(parsed.unknownColumns);
      const { ok, all } = await run(parsed.rows, true);
      setCreated(ok);
      setFailures(all);
      setPhase("checked");
    } catch (err) {
      setError(errorMessage(err, "Could not read the file"));
      setPhase("idle");
    } finally {
      setProgress("");
    }
  }

  async function commit() {
    setPhase("importing");
    setError("");
    try {
      const { ok, all, creds } = await run(rows, false);
      setCreated(ok);
      setFailures(all);
      setCredentials(creds);
      setPhase("done");
    } catch (err) {
      setError(errorMessage(err, "Import stopped. Some rows may already have been imported."));
      setPhase("checked");
    } finally {
      setProgress("");
    }
  }

  const busy = phase === "checking" || phase === "importing";

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{spec.note}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => downloadTemplate(spec)}>
            Download template
          </Button>
          <Input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="max-w-xs"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
            }}
          />
          {phase !== "idle" ? (
            <Button type="button" variant="ghost" onClick={reset} disabled={busy}>
              Clear
            </Button>
          ) : null}
        </div>

        {progress ? <p className="text-sm text-muted-foreground">{progress}</p> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {unknown.length > 0 ? (
          <p className="text-xs text-amber-600">
            Ignored unknown columns: {unknown.join(", ")}
          </p>
        ) : null}

        {phase === "checked" ? (
          <div className="space-y-3">
            <p className="text-sm">
              <b>{fileName}</b>: {rows.length} rows read.{" "}
              <Badge variant="secondary">{rows.length - failures.length} look good</Badge>{" "}
              {failures.length > 0 ? (
                <Badge variant="destructive">{failures.length} with problems</Badge>
              ) : null}
            </p>
            {failures.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Rows with problems will be skipped. Fix them in the file and import again if you
                want them included. Already imported rows are never duplicated.
              </p>
            ) : null}
            <Button onClick={commit} disabled={rows.length - failures.length === 0}>
              Import {rows.length - failures.length} valid row(s)
            </Button>
          </div>
        ) : null}

        {phase === "done" ? (
          <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
            <p>
              Imported <b>{created}</b> row(s).{" "}
              {failures.length > 0 ? <b className="text-destructive">{failures.length} failed.</b> : null}
            </p>
            {credentials.length > 0 ? (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">
                  Generated passwords are shown only now. Download them and share them securely.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadCsv(
                      `${spec.key}-logins-${todayStamp()}`,
                      credentials.map((c) => ({
                        Name: c.name,
                        Email: c.email,
                        Password: c.password,
                      })),
                    )
                  }
                >
                  Download logins (CSV)
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        {failures.length > 0 && (phase === "checked" || phase === "done") ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Rows with problems</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadCsv(
                    `${spec.key}-import-errors-${todayStamp()}`,
                    failures.map((f) => ({ Row: f.row, Email: f.email ?? "", Problem: f.error })),
                  )
                }
              >
                Download list
              </Button>
            </div>
            <div className="max-h-64 overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">Row</TableHead>
                    <TableHead>Problem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {failures.slice(0, 200).map((f) => (
                    <TableRow key={`${f.row}-${f.error}`}>
                      <TableCell>{f.row}</TableCell>
                      <TableCell className="text-destructive">{f.error}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

const DATASETS: Array<{
  key: "students" | "staff" | "classes" | "fees" | "attendance" | "marks";
  label: string;
  hint: string;
  range?: boolean;
  year?: boolean;
}> = [
  { key: "students", label: "Students", hint: "All students with class and guardian details" },
  { key: "staff", label: "Staff", hint: "Teachers and employees" },
  { key: "classes", label: "Classes", hint: "Classes, sections and enrolment counts" },
  { key: "fees", label: "Fee payments", hint: "Paid and pending fee records", year: true },
  { key: "attendance", label: "Attendance", hint: "Student attendance by date", range: true },
  { key: "marks", label: "Exam marks", hint: "All recorded marks", year: true },
];

function ExportCard() {
  const [years, setYears] = useState<Array<{ id: string; name: string }>>([]);
  const [yearId, setYearId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    schoolApi.academicYears
      .list()
      .then((res) =>
        setYears(
          res.academicYears.map((y) => ({ id: String(y.id), name: String(y.name ?? y.id) })),
        ),
      )
      .catch(() => undefined);
  }, []);

  async function run(d: (typeof DATASETS)[number]) {
    setBusy(d.key);
    setError("");
    setMessage("");
    try {
      const res = await adminToolsApi.exportDataset(d.key, {
        academicYearId: d.year ? yearId || undefined : undefined,
        from: d.range ? from || undefined : undefined,
        to: d.range ? to || undefined : undefined,
      });
      if (res.rows.length === 0) {
        setMessage(`No ${d.label.toLowerCase()} records to export.`);
        return;
      }
      downloadXlsx(`${d.key}-${todayStamp()}`, res.rows, d.label);
      setMessage(
        `Exported ${res.count} ${d.label.toLowerCase()} row(s).` +
          (res.truncated ? " The export was capped at 50,000 rows; narrow the filters." : ""),
      );
    } catch (err) {
      setError(errorMessage(err, "Export failed"));
    } finally {
      setBusy("");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Export your data</CardTitle>
        <CardDescription>
          Download your school&apos;s data as Excel files any time. Your data always belongs to you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="ex-year">Academic year (fees, marks)</Label>
            <NativeSelect id="ex-year" value={yearId} onChange={(e) => setYearId(e.target.value)}>
              <option value="">Current</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ex-from">Attendance from</Label>
            <Input id="ex-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ex-to">Attendance to</Label>
            <Input id="ex-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {DATASETS.map((d) => (
            <div key={d.key} className="flex items-center justify-between gap-2 rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">{d.label}</p>
                <p className="text-xs text-muted-foreground">{d.hint}</p>
              </div>
              <Button size="sm" variant="outline" disabled={busy !== ""} onClick={() => run(d)}>
                {busy === d.key ? "..." : "Excel"}
              </Button>
            </div>
          ))}
        </div>
        {message ? <p className="text-sm text-emerald-600">{message}</p> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}

export default function DataPage() {
  return (
    <DashboardShell allowedRoles={ROLES}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Import &amp; export</h1>
          <p className="text-sm text-muted-foreground">
            Move your school onto School Suite in minutes: download the template, fill it in, upload
            it. Every file is checked first, and nothing is saved until you confirm.
          </p>
        </div>
        <ImportCard spec={STUDENT_SPEC} title="Import students" />
        <ImportCard spec={STAFF_SPEC} title="Import staff" />
        <ExportCard />
      </div>
    </DashboardShell>
  );
}
