"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { reportsApi, type ReportCardBundle } from "@/lib/api/features";
import { examsApi } from "@/lib/api/school";
import { errorMessage } from "@/lib/api/subscription";
import { loadClassOptions, type ClassOption } from "@/lib/class-options";
import { printReportCards } from "@/lib/documents";
import type { UserRole } from "@/lib/types";

export function ReportCardsView({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const { user } = useAuth();
  const [exams, setExams] = useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [examId, setExamId] = useState("");
  const [classId, setClassId] = useState("");
  const [bundle, setBundle] = useState<ReportCardBundle | null>(null);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!user) return;
    examsApi
      .list()
      .then((res) =>
        setExams(res.examinations.map((e) => ({ id: String(e.id), name: String(e.name) }))),
      )
      .catch((err) => setError(errorMessage(err, "Failed to load exams")));
    loadClassOptions(user.role)
      .then(setClasses)
      .catch((err) => setError(errorMessage(err, "Failed to load classes")));
  }, [user]);

  async function load() {
    if (!examId || !classId) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const res = await reportsApi.reportCards({ examinationId: examId, classId });
      setBundle(res);
      setRemarks(
        Object.fromEntries(res.cards.map((c) => [c.student.id, c.remarks ?? ""])),
      );
    } catch (err) {
      setBundle(null);
      setError(errorMessage(err, "Failed to load report cards"));
    } finally {
      setLoading(false);
    }
  }

  async function saveRemarks() {
    if (!bundle) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const res = await reportsApi.saveRemarks({
        examinationId: examId,
        classId,
        remarks: bundle.cards.map((c) => ({
          studentProfileId: c.student.id,
          remarks: remarks[c.student.id] ?? "",
        })),
      });
      setMessage(`Saved ${res.saved} remark(s).`);
      await load();
    } catch (err) {
      setError(errorMessage(err, "Failed to save remarks"));
    } finally {
      setSaving(false);
    }
  }

  async function printOne(studentId: string) {
    if (!bundle) return;
    try {
      await printReportCards({
        ...bundle,
        cards: bundle.cards
          .filter((c) => c.student.id === studentId)
          .map((c) => ({ ...c, remarks: remarks[c.student.id]?.trim() || null })),
      });
    } catch (err) {
      setError(errorMessage(err, "Failed to open the report card"));
    }
  }

  async function printAll() {
    if (!bundle) return;
    try {
      await printReportCards({
        ...bundle,
        cards: bundle.cards.map((c) => ({
          ...c,
          remarks: remarks[c.student.id]?.trim() || null,
        })),
      });
    } catch (err) {
      setError(errorMessage(err, "Failed to open the report cards"));
    }
  }

  return (
    <DashboardShell allowedRoles={allowedRoles}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Report cards</h1>
          <p className="text-sm text-muted-foreground">
            Generate printable report cards from entered marks. Add teacher remarks, then print or
            save as PDF. The grade scale and pass mark are set in Settings.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56 space-y-1">
            <Label htmlFor="rc-exam">Examination</Label>
            <NativeSelect id="rc-exam" value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">Select exam</option>
              {exams.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-48 space-y-1">
            <Label htmlFor="rc-class">Class</Label>
            <NativeSelect id="rc-class" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Button onClick={load} disabled={!examId || !classId || loading}>
            {loading ? "Loading..." : "Load"}
          </Button>
          {bundle ? (
            <>
              <Button variant="outline" onClick={printAll}>
                Print all ({bundle.cards.length})
              </Button>
              <Button variant="outline" onClick={saveRemarks} disabled={saving}>
                {saving ? "Saving..." : "Save remarks"}
              </Button>
            </>
          ) : null}
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {message ? <p className="text-sm text-green-600">{message}</p> : null}

        {bundle ? (
          <Card>
            <CardHeader>
              <CardTitle>
                {bundle.class.label} · {bundle.examination.name}
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 font-medium">Student</th>
                    <th className="py-2 text-right font-medium">Total</th>
                    <th className="py-2 text-right font-medium">%</th>
                    <th className="py-2 text-center font-medium">Grade</th>
                    <th className="py-2 text-center font-medium">Rank</th>
                    <th className="py-2 text-center font-medium">Result</th>
                    <th className="py-2 font-medium">Remarks</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {bundle.cards.map((c) => (
                    <tr key={c.student.id} className="border-b align-top last:border-0">
                      <td className="py-2">
                        <p className="font-medium">{c.student.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.student.admissionNumber}
                        </p>
                      </td>
                      <td className="py-2 text-right">
                        {c.totalObtained}/{c.totalMax}
                      </td>
                      <td className="py-2 text-right">
                        {c.percentage == null ? "—" : c.percentage.toFixed(1)}
                      </td>
                      <td className="py-2 text-center">{c.grade ?? "—"}</td>
                      <td className="py-2 text-center">{c.rank ?? "—"}</td>
                      <td className="py-2 text-center">
                        <Badge
                          variant={c.result === "FAIL" ? "destructive" : "secondary"}
                          className={c.result === "PASS" ? "bg-green-600 text-white" : undefined}
                        >
                          {c.result}
                        </Badge>
                      </td>
                      <td className="min-w-48 py-2 pr-2">
                        <Input
                          value={remarks[c.student.id] ?? ""}
                          maxLength={500}
                          placeholder="Optional remark"
                          onChange={(e) =>
                            setRemarks((cur) => ({ ...cur, [c.student.id]: e.target.value }))
                          }
                        />
                      </td>
                      <td className="py-2 text-right">
                        <Button size="sm" variant="outline" onClick={() => printOne(c.student.id)}>
                          Print
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </DashboardShell>
  );
}
