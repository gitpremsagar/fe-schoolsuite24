"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { PortalPage } from "@/components/portal/portal-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { portalApi, type PortalChild } from "@/lib/api/features";
import { errorMessage } from "@/lib/api/subscription";
import { printReceipt, printReportCards } from "@/lib/documents";
import { formatDate, rupees } from "@/lib/print";
import { dashboardPathForRole } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

function ErrorLine({ message }: { message: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

function Loading() {
  return <p className="text-sm text-muted-foreground">Loading...</p>;
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

function Stat({
  label,
  value,
  hint,
  href,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  href: string;
  tone?: "warn" | "ok";
}) {
  return (
    <Link href={href} className="block">
      <Card className="h-full transition hover:bg-muted/40">
        <CardHeader className="pb-2">
          <CardDescription>{label}</CardDescription>
          <CardTitle
            className={cn(
              "text-2xl",
              tone === "warn" && "text-destructive",
              tone === "ok" && "text-green-600",
            )}
          >
            {value}
          </CardTitle>
        </CardHeader>
        {hint ? (
          <CardContent className="pt-0 text-xs text-muted-foreground">{hint}</CardContent>
        ) : null}
      </Card>
    </Link>
  );
}

function OverviewBody({ child, base }: { child: PortalChild; base: string }) {
  const { data, error, loading } = useLoad(() => portalApi.overview(child.id), [child.id]);
  if (loading && !data) return <Loading />;
  if (!data) return <ErrorLine message={error} />;
  const { attendance, fees, latestResult, homeworkThisWeek } = data;
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 pt-6">
          <div>
            <p className="text-lg font-semibold">{child.name}</p>
            <p className="text-sm text-muted-foreground">
              {child.classLabel ?? "Not enrolled"}
              {child.academicYearName ? ` · ${child.academicYearName}` : ""}
              {" · Adm. "}
              {child.admissionNumber}
            </p>
          </div>
          {child.relation ? <Badge variant="secondary">{child.relation}</Badge> : null}
        </CardContent>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Attendance (this year)"
          value={attendance.year.percent == null ? "—" : `${attendance.year.percent}%`}
          hint={`This month: ${attendance.month.present} present, ${attendance.month.absent} absent`}
          href={`${base}/attendance`}
          tone={
            attendance.year.percent != null && attendance.year.percent < 75 ? "warn" : undefined
          }
        />
        <Stat
          label="Fees due"
          value={fees.totalDue > 0 ? rupees(fees.totalDue) : "All clear"}
          hint={
            fees.totalDue > 0
              ? `${fees.monthsDue} month(s)${fees.eventsDue ? `, ${fees.eventsDue} event fee(s)` : ""}`
              : "No pending dues"
          }
          href={`${base}/fees`}
          tone={fees.totalDue > 0 ? "warn" : "ok"}
        />
        <Stat
          label="Latest result"
          value={latestResult ? latestResult.name : "—"}
          hint={latestResult ? "Tap to view marks" : "No published results yet"}
          href={`${base}/results`}
        />
        <Stat
          label="Homework (7 days)"
          value={String(homeworkThisWeek)}
          hint="Posted by teachers"
          href={`${base}/homework`}
        />
      </div>
    </div>
  );
}

export function PortalOverviewPage() {
  const { user } = useAuth();
  const base = user ? dashboardPathForRole(user.role) : "/dashboard";
  return (
    <PortalPage title="Overview" description="Attendance, fees and results at a glance.">
      {(child) => <OverviewBody child={child} base={base} />}
    </PortalPage>
  );
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function AttendanceBody({ child }: { child: PortalChild }) {
  const now = new Date();
  const [ym, setYm] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const { data, error, loading } = useLoad(
    () => portalApi.attendance(child.id, ym.year, ym.month),
    [child.id, ym.year, ym.month],
  );

  function shift(delta: number) {
    setYm((cur) => {
      const d = new Date(cur.year, cur.month - 1 + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() + 1 };
    });
  }

  const label = new Date(ym.year, ym.month - 1, 1).toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });
  const lead = data && data.days[0] ? data.days[0].weekday : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={() => shift(-1)}>
          Previous
        </Button>
        <p className="font-medium">{label}</p>
        <Button variant="outline" size="sm" onClick={() => shift(1)}>
          Next
        </Button>
      </div>
      <ErrorLine message={error} />
      {loading && !data ? <Loading /> : null}
      {data ? (
        <>
          <div className="grid grid-cols-3 gap-3 text-center">
            <Card>
              <CardContent className="pt-4">
                <p className="text-2xl font-semibold text-green-600">{data.summary.present}</p>
                <p className="text-xs text-muted-foreground">Present</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-2xl font-semibold text-destructive">{data.summary.absent}</p>
                <p className="text-xs text-muted-foreground">Absent</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-2xl font-semibold">
                  {data.summary.percent == null ? "—" : `${data.summary.percent}%`}
                </p>
                <p className="text-xs text-muted-foreground">This month</p>
              </CardContent>
            </Card>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1 font-medium text-muted-foreground">
                {w}
              </div>
            ))}
            {Array.from({ length: lead }).map((_, i) => (
              <div key={`blank-${i}`} />
            ))}
            {data.days.map((d) => (
              <div
                key={d.date}
                title={d.holidayName ?? d.notes ?? undefined}
                className={cn(
                  "flex aspect-square flex-col items-center justify-center rounded-lg border text-sm",
                  d.status === "PRESENT" && "border-green-200 bg-green-50 text-green-800",
                  d.status === "ABSENT" && "border-red-200 bg-red-50 text-red-800",
                  !d.status && d.isHoliday && "border-amber-200 bg-amber-50 text-amber-800",
                  !d.status && !d.isHoliday && "bg-muted/30 text-muted-foreground",
                )}
              >
                <span className="font-medium">{d.day}</span>
                <span className="text-[10px] leading-none">
                  {d.status === "PRESENT" ? "P" : d.status === "ABSENT" ? "A" : d.isHoliday ? "H" : ""}
                </span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>P = Present</span>
            <span>A = Absent</span>
            <span>H = Holiday</span>
          </div>
          {data.days.some((d) => d.holidayName) ? (
            <div className="space-y-1 text-sm">
              {data.days
                .filter((d) => d.holidayName)
                .map((d) => (
                  <p key={d.date}>
                    <span className="text-muted-foreground">{formatDate(d.date)}:</span>{" "}
                    {d.holidayName}
                  </p>
                ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function PortalAttendancePage() {
  return (
    <PortalPage title="Attendance" description="Daily attendance record.">
      {(child) => <AttendanceBody child={child} />}
    </PortalPage>
  );
}

// ---------------------------------------------------------------------------
// Fees
// ---------------------------------------------------------------------------

function statusBadge(status: string) {
  const s = status.toUpperCase();
  if (s === "PAID") return <Badge className="bg-green-600 text-white">Paid</Badge>;
  if (s === "PARTIAL") return <Badge variant="secondary">Partial</Badge>;
  if (s === "WAIVED") return <Badge variant="outline">Waived</Badge>;
  return <Badge variant="destructive">Unpaid</Badge>;
}

function FeesBody({ child }: { child: PortalChild }) {
  const { data, error, loading } = useLoad(() => portalApi.fees(child.id), [child.id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  async function receipt(kind: "monthly" | "event", paymentId: string) {
    setBusy(paymentId);
    setActionError("");
    try {
      const { receipt } = await portalApi.receipt(child.id, kind, paymentId);
      await printReceipt(receipt);
    } catch (err) {
      setActionError(errorMessage(err, "Could not open the receipt"));
    } finally {
      setBusy(null);
    }
  }

  if (loading && !data) return <Loading />;
  if (!data) return <ErrorLine message={error} />;

  const months = data.months.filter((m) => !m.isFuture || m.amountPaid > 0);
  return (
    <div className="space-y-4">
      <ErrorLine message={actionError} />
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="pt-4">
            <p className={cn("text-2xl font-semibold", data.totals.due > 0 && "text-destructive")}>
              {rupees(data.totals.due)}
            </p>
            <p className="text-xs text-muted-foreground">Total due</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-2xl font-semibold text-green-600">{rupees(data.totals.paid)}</p>
            <p className="text-xs text-muted-foreground">
              Paid{data.academicYear ? ` in ${data.academicYear.name}` : ""}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monthly fees</CardTitle>
          <CardDescription>Payments are recorded by the school office.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {months.length === 0 ? (
            <p className="text-sm text-muted-foreground">No fee information available yet.</p>
          ) : null}
          {months.map((m) => (
            <div key={m.key} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-medium">{m.label}</p>
                <p className="text-xs text-muted-foreground">
                  {m.amountPaid > 0
                    ? `Paid ${rupees(m.amountPaid)}${m.paidAt ? ` on ${formatDate(m.paidAt)}` : ""}`
                    : `Fee ${rupees(m.feeAmount)}`}
                  {m.amountDue > 0 && m.amountPaid > 0 ? ` · Balance ${rupees(m.amountDue)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {statusBadge(m.status)}
                {m.receiptAvailable && m.paymentId ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy === m.paymentId}
                    onClick={() => receipt("monthly", m.paymentId!)}
                  >
                    {busy === m.paymentId ? "Opening..." : "Receipt"}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {data.events.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Event fees</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {data.events.map((e) => (
              <div
                key={e.eventFeeId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <p className="font-medium">{e.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {rupees(e.feeAmount)}
                    {e.dueDate ? ` · Due ${formatDate(e.dueDate)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {statusBadge(e.status)}
                  {e.receiptAvailable && e.paymentId ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy === e.paymentId}
                      onClick={() => receipt("event", e.paymentId!)}
                    >
                      {busy === e.paymentId ? "Opening..." : "Receipt"}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function PortalFeesPage() {
  return (
    <PortalPage title="Fees" description="Dues, payments and receipts.">
      {(child) => <FeesBody child={child} />}
    </PortalPage>
  );
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

function ResultsBody({ child }: { child: PortalChild }) {
  const { data, error, loading } = useLoad(() => portalApi.results(child.id), [child.id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  async function reportCard(examinationId: string) {
    setBusy(examinationId);
    setActionError("");
    try {
      const bundle = await portalApi.reportCard(child.id, examinationId);
      await printReportCards(bundle);
    } catch (err) {
      setActionError(errorMessage(err, "Could not open the report card"));
    } finally {
      setBusy(null);
    }
  }

  if (loading && !data) return <Loading />;
  if (!data) return <ErrorLine message={error} />;
  if (data.exams.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Results will appear here once the school publishes them.
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <ErrorLine message={actionError} />
      {data.exams.map((exam) => (
        <Card key={exam.examination.id}>
          <CardHeader>
            <CardTitle>{exam.examination.name}</CardTitle>
            <CardDescription>
              {exam.examination.academicYear} · {formatDate(exam.examination.examDate)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-1.5 pr-2 font-medium">Subject</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Marks</th>
                    <th className="py-1.5 text-right font-medium">Out of</th>
                  </tr>
                </thead>
                <tbody>
                  {exam.subjects.map((s) => (
                    <tr key={s.subjectId} className="border-b last:border-0">
                      <td className="py-1.5 pr-2">{s.name}</td>
                      <td className="py-1.5 pr-2 text-right font-medium">
                        {s.marksObtained ?? "—"}
                      </td>
                      <td className="py-1.5 text-right text-muted-foreground">{s.maxMarks}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="pt-2">Total</td>
                    <td className="pt-2 text-right">{exam.totalObtained}</td>
                    <td className="pt-2 text-right">{exam.totalMax}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                Percentage:{" "}
                <span className="font-semibold">
                  {exam.percentage == null ? "—" : `${exam.percentage}%`}
                </span>
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={busy === exam.examination.id}
                onClick={() => reportCard(exam.examination.id)}
              >
                {busy === exam.examination.id ? "Opening..." : "Report card (PDF)"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function PortalResultsPage() {
  return (
    <PortalPage title="Results" description="Published exam results and report cards.">
      {(child) => <ResultsBody child={child} />}
    </PortalPage>
  );
}

// ---------------------------------------------------------------------------
// Homework
// ---------------------------------------------------------------------------

function HomeworkBody({ child }: { child: PortalChild }) {
  const { data, error, loading } = useLoad(() => portalApi.homework(child.id), [child.id]);
  const [filter, setFilter] = useState<"ALL" | "HOMEWORK" | "DIARY">("ALL");
  const items = useMemo(
    () => (data?.items ?? []).filter((i) => filter === "ALL" || i.kind === filter),
    [data, filter],
  );
  if (loading && !data) return <Loading />;
  if (!data) return <ErrorLine message={error} />;
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["ALL", "HOMEWORK", "DIARY"] as const).map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "default" : "outline"}
            onClick={() => setFilter(f)}
          >
            {f === "ALL" ? "All" : f === "HOMEWORK" ? "Homework" : "Diary"}
          </Button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nothing posted yet.
        </p>
      ) : null}
      {items.map((item) => (
        <Card key={item.id}>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={item.kind === "HOMEWORK" ? "default" : "secondary"}>
                {item.kind === "HOMEWORK" ? "Homework" : "Diary"}
              </Badge>
              {item.subject ? <Badge variant="outline">{item.subject}</Badge> : null}
              {item.dueDate ? (
                <span className="text-xs text-muted-foreground">
                  Due {formatDate(item.dueDate)}
                </span>
              ) : null}
            </div>
            <CardTitle className="text-base">{item.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="whitespace-pre-wrap text-sm">{item.description}</p>
            <p className="text-xs text-muted-foreground">
              {item.postedBy ? `${item.postedBy} · ` : ""}
              {formatDate(item.createdAt)}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function PortalHomeworkPage() {
  return (
    <PortalPage title="Homework & diary" description="Posted by your teachers.">
      {(child) => <HomeworkBody child={child} />}
    </PortalPage>
  );
}

// ---------------------------------------------------------------------------
// Timetable
// ---------------------------------------------------------------------------

const DAY_NAMES: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

function TimetableBody({ child }: { child: PortalChild }) {
  const { data, error, loading } = useLoad(() => portalApi.timetable(child.id), [child.id]);
  if (loading && !data) return <Loading />;
  if (!data) return <ErrorLine message={error} />;
  if (data.slots.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        The timetable has not been published yet.
      </p>
    );
  }
  const days = [1, 2, 3, 4, 5, ...(data.saturdayIsWorkingDay ? [6] : [])];
  const cell = new Map(data.slots.map((s) => [`${s.dayOfWeek}-${s.periodIndex}`, s]));
  const recess = new Set(data.recessAfter);
  const rows: Array<{ kind: "period"; p: number } | { kind: "recess"; p: number }> = [];
  for (let p = 1; p <= data.periodCount; p += 1) {
    rows.push({ kind: "period", p });
    if (recess.has(p)) rows.push({ kind: "recess", p });
  }
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="bg-muted/50 text-left">
            <th className="p-2 font-medium">Period</th>
            {days.map((d) => (
              <th key={d} className="p-2 font-medium">
                {DAY_NAMES[d]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) =>
            r.kind === "recess" ? (
              <tr key={`r-${r.p}`} className="bg-amber-50 text-center text-xs text-amber-800">
                <td colSpan={days.length + 1} className="p-1.5">
                  Recess
                </td>
              </tr>
            ) : (
              <tr key={`p-${r.p}`} className="border-t">
                <td className="p-2 text-muted-foreground">{r.p}</td>
                {days.map((d) => {
                  const s = cell.get(`${d}-${r.p}`);
                  return (
                    <td key={d} className="p-2 align-top">
                      {s ? (
                        <>
                          <p className="font-medium">{s.subject}</p>
                          {s.teacher ? (
                            <p className="text-xs text-muted-foreground">{s.teacher}</p>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

export function PortalTimetablePage() {
  return (
    <PortalPage title="Timetable" description="Weekly class timetable.">
      {(child) => <TimetableBody child={child} />}
    </PortalPage>
  );
}
