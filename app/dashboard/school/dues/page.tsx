"use client";

import { useEffect, useMemo, useState } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { feeReportsApi } from "@/lib/api/features";
import { errorMessage } from "@/lib/api/subscription";
import { loadClassOptions, type ClassOption } from "@/lib/class-options";
import { downloadXlsx, todayStamp } from "@/lib/files";
import { rupees } from "@/lib/print";
import { useLoad } from "@/lib/use-load";

const ROLES = ["ADMIN" as const];

export default function DuesPage() {
  const [classId, setClassId] = useState("");
  const [minDue, setMinDue] = useState("");
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    loadClassOptions("ADMIN").then(setClasses).catch(() => undefined);
  }, []);

  const { data, error, loading, reload } = useLoad(
    () =>
      feeReportsApi.defaulters({
        classId: classId || undefined,
        minDue: minDue ? Number(minDue) : undefined,
      }),
    [classId, minDue],
  );

  useEffect(() => setSelected(new Set()), [data]);

  const rows = data?.students ?? [];
  const allSelected = rows.length > 0 && selected.size === rows.length;
  const targets = useMemo(
    () => (selected.size > 0 ? rows.filter((r) => selected.has(r.studentProfileId)) : rows),
    [rows, selected],
  );

  function toggle(id: string) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function sendReminders() {
    if (targets.length === 0) return;
    if (
      !window.confirm(
        `Send a fee reminder to the parents of ${targets.length} student(s)?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const res = await feeReportsApi.remind({
        studentProfileIds: targets.map((t) => t.studentProfileId),
      });
      setMessage(
        `Reminders sent for ${res.students} student(s) (${res.notifiedUsers} parent/student account(s) notified).` +
          (res.withoutParentAccount > 0
            ? ` ${res.withoutParentAccount} student(s) have no parent account yet. Invite them from Parent Accounts.`
            : ""),
      );
    } catch (err) {
      setActionError(errorMessage(err, "Failed to send reminders"));
    } finally {
      setBusy(false);
    }
  }

  function exportExcel() {
    downloadXlsx(
      `fee-dues-${todayStamp()}`,
      rows.map((r) => ({
        "Admission No": r.admissionNumber,
        Student: r.name,
        Class: r.className,
        Guardian: r.guardianName ?? "",
        Phone: r.guardianPhone ?? "",
        Email: r.guardianEmail ?? "",
        "Months due": r.months.map((m) => m.label).join(", "),
        "Events due": r.events.map((e) => e.name).join(", "),
        "Monthly fees due": r.monthlyTotal,
        "Event fees due": r.eventTotal,
        "Total due": r.total,
      })),
      "Dues",
    );
  }

  return (
    <DashboardShell allowedRoles={ROLES}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Dues & reminders</h1>
          <p className="text-sm text-muted-foreground">
            Students with unpaid fees{data ? ` for ${data.academicYear.name}` : ""}. Send reminders
            to parents in one click; a reminder also goes out automatically on the day set in
            Settings.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48 space-y-1">
            <Label htmlFor="dues-class">Class</Label>
            <NativeSelect
              id="dues-class"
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
          <div className="w-40 space-y-1">
            <Label htmlFor="dues-min">Minimum due (₹)</Label>
            <Input
              id="dues-min"
              type="number"
              min={0}
              value={minDue}
              onChange={(e) => setMinDue(e.target.value)}
              placeholder="0"
            />
          </div>
          <Button variant="outline" onClick={exportExcel} disabled={rows.length === 0}>
            Export Excel
          </Button>
          <Button onClick={sendReminders} disabled={busy || rows.length === 0}>
            {busy
              ? "Sending..."
              : selected.size > 0
                ? `Remind selected (${selected.size})`
                : `Remind all (${rows.length})`}
          </Button>
          <Button variant="ghost" onClick={reload} disabled={loading}>
            Refresh
          </Button>
        </div>

        {message ? <p className="text-sm text-green-600">{message}</p> : null}
        {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        {data ? (
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <Card>
              <CardContent className="pt-4">
                <p className="text-2xl font-semibold">{data.summary.count}</p>
                <p className="text-xs text-muted-foreground">Students with dues</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <p className="text-2xl font-semibold text-destructive">
                  {rupees(data.summary.totalDue)}
                </p>
                <p className="text-xs text-muted-foreground">Total outstanding</p>
              </CardContent>
            </Card>
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Defaulters</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {loading && !data ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
            {data && rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending dues. 🎉</p>
            ) : null}
            {rows.length > 0 ? (
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="w-8 py-2">
                      <input
                        type="checkbox"
                        aria-label="Select all"
                        checked={allSelected}
                        onChange={() =>
                          setSelected(
                            allSelected
                              ? new Set()
                              : new Set(rows.map((r) => r.studentProfileId)),
                          )
                        }
                      />
                    </th>
                    <th className="py-2 font-medium">Student</th>
                    <th className="py-2 font-medium">Class</th>
                    <th className="py-2 font-medium">Guardian</th>
                    <th className="py-2 font-medium">Pending</th>
                    <th className="py-2 text-right font-medium">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.studentProfileId} className="border-b last:border-0 align-top">
                      <td className="py-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.name}`}
                          checked={selected.has(r.studentProfileId)}
                          onChange={() => toggle(r.studentProfileId)}
                        />
                      </td>
                      <td className="py-2">
                        <p className="font-medium">{r.name}</p>
                        <p className="text-xs text-muted-foreground">{r.admissionNumber}</p>
                      </td>
                      <td className="py-2">{r.className}</td>
                      <td className="py-2">
                        <p>{r.guardianName ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{r.guardianPhone ?? ""}</p>
                      </td>
                      <td className="py-2">
                        <div className="flex flex-wrap gap-1">
                          {r.months.slice(0, 4).map((m) => (
                            <Badge key={m.key} variant="outline">
                              {m.label}
                            </Badge>
                          ))}
                          {r.months.length > 4 ? (
                            <Badge variant="secondary">+{r.months.length - 4}</Badge>
                          ) : null}
                          {r.events.map((e) => (
                            <Badge key={e.eventFeeId} variant="secondary">
                              {e.name}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-2 text-right font-semibold">{rupees(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
