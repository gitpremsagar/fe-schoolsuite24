"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingPulseCard } from "@/components/ui/loading-pulse-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { attendanceApi } from "@/lib/api/school";
import { errorMessage, isSubscriptionInactive } from "@/lib/api/subscription";
import { cn } from "@/lib/utils";

type Status = "PRESENT" | "ABSENT";
type RangeData = Awaited<ReturnType<typeof attendanceApi.staffRange>>;
type DayRow = RangeData["days"][number];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function currentMonthRange() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${y}-${pad2(m)}-01`,
    to: `${y}-${pad2(m)}-${pad2(lastDay)}`,
  };
}

function validDateParam(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : value;
}

function fmtTime(v: string | null): string {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isoToTimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function nowTimeInput() {
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

/** Local timestamp for a YYYY-MM-DD day key and HH:mm time. */
function localDateTimeIso(dateKey: string, hhmm: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [h, min] = hhmm.split(":").map(Number);
  return new Date(y, m - 1, d, h, min, 0, 0).toISOString();
}

function attendanceIso(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === "string") return v;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Minutes since local midnight for an ISO timestamp, or null. */
function minutesOfDay(iso: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() * 60 + d.getMinutes();
}

/** Parse "HH:mm" into minutes since midnight; null when malformed. */
function parseHHmm(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function fmtDuration(from: string | null, to: string | null): string {
  if (!from || !to) return "";
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return "";
  return fmtMinutes(Math.round((end - start) / 60000));
}

function fmtMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

function dateLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function isToday(date: string): boolean {
  const now = new Date();
  const key = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  return date === key;
}

function rowFlags(
  row: DayRow,
  workStart: number | null,
  workEnd: number | null,
) {
  const inMinutes = minutesOfDay(row.punchInAt);
  const outMinutes = minutesOfDay(row.punchOutAt);
  const lateMinutes =
    inMinutes != null && workStart != null && inMinutes > workStart
      ? inMinutes - workStart
      : 0;
  const earlyMinutes =
    outMinutes != null && workEnd != null && outMinutes < workEnd
      ? workEnd - outMinutes
      : 0;
  return {
    late: lateMinutes > 0,
    earlyOut: earlyMinutes > 0,
    lateMinutes,
    earlyMinutes,
  };
}

export default function StaffAttendanceDetailPage() {
  return (
    <Suspense fallback={<LoadingPulseCard />}>
      <StaffAttendanceDetailContent />
    </Suspense>
  );
}

function StaffAttendanceDetailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = useParams<{ staffId: string }>();
  const staffId = Array.isArray(params.staffId)
    ? params.staffId[0]
    : params.staffId;

  const defaults = currentMonthRange();
  const [from, setFrom] = useState(
    validDateParam(searchParams.get("from")) ?? defaults.from,
  );
  const [to, setTo] = useState(
    validDateParam(searchParams.get("to")) ?? defaults.to,
  );

  const [data, setData] = useState<RangeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [editorDate, setEditorDate] = useState<string | null>(null);
  const [editPunchIn, setEditPunchIn] = useState(() => nowTimeInput());
  const [editPunchOut, setEditPunchOut] = useState(() => nowTimeInput());
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);

  const rangeValid = Boolean(from && to && from <= to);
  const editorRow =
    editorDate && data
      ? (data.days.find((day) => day.date === editorDate) ?? null)
      : null;
  const editorHasPunchIn = Boolean(editorRow?.punchInAt);
  const editorHasPunchOut = Boolean(editorRow?.punchOutAt);
  const editorIsAbsent = editorRow?.status === "ABSENT";
  const editorHasAnyMark = Boolean(
    editorRow &&
      (editorRow.status != null || editorRow.punchInAt || editorRow.punchOutAt),
  );

  const handleErr = useCallback(
    (err: unknown, fallback: string) => {
      if (isSubscriptionInactive(err)) {
        router.replace("/access-blocked");
        return;
      }
      setError(errorMessage(err, fallback));
    },
    [router],
  );

  const load = useCallback(async () => {
    if (!staffId || !from || !to || from > to) return;
    setLoading(true);
    setError("");
    try {
      const res = await attendanceApi.staffRange(staffId, from, to);
      setData(res);
    } catch (err) {
      handleErr(err, "Failed to load staff attendance");
    } finally {
      setLoading(false);
    }
  }, [staffId, from, to, handleErr]);

  useEffect(() => {
    void load();
  }, [load]);

  const workStart = parseHHmm(data?.workStartTime);
  const workEnd = parseHHmm(data?.workEndTime);

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let earlyOut = 0;
    let missingOut = 0;
    if (!data) {
      return { present, absent, late, earlyOut, missingOut };
    }
    const today = new Date();
    for (const row of data.days) {
      const { late: isLate, earlyOut: isEarly } = rowFlags(
        row,
        workStart,
        workEnd,
      );
      if (row.status === "PRESENT") present += 1;
      if (row.status === "ABSENT") absent += 1;
      if (isLate) late += 1;
      if (isEarly) earlyOut += 1;
      const dayDate = new Date(`${row.date}T00:00:00Z`);
      if (
        row.status === "PRESENT" &&
        row.punchInAt &&
        !row.punchOutAt &&
        !row.isHoliday &&
        dayDate.getTime() <
          Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
      ) {
        missingOut += 1;
      }
    }
    return { present, absent, late, earlyOut, missingOut };
  }, [data, workStart, workEnd]);

  function resetRange() {
    const next = currentMonthRange();
    setFrom(next.from);
    setTo(next.to);
  }

  function switchStaff(nextStaffId: string) {
    if (!nextStaffId || nextStaffId === staffId) return;
    router.replace(
      `/dashboard/school/attendance/staff/${nextStaffId}?from=${from}&to=${to}`,
    );
  }

  function openEditor(row: DayRow) {
    if (saving || row.isHoliday) return;
    const now = nowTimeInput();
    setEditorDate(row.date);
    setEditPunchIn(isoToTimeInput(row.punchInAt) || now);
    setEditPunchOut(isoToTimeInput(row.punchOutAt) || now);
    setEditError("");
    setMessage("");
  }

  function applyLocalDay(
    date: string,
    next: {
      status: Status | null;
      punchInAt: string | null;
      punchOutAt: string | null;
    },
  ) {
    setData((prev) =>
      prev
        ? {
            ...prev,
            days: prev.days.map((day) =>
              day.date === date ? { ...day, ...next } : day,
            ),
          }
        : prev,
    );
  }

  async function persistDay(
    body: {
      staffProfileId: string;
      date: string;
      status: Status | null;
      punchInAt?: string | null;
      punchOutAt?: string | null;
    },
    local: {
      status: Status | null;
      punchInAt: string | null;
      punchOutAt: string | null;
    },
    successMessage: string,
  ) {
    if (!editorRow || !staffId) return;
    const date = editorRow.date;
    setSaving(true);
    setEditError("");
    setError("");
    try {
      const res = await attendanceApi.saveStaffDay(body);
      if (res.attendance) {
        applyLocalDay(date, {
          status: (res.attendance.status as Status) ?? local.status,
          punchInAt: attendanceIso(res.attendance.punchInAt),
          punchOutAt: attendanceIso(res.attendance.punchOutAt),
        });
      } else {
        applyLocalDay(date, local);
      }
      setMessage(successMessage);
      setEditorDate(null);
    } catch (err) {
      setEditError(handleErr(err, "Failed to save attendance") ?? "");
    } finally {
      setSaving(false);
    }
  }

  async function punchIn() {
    if (!editorRow || saving) return;
    if (editorHasPunchIn) {
      setEditError("Punch-in is already recorded for this day.");
      return;
    }
    if (!editPunchIn) {
      setEditError("Choose a punch-in time.");
      return;
    }
    const punchInAt = localDateTimeIso(editorRow.date, editPunchIn);
    await persistDay(
      {
        staffProfileId: staffId,
        date: editorRow.date,
        status: "PRESENT",
        punchInAt,
        punchOutAt: null,
      },
      { status: "PRESENT", punchInAt, punchOutAt: null },
      "Punch-in saved.",
    );
  }

  async function punchOut() {
    if (!editorRow || saving) return;
    const existingIn = editorRow.punchInAt;
    if (!existingIn) {
      setEditError("Punch in first before punching out.");
      return;
    }
    if (editorHasPunchOut) {
      setEditError("Punch-out is already recorded for this day.");
      return;
    }
    if (!editPunchOut) {
      setEditError("Choose a punch-out time.");
      return;
    }
    const punchOutAt = localDateTimeIso(editorRow.date, editPunchOut);
    if (new Date(punchOutAt).getTime() < new Date(existingIn).getTime()) {
      setEditError("Punch-out must be after punch-in.");
      return;
    }
    if (
      new Date(punchOutAt).getTime() - new Date(existingIn).getTime() <
      5 * 60 * 1000
    ) {
      setEditError("Punch-out must be at least 5 minutes after punch-in.");
      return;
    }
    await persistDay(
      {
        staffProfileId: staffId,
        date: editorRow.date,
        status: "PRESENT",
        punchInAt: existingIn,
        punchOutAt,
      },
      { status: "PRESENT", punchInAt: existingIn, punchOutAt },
      "Punch-out saved.",
    );
  }

  async function markAbsent() {
    if (!editorRow || saving) return;
    if (editorHasPunchIn) {
      setEditError("Undo the punch first before marking absent.");
      return;
    }
    await persistDay(
      {
        staffProfileId: staffId,
        date: editorRow.date,
        status: "ABSENT",
        punchInAt: null,
        punchOutAt: null,
      },
      { status: "ABSENT", punchInAt: null, punchOutAt: null },
      "Marked absent.",
    );
  }

  async function undoMark() {
    if (!editorRow || saving) return;
    if (!editorHasAnyMark) return;
    await persistDay(
      {
        staffProfileId: staffId,
        date: editorRow.date,
        status: null,
      },
      { status: null, punchInAt: null, punchOutAt: null },
      "Attendance cleared.",
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href="/dashboard/school/attendance/staff">
            <ArrowLeft className="mr-1 h-4 w-4" />
            Staff register
          </Link>
        </Button>
      </div>

      {data ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{data.staff.name}</h1>
            <p className="text-sm text-muted-foreground">
              {data.staff.employeeCode ? `${data.staff.employeeCode} · ` : ""}
              {data.staff.staffType}
              {data.staff.email ? ` · ${data.staff.email}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label>Staff</Label>
              <Select value={staffId ?? ""} onValueChange={switchStaff}>
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Select staff" />
                </SelectTrigger>
                <SelectContent>
                  {data.staffOptions.map((option) => (
                    <SelectItem
                      key={option.staffProfileId}
                      value={option.staffProfileId}
                    >
                      {option.name}
                      {option.employeeCode ? ` · ${option.employeeCode}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="from-date">From</Label>
              <Input
                id="from-date"
                type="date"
                className="w-40"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="to-date">To</Label>
              <Input
                id="to-date"
                type="date"
                className="w-40"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
            <Button type="button" variant="outline" onClick={resetRange}>
              This month
            </Button>
          </div>
        </div>
      ) : null}

      {data ? (
        <p className="text-sm text-muted-foreground">
          {dateLabel(data.from)} – {dateLabel(data.to)} · Work window{" "}
          {data.workStartTime}–{data.workEndTime}. Punch-ins after{" "}
          {data.workStartTime} or punch-outs before {data.workEndTime} show
          the late/early duration in red. Click Edit on a row to punch in,
          punch out, mark absent, or clear.
        </p>
      ) : null}

      {!rangeValid ? (
        <p className="text-sm text-destructive">
          From must be on or before To.
        </p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-green-600">{message}</p> : null}

      {data && !loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <SummaryCard label="Present" value={summary.present} />
          <SummaryCard label="Absent" value={summary.absent} />
          <SummaryCard
            label="Late punch-in"
            value={summary.late}
            tone={summary.late > 0 ? "bad" : undefined}
          />
          <SummaryCard
            label="Early punch-out"
            value={summary.earlyOut}
            tone={summary.earlyOut > 0 ? "bad" : undefined}
          />
          <SummaryCard
            label="Missing punch-out"
            value={summary.missingOut}
            tone={summary.missingOut > 0 ? "warn" : undefined}
          />
        </div>
      ) : null}

      {loading ? (
        <LoadingPulseCard />
      ) : !data ? null : (
        <div className="overflow-auto rounded-xl border">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted/50">
                <th className="px-3 py-2 text-left font-medium">Date</th>
                <th className="px-3 py-2 text-left font-medium">Day</th>
                <th className="px-3 py-2 text-left font-medium">Punch in</th>
                <th className="px-3 py-2 text-left font-medium">Punch out</th>
                <th className="px-3 py-2 text-left font-medium">Worked</th>
                <th className="px-3 py-2 text-left font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.days.map((row) => {
                const { lateMinutes, earlyMinutes } = rowFlags(
                  row,
                  workStart,
                  workEnd,
                );
                const holiday = row.isHoliday;
                const today = isToday(row.date);
                return (
                  <tr
                    key={row.date}
                    className={cn(
                      "border-t",
                      holiday && "bg-amber-50/60",
                      today &&
                        "outline outline-1 -outline-offset-1 outline-primary/40",
                    )}
                  >
                    <td className="whitespace-nowrap px-3 py-2">
                      {dateLabel(row.date)}
                      {today ? (
                        <span className="ml-1 text-xs font-medium text-primary">
                          Today
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {WEEKDAYS[row.weekday]}
                    </td>
                    <td className="px-3 py-2">
                      {row.punchInAt ? (
                        <span>
                          {fmtTime(row.punchInAt)}
                          {lateMinutes > 0 ? (
                            <span className="ml-1 text-xs font-medium text-red-600">
                              +{fmtMinutes(lateMinutes)} late
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {row.punchOutAt ? (
                        <span>
                          {fmtTime(row.punchOutAt)}
                          {earlyMinutes > 0 ? (
                            <span className="ml-1 text-xs font-medium text-red-600">
                              −{fmtMinutes(earlyMinutes)} early
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                      {fmtDuration(row.punchInAt, row.punchOutAt) || "—"}
                    </td>
                    <td className="px-3 py-2">
                      {holiday ? (
                        <span className="text-xs text-amber-800">Holiday</span>
                      ) : row.status === "ABSENT" ? (
                        <Badge variant="destructive">Absent</Badge>
                      ) : row.status === "PRESENT" ? (
                        <Badge variant="secondary">Present</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Not marked
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={holiday || saving}
                        title={
                          holiday
                            ? "Holidays cannot be edited"
                            : "Edit this day's attendance"
                        }
                        onClick={() => openEditor(row)}
                      >
                        <Pencil className="h-4 w-4" />
                        <span className="sr-only">Edit {row.date}</span>
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={editorDate != null}
        onOpenChange={(open) => {
          if (!open && !saving) setEditorDate(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Staff punch</DialogTitle>
            <DialogDescription>
              {editorRow
                ? `${data?.staff.name ?? ""} · ${dateLabel(editorRow.date)}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="relative space-y-4 py-2">
            {saving ? (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-md bg-background/80">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Saving...</p>
              </div>
            ) : null}

            {editorIsAbsent ? (
              <p className="text-sm text-muted-foreground">
                Marked absent for this day.
              </p>
            ) : editorHasPunchIn ? (
              <p className="text-sm text-muted-foreground">
                Recorded: In {fmtTime(editorRow?.punchInAt ?? null)}
                {editorHasPunchOut
                  ? ` · Out ${fmtTime(editorRow?.punchOutAt ?? null)}`
                  : " · In progress (no punch out yet)"}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                No punch recorded for this day yet.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="punch-in">Punch-in time</Label>
                <Input
                  id="punch-in"
                  type="time"
                  value={editPunchIn}
                  onChange={(e) => setEditPunchIn(e.target.value)}
                  disabled={saving || editorHasPunchIn || editorIsAbsent}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="punch-out">Punch-out time</Label>
                <Input
                  id="punch-out"
                  type="time"
                  value={editPunchOut}
                  onChange={(e) => setEditPunchOut(e.target.value)}
                  disabled={
                    saving ||
                    !editorHasPunchIn ||
                    editorHasPunchOut ||
                    editorIsAbsent
                  }
                />
              </div>
            </div>

            {editError ? (
              <p className="text-sm text-destructive">{editError}</p>
            ) : null}
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
            <div className="flex w-full flex-wrap gap-2">
              <Button
                type="button"
                className="flex-1"
                onClick={() => void punchIn()}
                disabled={saving || editorHasPunchIn || editorIsAbsent}
              >
                Punch in
              </Button>
              <Button
                type="button"
                className="flex-1"
                variant="secondary"
                onClick={() => void punchOut()}
                disabled={
                  saving || !editorHasPunchIn || editorHasPunchOut || editorIsAbsent
                }
              >
                Punch out
              </Button>
              <Button
                type="button"
                className="flex-1"
                variant="destructive"
                onClick={() => void markAbsent()}
                disabled={saving || editorHasPunchIn || editorIsAbsent}
              >
                Absent
              </Button>
              <Button
                type="button"
                className="flex-1"
                variant="outline"
                onClick={() => void undoMark()}
                disabled={saving || !editorHasAnyMark}
              >
                Undo
              </Button>
            </div>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => setEditorDate(null)}
              disabled={saving}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "bad" | "warn";
}) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "text-xl font-semibold",
          tone === "bad" && "text-red-600",
          tone === "warn" && "text-amber-700",
        )}
      >
        {value}
      </p>
    </div>
  );
}
