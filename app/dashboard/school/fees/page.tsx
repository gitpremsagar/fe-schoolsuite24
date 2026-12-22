"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FileText,
  Pencil,
  Printer,
} from "lucide-react";
import { feeReportsApi } from "@/lib/api/features";
import { printReceipt } from "@/lib/documents";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { StudentEditSheet } from "@/components/students/student-edit-sheet";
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
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { schoolApi } from "@/lib/api/school";
import { errorMessage, isSubscriptionInactive } from "@/lib/api/subscription";
import { CLASS_LEVELS, formatClassLabel } from "@/lib/class-levels";
import {
  buildStudentDueNotice,
  studentsWithDues,
  type FeeNoticeStudent,
} from "@/lib/fee-notice";
import { cn } from "@/lib/utils";

type FeeStatus = "PAID" | "PARTIAL" | "UNPAID" | "WAIVED";
type Row = Record<string, unknown>;
type MonthCol = { year: number; month: number; key: string; label: string };
type AuditUser = { id: string; name: string; email: string };
type MonthCell = {
  status: FeeStatus;
  amountDue: number | null;
  amountPaid: number;
  feeAmount?: number | null;
  paidAt: string | null;
  notes: string | null;
  hasPhysicalReceipt?: boolean;
  paymentId: string | null;
  /** False for months before the student's admission date. */
  isApplicable?: boolean;
  createdBy: AuditUser | null;
  updatedBy: AuditUser | null;
  createdAt: string | null;
  updatedAt: string | null;
};
type SortKey = "name" | "class" | string; // month keys look like "2026-04"
type SortDir = "asc" | "desc";
type NoticeMode = "single" | "selected" | "bulk";

const ALL_CLASSES = "__all__";

type StatusFilter = "all" | "studying" | "left";

function isStudying(s: Row): boolean {
  return s.isCurrentlyStudying !== false;
}

function getMonthCell(
  student: Row,
  monthKey: string,
): MonthCell | undefined {
  const monthsMap = (student.months ?? {}) as Record<string, MonthCell>;
  return monthsMap[monthKey];
}

/** Lower rank sorts first in ascending month sort (unpaid on top). */
function monthPaymentRank(cell: MonthCell | undefined): number {
  if (!cell || cell.isApplicable === false) return 3; // N/A last
  if (cell.status === "UNPAID") return 0;
  if (cell.status === "PARTIAL") return 1;
  return 2; // PAID / WAIVED
}

function paidAtTimestamp(cell: MonthCell | undefined): number {
  if (!cell?.paidAt) return Number.POSITIVE_INFINITY;
  const t = new Date(cell.paidAt).getTime();
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

/**
 * Compare two students for a month-column sort starting at `startKey`.
 *
 * 1. Payment status cascades through the clicked month and every later month
 *    (unpaid, then partial, then paid/waived) so later unpaid cells still rise
 *    within earlier paid groups.
 * 2. Only after statuses match through those months, payment dates cascade —
 *    each month uses its own paidAt.
 */
function compareStudentsByMonthCascade(
  a: Row,
  b: Row,
  startKey: string,
  monthCols: MonthCol[],
  dir: number,
): number {
  const startIdx = monthCols.findIndex((m) => m.key === startKey);
  if (startIdx < 0) return 0;

  for (let i = startIdx; i < monthCols.length; i++) {
    const key = monthCols[i].key;
    const ra = monthPaymentRank(getMonthCell(a, key));
    const rb = monthPaymentRank(getMonthCell(b, key));
    if (ra !== rb) return dir * (ra - rb);
  }

  for (let i = startIdx; i < monthCols.length; i++) {
    const key = monthCols[i].key;
    const ca = getMonthCell(a, key);
    const cb = getMonthCell(b, key);
    const rank = monthPaymentRank(ca);
    // Only compare dates for partial/paid/waived months.
    if (rank !== 1 && rank !== 2) continue;
    const ta = paidAtTimestamp(ca);
    const tb = paidAtTimestamp(cb);
    if (ta !== tb) return dir * (ta - tb);
  }

  return dir * str(a.name).localeCompare(str(b.name), undefined, {
    sensitivity: "base",
  });
}

function str(v: unknown): string {
  return v == null ? "" : String(v);
}

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatIndianAmount(value: number): string {
  return value.toLocaleString("en-IN");
}

function monthOrdinal(year: number, month: number): number {
  return year * 12 + month;
}

function leavingMonthOrdinal(leavingDate: string): number | null {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(leavingDate);
  if (dateOnly) {
    return monthOrdinal(Number(dateOnly[1]), Number(dateOnly[2]));
  }
  const d = new Date(leavingDate);
  if (Number.isNaN(d.getTime())) return null;
  return monthOrdinal(d.getUTCFullYear(), d.getUTCMonth() + 1);
}

/** Left students: due only for months strictly before their leaving month. */
function isDueMonthForStudent(student: Row, mo: MonthCol): boolean {
  if (student.isCurrentlyStudying !== false) return true;
  const leavingDate = str(student.leavingDate);
  if (!leavingDate) return false;
  const leaveOrdinal = leavingMonthOrdinal(leavingDate);
  if (leaveOrdinal == null) return false;
  return monthOrdinal(mo.year, mo.month) < leaveOrdinal;
}

function isMonthUpToCurrent(mo: MonthCol): boolean {
  const now = new Date();
  return monthOrdinal(mo.year, mo.month) <= monthOrdinal(
    now.getFullYear(),
    now.getMonth() + 1,
  );
}

function paymentMonthKey(paidAt: string): string | null {
  const dateOnly = /^(\d{4})-(\d{2})-\d{2}/.exec(paidAt);
  if (dateOnly) return `${dateOnly[1]}-${dateOnly[2]}`;
  const d = new Date(paidAt);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const dateOnly = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  if (dateOnly) return dateOnly[1];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return localDateInput(d);
}

function localDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function todayInput(): string {
  return localDateInput(new Date());
}

function monthYearLabel(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthKeyLabel(key: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return key;
  return monthYearLabel(Number(match[1]), Number(match[2]));
}

/** Day of month for a payment timestamp, read in UTC to avoid timezone drift. */
function paymentDayOfMonth(iso: string): number | null {
  const dateOnly = /^\d{4}-\d{2}-(\d{2})/.exec(iso);
  if (dateOnly) return Number(dateOnly[1]);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getUTCDate();
}

function formatCollectionDay(monthKey: string, day: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return String(day);
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, day),
  ).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function statusLetter(status: FeeStatus): string {
  switch (status) {
    case "PAID":
      return "P";
    case "PARTIAL":
      return "H";
    case "WAIVED":
      return "W";
    default:
      return "U";
  }
}

/** Compact day/month for register cells (avoids timezone drift on date-only ISO). */
function formatPaidAtShort(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (dateOnly) {
    const day = Number(dateOnly[3]);
    const monthName = months[Number(dateOnly[2]) - 1];
    if (!monthName || !Number.isFinite(day)) return null;
    return `${day}/${monthName}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getDate()}/${months[d.getMonth()]}`;
}

function formatPaidAtLong(iso: string | null | undefined): string {
  if (!iso) return "—";
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (dateOnly) {
    const day = Number(dateOnly[3]);
    const monthName = months[Number(dateOnly[2]) - 1];
    const year = dateOnly[1];
    if (!monthName || !Number.isFinite(day)) return "—";
    return `${day} ${monthName} ${year}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function statusTitle(cell: MonthCell): string {
  if (cell.isApplicable === false) {
    return "Not applicable\nBefore date of admission";
  }
  const feeValue = feeAmountOf(cell);
  const balance = remainingDue(cell);
  const lines: string[] = [];

  if (cell.status === "UNPAID") {
    lines.push("Unpaid");
  } else if (cell.status === "WAIVED") {
    lines.push("Waived");
  } else if (cell.status === "PARTIAL") {
    lines.push(`Partial · Paid ${cell.amountPaid}`);
  } else {
    lines.push(`Paid ${cell.amountPaid}`);
  }

  lines.push(feeValue != null ? `Fee ${feeValue}` : "Fee not set");
  if (balance != null && balance > 0) {
    lines.push(`Due ${balance}`);
  }
  if (cell.paidAt) {
    const paidLabel = cell.status === "WAIVED" ? "Waiver" : "Payment";
    lines.push(`${paidLabel} date ${formatPaidAtLong(cell.paidAt)}`);
  }
  if (cell.status === "PAID" || cell.status === "PARTIAL") {
    lines.push(
      `Physical receipt: ${cell.hasPhysicalReceipt ? "Available" : "Not available"}`,
    );
  }
  if (cell.createdBy?.name != null) {
    lines.push(`Created by ${cell.createdBy.name}`);
  }
  if (cell.createdAt != null) {
    lines.push(`Created on ${formatDateTime(cell.createdAt)}`);
  }

  return lines.join("\n");
}

/** Fee amount for a cell (class fee, or paid + remaining due). */
function feeAmountOf(cell: {
  status: FeeStatus;
  amountDue: number | null;
  amountPaid: number;
  feeAmount?: number | null;
}): number | null {
  if (cell.feeAmount != null) return cell.feeAmount;
  if (cell.amountDue == null) return null;
  if (cell.status === "PAID" || cell.status === "WAIVED") {
    return cell.amountPaid > 0 ? cell.amountPaid : cell.amountDue;
  }
  return cell.amountPaid + cell.amountDue;
}

/** Outstanding balance stored as amountDue (0 when fully paid or waived). */
function remainingDue(cell: {
  status: FeeStatus;
  amountDue: number | null;
  amountPaid: number;
  feeAmount?: number | null;
}): number | null {
  if (cell.status === "PAID" || cell.status === "WAIVED") return 0;
  if (cell.amountDue == null) return null;
  return Math.max(0, cell.amountDue);
}

function statusFromAmounts(fee: number, paid: number): FeeStatus {
  if (paid <= 0) return "UNPAID";
  if (paid >= fee) return "PAID";
  return "PARTIAL";
}

function classLabel(s: Row, compact = false): string {
  return formatClassLabel(
    str(s.classLevel || s.className),
    str(s.section) || null,
    { compact },
  );
}

function classSortIndex(level: string): number {
  const idx = (CLASS_LEVELS as readonly string[]).indexOf(level);
  return idx >= 0 ? idx : CLASS_LEVELS.length;
}

function statusLabel(status: FeeStatus): string {
  switch (status) {
    case "PAID":
      return "Paid";
    case "PARTIAL":
      return "Partial";
    case "WAIVED":
      return "Waived";
    default:
      return "Unpaid";
  }
}

function statusBadgeClass(status: FeeStatus): string {
  switch (status) {
    case "PAID":
      return "border-transparent bg-emerald-100 text-emerald-800";
    case "PARTIAL":
      return "border-transparent bg-amber-100 text-amber-800";
    case "WAIVED":
      return "border-transparent bg-sky-100 text-sky-800";
    default:
      return "border-transparent bg-rose-50 text-rose-700";
  }
}

type Editor = {
  studentProfileId: string;
  studentName: string;
  year: number;
  month: number;
  key: string;
  mode: "view" | "edit";
  currentStatus: FeeStatus;
  feeAmount: number | null;
  amountDue: number | null;
  amountPaid: number;
  paidAt: string | null;
  notes: string | null;
  hasPhysicalReceipt: boolean;
  createdBy: AuditUser | null;
  updatedBy: AuditUser | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export default function FeesPage() {
  return (
    <Suspense
      fallback={
        <DashboardShell allowedRoles={["ADMIN"]}>
          <LoadingPulseCard />
        </DashboardShell>
      }
    >
      <FeesPageContent />
    </Suspense>
  );
}

function FeesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStudent = searchParams.get("student") ?? "";
  const initialQ = searchParams.get("q") ?? "";
  const initialClassId = searchParams.get("classId") ?? "";
  const initialYear = searchParams.get("year") ?? "";

  const [years, setYears] = useState<Row[]>([]);
  const [classes, setClasses] = useState<Row[]>([]);
  const [filterYearId, setFilterYearId] = useState(initialYear);
  const [filterClassId, setFilterClassId] = useState(
    initialClassId || ALL_CLASSES,
  );
  const [filterStatus, setFilterStatus] = useState<StatusFilter>("studying");
  const [nameQuery, setNameQuery] = useState(initialQ);
  const [focusStudentId, setFocusStudentId] = useState(initialStudent);
  const [months, setMonths] = useState<MonthCol[]>([]);
  const [students, setStudents] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingPayment, setSavingPayment] = useState(false);

  const [editor, setEditor] = useState<Editor | null>(null);
  const [editStatus, setEditStatus] = useState<FeeStatus>("PAID");
  const [editAmountDue, setEditAmountDue] = useState("");
  const [editAmountPaid, setEditAmountPaid] = useState("");
  const [editPaidAt, setEditPaidAt] = useState(todayInput());
  const [editNotes, setEditNotes] = useState("");
  const [editHasPhysicalReceipt, setEditHasPhysicalReceipt] = useState(false);
  const [printingReceiptId, setPrintingReceiptId] = useState<string | null>(null);
  const [receiptSavingKey, setReceiptSavingKey] = useState<string | null>(null);
  const [cellTip, setCellTip] = useState<{
    text: string;
    left: number;
    top: number;
    placement: "top" | "bottom";
  } | null>(null);
  const [editError, setEditError] = useState("");
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [collectionMonth, setCollectionMonth] = useState(currentMonthKey);
  const [editStudentId, setEditStudentId] = useState<string | null>(null);
  const [hoverRowId, setHoverRowId] = useState<string | null>(null);
  const [hoverColKey, setHoverColKey] = useState<string | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeMode, setNoticeMode] = useState<NoticeMode>("bulk");
  const [noticeStudentId, setNoticeStudentId] = useState("");
  const [noticeSelectedIds, setNoticeSelectedIds] = useState<string[]>([]);
  const [noticeUpToKey, setNoticeUpToKey] = useState("");
  const [noticeDueDate, setNoticeDueDate] = useState("");
  const [noticeError, setNoticeError] = useState("");
  const [rowSelectedIds, setRowSelectedIds] = useState<string[]>([]);
  const [generatingNotice, setGeneratingNotice] = useState(false);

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

  useEffect(() => {
    (async () => {
      try {
        const [yr, cls] = await Promise.all([
          schoolApi.academicYears.list(),
          schoolApi.classes.list(),
        ]);
        setYears(yr.academicYears);
        setClasses(cls.classes);
        const current = yr.academicYears.find((y) => y.isCurrent);
        const currentId = current
          ? str(current.id)
          : str(yr.academicYears[0]?.id);
        const yearExists = initialYear
          ? yr.academicYears.some((y) => str(y.id) === initialYear)
          : false;
        setFilterYearId((prev) => prev || (yearExists ? initialYear : currentId));
      } catch (err) {
        handleErr(err, "Failed to load academic years");
      }
    })();
  }, [handleErr, initialYear]);

  const loadRegister = useCallback(async () => {
    if (!filterYearId) return;
    setLoading(true);
    setError("");
    try {
      const res = await schoolApi.fees.register(filterYearId);
      setMonths(res.months);
      setStudents(res.students);
    } catch (err) {
      handleErr(err, "Failed to load fee register");
    } finally {
      setLoading(false);
    }
  }, [filterYearId, handleErr]);

  useEffect(() => {
    void loadRegister();
  }, [loadRegister]);

  const selectedYearName = useMemo(() => {
    const y = years.find((row) => str(row.id) === filterYearId);
    return y ? str(y.name) : "";
  }, [years, filterYearId]);

  const filteredStudents = useMemo(() => {
    if (focusStudentId) {
      return students.filter(
        (s) => str(s.studentProfileId) === focusStudentId,
      );
    }
    const q = nameQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (filterClassId !== ALL_CLASSES && str(s.classId) !== filterClassId) {
        return false;
      }
      if (filterStatus !== "all" && isStudying(s) !== (filterStatus === "studying")) {
        return false;
      }
      if (!q) return true;
      return str(s.name).toLowerCase().includes(q);
    });
  }, [students, filterClassId, filterStatus, nameQuery, focusStudentId]);

  const visibleSelectedIds = useMemo(() => {
    const visible = new Set(
      filteredStudents.map((s) => str(s.studentProfileId)),
    );
    return rowSelectedIds.filter((id) => visible.has(id));
  }, [filteredStudents, rowSelectedIds]);

  const allVisibleSelected =
    filteredStudents.length > 0 &&
    visibleSelectedIds.length === filteredStudents.length;

  const sortedStudents = useMemo(() => {
    if (!sortKey) return filteredStudents;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filteredStudents].sort((a, b) => {
      if (sortKey === "name") {
        return dir * str(a.name).localeCompare(str(b.name), undefined, {
          sensitivity: "base",
        });
      }
      if (sortKey === "class") {
        const byLevel =
          classSortIndex(str(a.classLevel)) - classSortIndex(str(b.classLevel));
        if (byLevel !== 0) return dir * byLevel;
        const bySection = str(a.section).localeCompare(str(b.section), undefined, {
          sensitivity: "base",
        });
        if (bySection !== 0) return dir * bySection;
        return dir * classLabel(a).localeCompare(classLabel(b), undefined, {
          sensitivity: "base",
        });
      }
      return compareStudentsByMonthCascade(a, b, sortKey, months, dir);
    });
  }, [filteredStudents, sortKey, sortDir, months]);

  const monthlyCollectionTotals = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const mo of months) {
      byMonth.set(mo.key, 0);
    }
    let grandTotal = 0;
    for (const student of filteredStudents) {
      const monthsMap = (student.months ?? {}) as Record<string, MonthCell>;
      for (const mo of months) {
        const cell = monthsMap[mo.key];
        if (!cell || cell.isApplicable === false) continue;
        const paid = num(cell.amountPaid);
        byMonth.set(mo.key, (byMonth.get(mo.key) ?? 0) + paid);
        grandTotal += paid;
      }
    }
    return { byMonth, grandTotal };
  }, [filteredStudents, months]);

  const monthlyDueTotals = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const mo of months) {
      byMonth.set(mo.key, 0);
    }
    let grandTotal = 0;
    for (const student of filteredStudents) {
      const monthsMap = (student.months ?? {}) as Record<string, MonthCell>;
      for (const mo of months) {
        const cell = monthsMap[mo.key];
        if (!cell || cell.isApplicable === false) continue;
        if (!isMonthUpToCurrent(mo)) continue;
        if (!isDueMonthForStudent(student, mo)) continue;
        const due = remainingDue(cell) ?? 0;
        byMonth.set(mo.key, (byMonth.get(mo.key) ?? 0) + due);
        grandTotal += due;
      }
    }
    return { byMonth, grandTotal };
  }, [filteredStudents, months]);

  const collectionByPaymentDate = useMemo(() => {
    const sessionMonthKeys = new Set(months.map((mo) => mo.key));
    const byMonth = new Map<string, number>();
    for (const mo of months) {
      byMonth.set(mo.key, 0);
    }
    let grandTotal = 0;
    for (const student of filteredStudents) {
      const monthsMap = (student.months ?? {}) as Record<string, MonthCell>;
      for (const mo of months) {
        const cell = monthsMap[mo.key];
        if (!cell) continue;
        const paid = num(cell.amountPaid);
        if (paid <= 0 || !cell.paidAt) continue;
        const payKey = paymentMonthKey(cell.paidAt);
        if (!payKey || !sessionMonthKeys.has(payKey)) continue;
        byMonth.set(payKey, (byMonth.get(payKey) ?? 0) + paid);
        grandTotal += paid;
      }
    }
    return { byMonth, grandTotal };
  }, [filteredStudents, months]);

  const collectionMonthOptions = useMemo(() => {
    const keys = new Set(months.map((mo) => mo.key));
    keys.add(currentMonthKey());
    if (collectionMonth) keys.add(collectionMonth);
    return [...keys].sort();
  }, [months, collectionMonth]);

  const dailyCollection = useMemo(() => {
    const byDay = new Map<number, { amount: number; payments: number }>();
    let total = 0;
    let payments = 0;

    if (collectionMonth) {
      for (const student of filteredStudents) {
        const monthsMap = (student.months ?? {}) as Record<string, MonthCell>;
        for (const mo of months) {
          const cell = monthsMap[mo.key];
          if (!cell?.paidAt) continue;
          const paid = num(cell.amountPaid);
          if (paid <= 0) continue;
          if (paymentMonthKey(cell.paidAt) !== collectionMonth) continue;
          const day = paymentDayOfMonth(cell.paidAt);
          if (day == null) continue;
          const entry = byDay.get(day) ?? { amount: 0, payments: 0 };
          entry.amount += paid;
          entry.payments += 1;
          byDay.set(day, entry);
          total += paid;
          payments += 1;
        }
      }
    }

    const days = [...byDay.entries()]
      .map(([day, value]) => ({ day, ...value }))
      .sort((a, b) => a.day - b.day);
    const maxAmount = days.reduce((max, d) => Math.max(max, d.amount), 0);
    return { days, total, payments, maxAmount };
  }, [filteredStudents, months, collectionMonth]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir("asc");
  }

  function SortableHead({
    label,
    column,
    className,
    title,
    onMouseEnter,
  }: {
    label: string;
    column: SortKey;
    className?: string;
    title?: string;
    onMouseEnter?: () => void;
  }) {
    const active = sortKey === column;
    const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th className={className} title={title} onMouseEnter={onMouseEnter}>
        <button
          type="button"
          onClick={() => toggleSort(column)}
          className={cn(
            "inline-flex items-center justify-center gap-0.5 font-medium hover:text-foreground",
            active ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {label}
          <Icon className="h-3 w-3 shrink-0 opacity-70" />
        </button>
      </th>
    );
  }

  function openCell(student: Row, mo: MonthCol) {
    setCellTip(null);
    const monthsMap = (student.months ?? {}) as Record<string, MonthCell>;
    const cell = monthsMap[mo.key];
    if (cell?.isApplicable === false) return;
    const currentStatus = cell?.status ?? "UNPAID";
    const feeAmount =
      cell?.feeAmount ??
      feeAmountOf(
        cell ?? {
          status: "UNPAID",
          amountDue:
            student.monthlyFee != null ? num(student.monthlyFee) : null,
          amountPaid: 0,
        },
      ) ??
      (student.monthlyFee != null ? num(student.monthlyFee) : null);
    const amountDue =
      cell != null
        ? remainingDue(cell)
        : feeAmount;
    const amountPaid = cell?.amountPaid ?? 0;
    const paidAt = cell?.paidAt ?? null;
    const notes = cell?.notes ?? null;
    const isPaid = currentStatus === "PAID";
    const openAsView = currentStatus === "PAID" || currentStatus === "PARTIAL";

    setEditor({
      studentProfileId: str(student.studentProfileId),
      studentName: str(student.name),
      year: mo.year,
      month: mo.month,
      key: mo.key,
      mode: openAsView ? "view" : "edit",
      currentStatus,
      feeAmount,
      amountDue,
      amountPaid,
      paidAt,
      notes,
      hasPhysicalReceipt: cell?.hasPhysicalReceipt ?? false,
      createdBy: cell?.createdBy ?? null,
      updatedBy: cell?.updatedBy ?? null,
      createdAt: cell?.createdAt ?? null,
      updatedAt: cell?.updatedAt ?? null,
    });
    setEditStatus(
      currentStatus === "WAIVED"
        ? "WAIVED"
        : currentStatus === "UNPAID"
          ? "PAID"
          : feeAmount != null
            ? statusFromAmounts(feeAmount, amountPaid)
            : currentStatus,
    );
    setEditAmountDue(feeAmount != null ? String(feeAmount) : "");
    setEditAmountPaid(
      currentStatus === "PAID"
        ? feeAmount != null
          ? String(feeAmount)
          : String(amountPaid)
        : currentStatus === "PARTIAL"
          ? String(amountPaid)
          : currentStatus === "UNPAID"
            ? feeAmount != null
              ? String(feeAmount)
              : "0"
            : String(amountPaid),
    );
    setEditPaidAt(toDateInput(paidAt) || todayInput());
    setEditNotes(notes ?? "");
    setEditHasPhysicalReceipt(cell?.hasPhysicalReceipt ?? false);
    setEditError("");
  }

  function startEditingPayment() {
    setEditor((prev) => (prev ? { ...prev, mode: "edit" } : prev));
    setEditError("");
  }

  function setReceiptFlag(
    studentId: string,
    monthKey: string,
    value: boolean,
  ) {
    setStudents((prev) =>
      prev.map((s) => {
        if (str(s.studentProfileId) !== studentId) return s;
        const monthsMap = (s.months ?? {}) as Record<string, MonthCell>;
        const current = monthsMap[monthKey];
        if (!current) return s;
        return {
          ...s,
          months: {
            ...monthsMap,
            [monthKey]: { ...current, hasPhysicalReceipt: value },
          },
        };
      }),
    );
  }

  async function printCellReceipt(paymentId: string) {
    setPrintingReceiptId(paymentId);
    setError("");
    try {
      const { receipt } = await feeReportsApi.receipt(paymentId);
      await printReceipt(receipt);
    } catch (err) {
      handleErr(err, "Failed to open receipt");
    } finally {
      setPrintingReceiptId(null);
    }
  }

  async function togglePhysicalReceipt(
    student: Row,
    mo: MonthCol,
    cell: MonthCell,
    next: boolean,
  ) {
    if (!cell.paymentId) return;
    const studentId = str(student.studentProfileId);
    const key = `${studentId}:${mo.key}`;
    if (receiptSavingKey === key) return;
    setReceiptSavingKey(key);
    setError("");
    setMessage("");
    setReceiptFlag(studentId, mo.key, next);
    try {
      await schoolApi.fees.updateReceipt(cell.paymentId, next);
      setMessage(
        next
          ? "Physical receipt marked available."
          : "Physical receipt marked not available.",
      );
    } catch (err) {
      setReceiptFlag(studentId, mo.key, !next);
      handleErr(err, "Failed to update physical receipt");
    } finally {
      setReceiptSavingKey(null);
    }
  }

  const editFeeAmount = Number(editAmountDue);
  const editPaidAmountNum = Number(editAmountPaid);
  const calculatedDueAmount =
    editAmountDue.trim() === "" || Number.isNaN(editFeeAmount)
      ? null
      : Math.max(
          0,
          editFeeAmount -
            (editAmountPaid.trim() === "" || Number.isNaN(editPaidAmountNum)
              ? 0
              : editPaidAmountNum),
        );

  async function savePayment() {
    if (!editor || !filterYearId) return;
    setSavingPayment(true);
    setEditError("");
    setError("");
    setMessage("");
    try {
      const feeAmount = Number(editAmountDue);
      if (editAmountDue.trim() === "" || Number.isNaN(feeAmount) || feeAmount < 0) {
        setEditError("Fee amount is missing. Set the class monthly fee first.");
        setSavingPayment(false);
        return;
      }

      const amountPaid = Number(editAmountPaid);
      if (
        editAmountPaid.trim() === "" ||
        Number.isNaN(amountPaid) ||
        amountPaid < 0
      ) {
        setEditError("Enter a valid amount paid.");
        setSavingPayment(false);
        return;
      }

      const amountDue =
        calculatedDueAmount == null
          ? Math.max(0, feeAmount - amountPaid)
          : calculatedDueAmount;
      const status =
        editStatus === "WAIVED"
          ? "WAIVED"
          : statusFromAmounts(feeAmount, amountPaid);

      if ((status === "PAID" || status === "PARTIAL") && !editPaidAt) {
        setEditError("Payment date is required for Paid or Partial.");
        setSavingPayment(false);
        return;
      }

      await schoolApi.fees.upsertPayment({
        studentProfileId: editor.studentProfileId,
        academicYearId: filterYearId,
        year: editor.year,
        month: editor.month,
        status,
        feeAmount,
        amountDue,
        amountPaid: status === "UNPAID" ? 0 : amountPaid,
        paidAt:
          status === "PAID" ||
          status === "PARTIAL" ||
          (status === "WAIVED" && editPaidAt)
            ? editPaidAt
            : null,
        notes: editNotes.trim() || null,
        hasPhysicalReceipt:
          (status === "PAID" || status === "PARTIAL") &&
          editHasPhysicalReceipt,
      });
      setMessage("Fee payment updated.");
      setEditor(null);
      await loadRegister();
    } catch (err) {
      handleErr(err, "Failed to save fee payment");
    } finally {
      setSavingPayment(false);
    }
  }

  const showClassColumn =
    filterClassId === ALL_CLASSES && !focusStudentId;

  function hoverBg(rowId: string | null, colKey?: string): string {
    const rowOn = rowId != null && hoverRowId === rowId;
    const colOn = colKey != null && hoverColKey === colKey;
    if (rowOn && colOn) return "bg-sky-100";
    if (rowOn || colOn) return "bg-sky-50";
    return "";
  }

  function setHover(rowId: string | null, colKey: string | null) {
    setHoverRowId(rowId);
    setHoverColKey(colKey);
  }

  function showCellTip(el: HTMLElement, text: string) {
    const rect = el.getBoundingClientRect();
    const maxWidth = 280;
    const left = Math.min(
      Math.max(8, rect.left + rect.width / 2 - maxWidth / 2),
      Math.max(8, window.innerWidth - maxWidth - 8),
    );
    const placement =
      rect.bottom + 190 > window.innerHeight ? "top" : "bottom";
    setCellTip({
      text,
      left,
      top: placement === "top" ? rect.top - 8 : rect.bottom + 8,
      placement,
    });
  }

  function hideCellTip() {
    setCellTip(null);
  }

  function clearHover() {
    setHoverRowId(null);
    setHoverColKey(null);
  }

  function defaultNoticeMonth(): string {
    const now = new Date();
    const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    return months.some((month) => month.key === currentKey)
      ? currentKey
      : (months.at(-1)?.key ?? "");
  }

  function toggleRowSelected(studentId: string, checked: boolean) {
    setRowSelectedIds((prev) => {
      if (checked) {
        return prev.includes(studentId) ? prev : [...prev, studentId];
      }
      return prev.filter((id) => id !== studentId);
    });
  }

  function toggleSelectAllVisible(checked: boolean) {
    const visibleIds = filteredStudents.map((s) => str(s.studentProfileId));
    setRowSelectedIds((prev) => {
      if (checked) {
        const merged = new Set([...prev, ...visibleIds]);
        return [...merged];
      }
      const drop = new Set(visibleIds);
      return prev.filter((id) => !drop.has(id));
    });
  }

  function openNoticeDialog(mode: NoticeMode, studentId = "") {
    setNoticeMode(mode);
    setNoticeStudentId(studentId);
    setNoticeSelectedIds(
      mode === "selected"
        ? visibleSelectedIds
        : mode === "single" && studentId
          ? [studentId]
          : [],
    );
    setNoticeUpToKey(defaultNoticeMonth());
    setNoticeDueDate("");
    setNoticeError("");
    setNoticeOpen(true);
  }

  function openDueNoticeFromHeader() {
    if (visibleSelectedIds.length > 0) {
      openNoticeDialog("selected");
      return;
    }
    openNoticeDialog("bulk");
  }

  async function generateNotice() {
    setNoticeError("");
    if (!noticeUpToKey) {
      setNoticeError("Select the month up to which dues should be included.");
      return;
    }
    if (!noticeDueDate) {
      setNoticeError("Select a due date.");
      return;
    }

    const noticeStudents = filteredStudents as FeeNoticeStudent[];
    const notices =
      noticeMode === "single"
        ? (() => {
            const student = noticeStudents.find(
              (row) => str(row.studentProfileId) === noticeStudentId,
            );
            if (!student) return [];
            const notice = buildStudentDueNotice(
              student,
              months,
              noticeUpToKey,
            );
            return notice ? [notice] : [];
          })()
        : noticeMode === "selected"
          ? (() => {
              const selected = new Set(noticeSelectedIds);
              const chosen = (students as FeeNoticeStudent[]).filter((row) =>
                selected.has(str(row.studentProfileId)),
              );
              return studentsWithDues(chosen, months, noticeUpToKey);
            })()
          : studentsWithDues(noticeStudents, months, noticeUpToKey);

    if (notices.length === 0) {
      setNoticeError(
        noticeMode === "single"
          ? "This student has no unpaid or partial fees in the selected period."
          : noticeMode === "selected"
            ? "None of the selected students have unpaid or partial fees in the selected period."
            : "No students in the current filtered list have dues in the selected period.",
      );
      return;
    }

    setGeneratingNotice(true);
    try {
      const { generateFeeNoticePdf } = await import(
        "@/lib/fee-notice-pdf"
      );
      await generateFeeNoticePdf({
        notices,
        dueDate: noticeDueDate,
        mode: notices.length === 1 ? "single" : "bulk",
      });
      setNoticeOpen(false);
    } catch (err) {
      setNoticeError(errorMessage(err, "Failed to generate fee due notice"));
    } finally {
      setGeneratingNotice(false);
    }
  }

  return (
    <DashboardShell allowedRoles={["ADMIN"]}>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">Fees</h1>
          <Input
            id="fee-student-search"
            value={nameQuery}
            onChange={(e) => {
              setFocusStudentId("");
              setNameQuery(e.target.value);
            }}
            placeholder="Search by name..."
            className="min-w-[12rem] flex-1 sm:max-w-xs"
            aria-label="Search student"
          />
          <Select
            value={filterClassId}
            onValueChange={(v) => {
              setFocusStudentId("");
              setFilterClassId(v);
            }}
          >
            <SelectTrigger className="w-48" aria-label="Class">
              <SelectValue placeholder="All classes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_CLASSES}>All classes</SelectItem>
              {classes.map((c) => (
                <SelectItem key={str(c.id)} value={str(c.id)}>
                  {formatClassLabel(
                    str(c.classLevel) || str(c.name),
                    str(c.section) || null,
                    { compact: true },
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filterStatus}
            onValueChange={(v) => {
              setFocusStudentId("");
              setFilterStatus(v as StatusFilter);
            }}
          >
            <SelectTrigger className="w-44" aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="studying">Currently studying</SelectItem>
              <SelectItem value="left">Left school</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={filterYearId}
            onValueChange={(v) => {
              setFocusStudentId("");
              setFilterYearId(v);
            }}
          >
            <SelectTrigger className="w-48" aria-label="Session">
              <SelectValue placeholder="Session" />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={str(y.id)} value={str(y.id)}>
                  {str(y.name)}
                  {y.isCurrent ? " (current)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            onClick={openDueNoticeFromHeader}
            disabled={loading || filteredStudents.length === 0}
          >
            <FileText data-icon="inline-start" />
            {visibleSelectedIds.length > 0
              ? `Issue Due Fee Notice (${visibleSelectedIds.length})`
              : "Issue Due Fee Notice"}
          </Button>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {message ? <p className="text-sm text-green-600">{message}</p> : null}

        <div>
          {loading ? (
            <LoadingPulseCard />
          ) : students.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {selectedYearName
                ? `No enrolled students for ${selectedYearName}.`
                : "No students."}
            </p>
          ) : filteredStudents.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No students match the current search, class, or status filter.
            </p>
          ) : (
            <div className="space-y-6">
            <div
              className="max-h-[calc(100vh-10rem)] max-w-full overflow-auto rounded-xl border"
              onMouseLeave={() => {
                clearHover();
                hideCellTip();
              }}
              onScroll={hideCellTip}
            >
              <table className="w-max min-w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-muted">
                    <th
                      className="sticky left-0 top-0 z-30 w-8 min-w-8 max-w-8 bg-muted px-1 py-2 text-center shadow-[0_1px_0_0_hsl(var(--border))]"
                      onMouseEnter={clearHover}
                    >
                      <input
                        type="checkbox"
                        className="size-3.5 accent-foreground"
                        checked={allVisibleSelected}
                        ref={(el) => {
                          if (el) {
                            el.indeterminate =
                              visibleSelectedIds.length > 0 &&
                              !allVisibleSelected;
                          }
                        }}
                        onChange={(e) =>
                          toggleSelectAllVisible(e.target.checked)
                        }
                        aria-label="Select all visible students"
                      />
                    </th>
                    <th
                      className="sticky left-8 top-0 z-30 w-10 min-w-10 max-w-10 bg-muted px-1 py-2 text-center font-medium shadow-[0_1px_0_0_hsl(var(--border))]"
                      onMouseEnter={clearHover}
                    >
                      #
                    </th>
                    {showClassColumn ? (
                      <SortableHead
                        label="Class"
                        column="class"
                        className="sticky left-[4.5rem] top-0 z-30 w-28 min-w-28 max-w-28 bg-muted px-3 py-2 text-left shadow-[0_1px_0_0_hsl(var(--border))]"
                        onMouseEnter={clearHover}
                      />
                    ) : null}
                    <SortableHead
                      label="Student"
                      column="name"
                      className={cn(
                        "sticky top-0 z-30 w-40 min-w-40 max-w-40 bg-muted px-3 py-2 text-left shadow-[0_1px_0_0_hsl(var(--border))]",
                        showClassColumn ? "left-[11.5rem]" : "left-[4.5rem]",
                      )}
                      onMouseEnter={clearHover}
                    />
                    <th
                      className={cn(
                        "sticky top-0 z-30 w-16 min-w-16 max-w-16 bg-muted px-2 py-2 text-left font-medium shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12),0_1px_0_0_hsl(var(--border))]",
                        showClassColumn ? "left-[21.5rem]" : "left-[14.5rem]",
                      )}
                      onMouseEnter={clearHover}
                    >
                      Fee
                    </th>
                    {months.map((mo) => (
                      <SortableHead
                        key={mo.key}
                        label={mo.label.split(" ")[0]}
                        column={mo.key}
                        title={`${mo.label} · Unpaid first through later months, then each month's own payment date`}
                        className={cn(
                          "sticky top-0 z-20 min-w-[4rem] px-1 py-2 text-center shadow-[0_1px_0_0_hsl(var(--border))]",
                          hoverColKey === mo.key ? "bg-sky-100" : "bg-muted",
                        )}
                        onMouseEnter={() => setHover(null, mo.key)}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedStudents.map((s, index) => {
                    const id = str(s.studentProfileId);
                    const monthsMap = (s.months ?? {}) as Record<
                      string,
                      MonthCell
                    >;
                    return (
                      <tr key={id}>
                        <td
                          className={cn(
                            "sticky left-0 z-10 w-8 min-w-8 max-w-8 border-t px-1 py-1 text-center",
                            hoverBg(id) || "bg-background",
                          )}
                          onMouseEnter={() => setHover(id, null)}
                        >
                          <input
                            type="checkbox"
                            className="size-3.5 accent-foreground"
                            checked={rowSelectedIds.includes(id)}
                            onChange={(e) =>
                              toggleRowSelected(id, e.target.checked)
                            }
                            aria-label={`Select ${str(s.name)}`}
                          />
                        </td>
                        <td
                          className={cn(
                            "sticky left-8 z-10 w-10 min-w-10 max-w-10 border-t px-1 py-1 text-center text-muted-foreground",
                            hoverBg(id) || "bg-background",
                          )}
                          onMouseEnter={() => setHover(id, null)}
                        >
                          {index + 1}
                        </td>
                        {showClassColumn ? (
                          <td
                            className={cn(
                              "sticky left-[4.5rem] z-10 w-28 min-w-28 max-w-28 truncate border-t px-3 py-1",
                              hoverBg(id) || "bg-background",
                            )}
                            title={classLabel(s)}
                            onMouseEnter={() => setHover(id, null)}
                          >
                            {classLabel(s, true)}
                          </td>
                        ) : null}
                        <td
                          className={cn(
                            "sticky z-10 w-40 min-w-40 max-w-40 border-t px-3 py-1 font-medium",
                            showClassColumn ? "left-[11.5rem]" : "left-[4.5rem]",
                            hoverBg(id) || "bg-background",
                          )}
                          title={str(s.name)}
                          onMouseEnter={() => setHover(id, null)}
                        >
                          <span className="inline-flex max-w-full items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditStudentId(id)}
                              className="inline-flex shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title="Edit student"
                              aria-label={`Edit ${str(s.name)}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openNoticeDialog("single", id)}
                              className="inline-flex shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title="Generate fee due notice"
                              aria-label={`Generate fee due notice for ${str(s.name)}`}
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                            <span className="truncate">{str(s.name)}</span>
                          </span>
                        </td>
                        <td
                          className={cn(
                            "sticky z-10 w-16 min-w-16 max-w-16 border-t px-2 py-1 text-muted-foreground shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]",
                            showClassColumn ? "left-[21.5rem]" : "left-[14.5rem]",
                            hoverBg(id) || "bg-background",
                          )}
                          onMouseEnter={() => setHover(id, null)}
                        >
                          {s.monthlyFee != null ? num(s.monthlyFee) : "—"}
                        </td>
                        {months.map((mo) => {
                          const cell = monthsMap[mo.key] ?? {
                            status: "UNPAID" as FeeStatus,
                            amountDue: null,
                            amountPaid: 0,
                            feeAmount: null,
                            paidAt: null,
                            notes: null,
                            paymentId: null,
                            isApplicable: true,
                            createdBy: null,
                            updatedBy: null,
                            createdAt: null,
                            updatedAt: null,
                          };
                          const applicable = cell.isApplicable !== false;
                          const colHighlight = hoverBg(id, mo.key);
                          if (!applicable) {
                            return (
                              <td
                                key={mo.key}
                                className={cn("p-1 text-center", colHighlight)}
                                onMouseEnter={() => setHover(id, mo.key)}
                              >
                                <span
                                  onMouseEnter={(e) =>
                                    showCellTip(
                                      e.currentTarget,
                                      statusTitle({
                                        ...cell,
                                        isApplicable: false,
                                      }),
                                    )
                                  }
                                  onMouseLeave={hideCellTip}
                                  className="mx-auto flex h-9 w-14 items-center justify-center rounded bg-transparent text-[10px] font-medium text-muted-foreground/70"
                                >
                                  N/A
                                </span>
                              </td>
                            );
                          }
                          const paidAtShort =
                            cell.status === "PAID"
                              ? formatPaidAtShort(cell.paidAt)
                              : null;
                          const partialDue =
                            cell.status === "PARTIAL"
                              ? remainingDue(cell)
                              : null;
                          const subline =
                            paidAtShort ??
                            (partialDue != null ? `due ${partialDue}` : "\u00a0");
                          return (
                            <td
                              key={mo.key}
                              className={cn(
                                "relative p-1 text-center",
                                colHighlight,
                              )}
                              onMouseEnter={() => setHover(id, mo.key)}
                            >
                              <button
                                type="button"
                                onMouseEnter={(e) =>
                                  showCellTip(e.currentTarget, statusTitle(cell))
                                }
                                onMouseLeave={hideCellTip}
                                onClick={() => openCell(s, mo)}
                                className={cn(
                                  "mx-auto flex h-9 w-14 flex-col items-center justify-center rounded px-1 py-0.5 text-[11px] font-semibold leading-tight",
                                  cell.status === "PAID" &&
                                    "bg-emerald-100 text-emerald-800",
                                  cell.status === "PARTIAL" &&
                                    "bg-amber-100 text-amber-800",
                                  cell.status === "WAIVED" &&
                                    "bg-sky-100 text-sky-800",
                                  cell.status === "UNPAID" &&
                                    "bg-rose-50 text-rose-700 hover:bg-rose-100",
                                )}
                              >
                                <span>{statusLetter(cell.status)}</span>
                                <span className="h-2.5 text-[9px] font-medium opacity-80">
                                  {subline}
                                </span>
                              </button>
                              {cell.paymentId != null &&
                              (cell.status === "PAID" ||
                                cell.status === "PARTIAL") ? (
                                <label
                                  onMouseEnter={(e) =>
                                    showCellTip(
                                      e.currentTarget,
                                      statusTitle(cell),
                                    )
                                  }
                                  onMouseLeave={hideCellTip}
                                  className={cn(
                                    "absolute right-1 top-1 z-10 inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded bg-white/90 shadow-sm ring-1 ring-black/10",
                                    receiptSavingKey === `${id}:${mo.key}` &&
                                      "cursor-wait opacity-60",
                                  )}
                                >
                                  <input
                                    type="checkbox"
                                    className="h-3 w-3 cursor-pointer accent-emerald-600"
                                    checked={cell.hasPhysicalReceipt === true}
                                    disabled={
                                      receiptSavingKey === `${id}:${mo.key}`
                                    }
                                    onChange={(e) =>
                                      void togglePhysicalReceipt(
                                        s,
                                        mo,
                                        cell,
                                        e.target.checked,
                                      )
                                    }
                                    aria-label={`Physical receipt available for ${str(
                                      s.name,
                                    )}, ${monthYearLabel(mo.year, mo.month)}`}
                                  />
                                </label>
                              ) : null}
                              {cell.paymentId != null &&
                              (cell.status === "PAID" ||
                                cell.status === "PARTIAL") ? (
                                <button
                                  type="button"
                                  title="Print receipt"
                                  aria-label={`Print receipt for ${str(s.name)}, ${monthYearLabel(mo.year, mo.month)}`}
                                  disabled={printingReceiptId === cell.paymentId}
                                  onClick={() =>
                                    void printCellReceipt(cell.paymentId!)
                                  }
                                  className="absolute left-1 top-1 z-10 inline-flex h-4 w-4 items-center justify-center rounded bg-white/90 shadow-sm ring-1 ring-black/10 disabled:opacity-60"
                                >
                                  <Printer className="h-3 w-3 text-slate-700" />
                                </button>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/80 font-semibold">
                    <td
                      className="sticky left-0 z-20 w-8 min-w-8 max-w-8 border-t bg-muted px-1 py-2"
                      onMouseEnter={clearHover}
                    />
                    <td
                      className="sticky left-8 z-20 w-10 min-w-10 max-w-10 border-t bg-muted px-1 py-2"
                      onMouseEnter={clearHover}
                    />
                    {showClassColumn ? (
                      <td
                        className="sticky left-[4.5rem] z-20 w-28 min-w-28 max-w-28 border-t bg-muted px-3 py-2"
                        onMouseEnter={clearHover}
                      />
                    ) : null}
                    <td
                      className={cn(
                        "sticky z-20 w-40 min-w-40 max-w-40 border-t bg-muted px-3 py-2",
                        showClassColumn ? "left-[11.5rem]" : "left-[4.5rem]",
                      )}
                      onMouseEnter={clearHover}
                    >
                      Total collection
                    </td>
                    <td
                      className={cn(
                        "sticky z-20 w-16 min-w-16 max-w-16 border-t bg-muted px-2 py-2 text-muted-foreground shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]",
                        showClassColumn ? "left-[21.5rem]" : "left-[14.5rem]",
                      )}
                      onMouseEnter={clearHover}
                    >
                      {formatIndianAmount(monthlyCollectionTotals.grandTotal)}
                    </td>
                    {months.map((mo) => (
                      <td
                        key={mo.key}
                        className={cn(
                          "border-t px-1 py-2 text-center tabular-nums",
                          hoverColKey === mo.key ? "bg-sky-100" : "bg-muted/80",
                        )}
                        onMouseEnter={() => setHover(null, mo.key)}
                      >
                        {formatIndianAmount(
                          monthlyCollectionTotals.byMonth.get(mo.key) ?? 0,
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-rose-50 font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                    <td
                      className="sticky left-0 z-20 w-8 min-w-8 max-w-8 border-t bg-rose-50 px-1 py-2 dark:bg-rose-950/40"
                      onMouseEnter={clearHover}
                    />
                    <td
                      className="sticky left-8 z-20 w-10 min-w-10 max-w-10 border-t bg-rose-50 px-1 py-2 dark:bg-rose-950/40"
                      onMouseEnter={clearHover}
                    />
                    {showClassColumn ? (
                      <td
                        className="sticky left-[4.5rem] z-20 w-28 min-w-28 max-w-28 border-t bg-rose-50 px-3 py-2 dark:bg-rose-950/40"
                        onMouseEnter={clearHover}
                      />
                    ) : null}
                    <td
                      className={cn(
                        "sticky z-20 w-40 min-w-40 max-w-40 border-t bg-rose-50 px-3 py-2 dark:bg-rose-950/40",
                        showClassColumn ? "left-[11.5rem]" : "left-[4.5rem]",
                      )}
                      onMouseEnter={clearHover}
                    >
                      Total due
                    </td>
                    <td
                      className={cn(
                        "sticky z-20 w-16 min-w-16 max-w-16 border-t bg-rose-50 px-2 py-2 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)] dark:bg-rose-950/40",
                        showClassColumn ? "left-[21.5rem]" : "left-[14.5rem]",
                      )}
                      onMouseEnter={clearHover}
                    >
                      {formatIndianAmount(monthlyDueTotals.grandTotal)}
                    </td>
                    {months.map((mo) => (
                      <td
                        key={mo.key}
                        className={cn(
                          "border-t px-1 py-2 text-center tabular-nums",
                          hoverColKey === mo.key
                            ? "bg-rose-100 dark:bg-rose-950/60"
                            : "bg-rose-50 dark:bg-rose-950/40",
                        )}
                        onMouseEnter={() => setHover(null, mo.key)}
                      >
                        {isMonthUpToCurrent(mo)
                          ? formatIndianAmount(
                              monthlyDueTotals.byMonth.get(mo.key) ?? 0,
                            )
                          : "—"}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="space-y-2">
              <div>
                <h2 className="text-lg font-semibold">Collection by payment date</h2>
                <p className="text-sm text-muted-foreground">
                  Amounts grouped by when payment was received, not the fee
                  month.
                </p>
              </div>
              <div className="max-w-full overflow-x-auto rounded-xl border">
                <table className="w-max min-w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-muted">
                      <th className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-medium">
                        &nbsp;
                      </th>
                      {months.map((mo) => (
                        <th
                          key={mo.key}
                          className="min-w-[4rem] px-2 py-2 text-center font-medium"
                        >
                          {mo.label.split(" ")[0]}
                        </th>
                      ))}
                      <th className="px-3 py-2 text-center font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="sticky left-0 z-10 bg-background px-3 py-2 font-medium whitespace-nowrap">
                        Amount collected
                      </td>
                      {months.map((mo) => (
                        <td
                          key={mo.key}
                          className="px-2 py-2 text-center tabular-nums"
                        >
                          {formatIndianAmount(
                            collectionByPaymentDate.byMonth.get(mo.key) ?? 0,
                          )}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-center font-semibold tabular-nums">
                        {formatIndianAmount(collectionByPaymentDate.grandTotal)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">Collection by date</h2>
                  <p className="text-sm text-muted-foreground">
                    Daily total of payments received in the selected month,
                    using the current class, status, and search filters.
                  </p>
                </div>
                <Select
                  value={collectionMonth}
                  onValueChange={setCollectionMonth}
                >
                  <SelectTrigger
                    className="w-48"
                    aria-label="Collection month"
                  >
                    <SelectValue placeholder="Select month" />
                  </SelectTrigger>
                  <SelectContent>
                    {collectionMonthOptions.map((key) => (
                      <SelectItem key={key} value={key}>
                        {monthKeyLabel(key)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="max-w-full overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[32rem] border-collapse text-xs">
                  <thead>
                    <tr className="bg-muted">
                      <th className="px-3 py-2 text-left font-medium">Date</th>
                      <th className="w-24 px-3 py-2 text-right font-medium">
                        Payments
                      </th>
                      <th className="w-36 px-3 py-2 text-right font-medium">
                        Amount collected
                      </th>
                      <th className="w-1/3 px-3 py-2 text-left font-medium">
                        Share
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyCollection.days.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-6 text-center text-muted-foreground"
                        >
                          No collections recorded in{" "}
                          {monthKeyLabel(collectionMonth)} for the current
                          filters.
                        </td>
                      </tr>
                    ) : (
                      dailyCollection.days.map((entry) => (
                        <tr key={entry.day} className="border-t">
                          <td className="px-3 py-1.5 font-medium whitespace-nowrap">
                            {formatCollectionDay(collectionMonth, entry.day)}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums">
                            {entry.payments}
                          </td>
                          <td className="px-3 py-1.5 text-right font-medium tabular-nums">
                            {formatIndianAmount(entry.amount)}
                          </td>
                          <td className="px-3 py-1.5">
                            <div className="h-2 w-full rounded-full bg-emerald-100">
                              <div
                                className="h-2 rounded-full bg-emerald-500"
                                style={{
                                  width: `${Math.max(
                                    4,
                                    (entry.amount /
                                      Math.max(1, dailyCollection.maxAmount)) *
                                      100,
                                  )}%`,
                                }}
                              />
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t bg-muted/80 font-semibold">
                      <td className="px-3 py-2">Total</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {dailyCollection.payments}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatIndianAmount(dailyCollection.total)}
                      </td>
                      <td className="px-3 py-2" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            </div>
          )}
        </div>

        <Dialog
          open={noticeOpen}
          onOpenChange={(open) => {
            setNoticeOpen(open);
            if (!open) setNoticeError("");
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Generate fee due notice</DialogTitle>
              <DialogDescription>
                Create a bilingual English and Hindi PDF for one student,
                selected students, or everyone with dues in the current
                filtered list.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-1">
                <Label>Notice for</Label>
                <Select
                  value={noticeMode}
                  onValueChange={(value) => {
                    const mode = value as NoticeMode;
                    setNoticeMode(mode);
                    setNoticeError("");
                    if (mode === "single" && !noticeStudentId) {
                      setNoticeStudentId(
                        str(filteredStudents[0]?.studentProfileId),
                      );
                    }
                    if (mode === "selected") {
                      setNoticeSelectedIds(
                        visibleSelectedIds.length > 0
                          ? visibleSelectedIds
                          : noticeStudentId
                            ? [noticeStudentId]
                            : [],
                      );
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="single">One student</SelectItem>
                    <SelectItem
                      value="selected"
                      disabled={
                        visibleSelectedIds.length === 0 &&
                        noticeSelectedIds.length === 0
                      }
                    >
                      Selected students
                      {visibleSelectedIds.length > 0
                        ? ` (${visibleSelectedIds.length})`
                        : noticeSelectedIds.length > 0
                          ? ` (${noticeSelectedIds.length})`
                          : ""}
                    </SelectItem>
                    <SelectItem value="bulk">All students with dues</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {noticeMode === "single" ? (
                <div className="space-y-1">
                  <Label>Student</Label>
                  <Select
                    value={noticeStudentId}
                    onValueChange={setNoticeStudentId}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select student" />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredStudents.map((student) => (
                        <SelectItem
                          key={str(student.studentProfileId)}
                          value={str(student.studentProfileId)}
                        >
                          {str(student.name)} · {classLabel(student, true)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : noticeMode === "selected" ? (
                <div className="space-y-2">
                  <p className="rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                    {noticeSelectedIds.length === 0
                      ? "Tick students in the fees table, then open Issue Due Fee Notice again."
                      : `PDF will include ${noticeSelectedIds.length} selected student${noticeSelectedIds.length === 1 ? "" : "s"} who have an unpaid or partial balance.`}
                  </p>
                  {noticeSelectedIds.length > 0 ? (
                    <ul className="max-h-36 space-y-1 overflow-y-auto rounded-lg border px-3 py-2 text-sm">
                      {students
                        .filter((student) =>
                          noticeSelectedIds.includes(
                            str(student.studentProfileId),
                          ),
                        )
                        .map((student) => (
                          <li key={str(student.studentProfileId)}>
                            {str(student.name)} · {classLabel(student, true)}
                          </li>
                        ))}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <p className="rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  The PDF will include students matching the current search
                  and class filters who have an unpaid or partial balance.
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Include dues up to</Label>
                  <Select
                    value={noticeUpToKey}
                    onValueChange={setNoticeUpToKey}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select month" />
                    </SelectTrigger>
                    <SelectContent>
                      {months.map((month) => (
                        <SelectItem key={month.key} value={month.key}>
                          {monthYearLabel(month.year, month.month)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="fee-notice-due-date">Due date</Label>
                  <Input
                    id="fee-notice-due-date"
                    type="date"
                    value={noticeDueDate}
                    onChange={(event) => setNoticeDueDate(event.target.value)}
                  />
                </div>
              </div>

              {noticeError ? (
                <p className="text-sm text-destructive">{noticeError}</p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setNoticeOpen(false)}
                disabled={generatingNotice}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void generateNotice()}
                disabled={
                  generatingNotice ||
                  !noticeUpToKey ||
                  !noticeDueDate ||
                  (noticeMode === "single" && !noticeStudentId) ||
                  (noticeMode === "selected" && noticeSelectedIds.length === 0)
                }
              >
                {generatingNotice
                  ? "Issuing notice..."
                  : "Issue Due Fee Notice"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={editor != null}
          onOpenChange={(open) => {
            if (!open) setEditor(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {editor?.mode === "view" ? "Fee payment details" : "Update fee payment"}
              </DialogTitle>
              <DialogDescription>
                {editor
                  ? `${editor.studentName} · ${monthYearLabel(editor.year, editor.month)}`
                  : ""}
              </DialogDescription>
            </DialogHeader>

            {editor?.mode === "view" ? (
              <>
                <div className="space-y-4 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-sm">Status</span>
                    <Badge
                      variant="outline"
                      className={statusBadgeClass(editor.currentStatus)}
                    >
                      {statusLabel(editor.currentStatus)}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
                    <span className="text-muted-foreground">Fee amount</span>
                    <span className="font-medium">
                      {editor.feeAmount != null ? editor.feeAmount : "—"}
                    </span>
                    <span className="text-muted-foreground">Amount paid</span>
                    <span className="font-medium">{editor.amountPaid}</span>
                    <span className="text-muted-foreground">Amount due</span>
                    <span className="font-medium">
                      {editor.amountDue != null ? editor.amountDue : "—"}
                    </span>
                    <span className="text-muted-foreground">Payment date</span>
                    <span className="font-medium">
                      {formatPaidAtLong(editor.paidAt)}
                    </span>
                    <span className="text-muted-foreground">Physical receipt</span>
                    <span className="font-medium">
                      {editor.currentStatus === "PAID" ||
                      editor.currentStatus === "PARTIAL"
                        ? editor.hasPhysicalReceipt
                          ? "Available"
                          : "Not available"
                        : "—"}
                    </span>
                    <span className="text-muted-foreground">Notes</span>
                    <span className="font-medium">
                      {editor.notes?.trim() ? editor.notes : "—"}
                    </span>
                  </div>

                  {editor.createdAt || editor.updatedAt ? (
                    <div className="space-y-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                      <div className="grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-1">
                        <span>Created by</span>
                        <span className="text-foreground">
                          {editor.createdBy?.name ?? "—"}
                        </span>
                        <span>Created at</span>
                        <span className="text-foreground">
                          {formatDateTime(editor.createdAt)}
                        </span>
                        <span>Updated by</span>
                        <span className="text-foreground">
                          {editor.updatedBy?.name ?? "—"}
                        </span>
                        <span>Updated at</span>
                        <span className="text-foreground">
                          {formatDateTime(editor.updatedAt)}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditor(null)}
                  >
                    Close
                  </Button>
                  <Button type="button" onClick={startEditingPayment}>
                    Edit details
                  </Button>
                </DialogFooter>
              </>
            ) : (
              <>
                <div className="space-y-4 py-2">
                  {editor ? (
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground text-sm">
                        Current status
                      </span>
                      <Badge
                        variant="outline"
                        className={statusBadgeClass(editor.currentStatus)}
                      >
                        {statusLabel(editor.currentStatus)}
                      </Badge>
                    </div>
                  ) : null}

                  <div className="space-y-1">
                    <Label>New status</Label>
                    <Select
                      value={editStatus}
                      onValueChange={(v) => {
                        const next = v as FeeStatus;
                        const wasPayable =
                          editStatus === "PAID" || editStatus === "PARTIAL";
                        const willBePayable =
                          next === "PAID" || next === "PARTIAL";
                        setEditStatus(next);
                        if (willBePayable && (!wasPayable || !editPaidAt)) {
                          setEditPaidAt(todayInput());
                        }
                        if (next === "PAID") {
                          const fee = Number(editAmountDue);
                          if (
                            editAmountDue.trim() !== "" &&
                            !Number.isNaN(fee) &&
                            fee >= 0
                          ) {
                            setEditAmountPaid(String(fee));
                          }
                        } else if (next === "UNPAID") {
                          setEditAmountPaid("0");
                        }
                        if (next === "UNPAID" || next === "WAIVED") {
                          setEditHasPhysicalReceipt(false);
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PAID">Paid</SelectItem>
                        <SelectItem value="PARTIAL">Partial</SelectItem>
                        <SelectItem value="UNPAID">Unpaid</SelectItem>
                        <SelectItem value="WAIVED">Waived</SelectItem>
                      </SelectContent>
                    </Select>
                    {editStatus === "PAID" ? (
                      <p className="text-muted-foreground text-xs">
                        Marking paid also marks earlier unpaid or partially paid
                        months in this year as paid.
                      </p>
                    ) : null}
                    {editStatus === "UNPAID" ? (
                      <p className="text-muted-foreground text-xs">
                        Marking unpaid also marks all later months in this year
                        as unpaid.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <Label>Fee amount</Label>
                    <p className="text-sm font-medium">
                      {editAmountDue.trim() !== "" ? editAmountDue : "—"}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="amount-paid">Amount paid</Label>
                    <Input
                      id="amount-paid"
                      type="number"
                      min={0}
                      step="0.01"
                      value={editAmountPaid}
                      onChange={(e) => {
                        const nextPaid = e.target.value;
                        setEditAmountPaid(nextPaid);
                        if (editStatus === "WAIVED") return;
                        const fee = Number(editAmountDue);
                        const paid = Number(nextPaid);
                        if (
                          editAmountDue.trim() === "" ||
                          Number.isNaN(fee) ||
                          nextPaid.trim() === "" ||
                          Number.isNaN(paid)
                        ) {
                          return;
                        }
                        setEditStatus(statusFromAmounts(fee, paid));
                        if (paid > 0 && !editPaidAt) {
                          setEditPaidAt(todayInput());
                        }
                      }}
                      placeholder="0"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="amount-due">Amount due</Label>
                    <Input
                      id="amount-due"
                      type="number"
                      value={
                        calculatedDueAmount == null
                          ? ""
                          : String(calculatedDueAmount)
                      }
                      readOnly
                      className="bg-muted/40"
                    />
                    <p className="text-muted-foreground text-xs">
                      Calculated as fee amount minus amount paid.
                    </p>
                  </div>

                  {editStatus === "PAID" || editStatus === "PARTIAL" ? (
                    <div className="space-y-1">
                      <Label htmlFor="paid-at">Payment date</Label>
                      <Input
                        id="paid-at"
                        type="date"
                        value={editPaidAt}
                        onChange={(e) => setEditPaidAt(e.target.value)}
                      />
                    </div>
                  ) : null}

                  {editStatus === "PAID" || editStatus === "PARTIAL" ? (
                    <label
                      htmlFor="physical-receipt"
                      className="flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm"
                    >
                      <input
                        id="physical-receipt"
                        type="checkbox"
                        className="accent-primary mt-0.5 h-4 w-4 shrink-0 rounded border-input"
                        checked={editHasPhysicalReceipt}
                        onChange={(e) =>
                          setEditHasPhysicalReceipt(e.target.checked)
                        }
                      />
                      <span>
                        <span className="font-medium">
                          Physical receipt available
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          Tick if a physical receipt was issued for this
                          payment.
                        </span>
                      </span>
                    </label>
                  ) : null}

                  {editStatus === "WAIVED" ? (
                    <div className="space-y-1">
                      <Label htmlFor="waived-at">Waiver date (optional)</Label>
                      <Input
                        id="waived-at"
                        type="date"
                        value={editPaidAt}
                        onChange={(e) => setEditPaidAt(e.target.value)}
                      />
                    </div>
                  ) : null}

                  <div className="space-y-1">
                    <Label htmlFor="fee-notes">Notes</Label>
                    <Input
                      id="fee-notes"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>

                  {editor?.createdAt || editor?.updatedAt ? (
                    <div className="space-y-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                      <div className="grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-1">
                        <span>Created by</span>
                        <span className="text-foreground">
                          {editor.createdBy?.name ?? "—"}
                        </span>
                        <span>Created at</span>
                        <span className="text-foreground">
                          {formatDateTime(editor.createdAt)}
                        </span>
                        <span>Updated by</span>
                        <span className="text-foreground">
                          {editor.updatedBy?.name ?? "—"}
                        </span>
                        <span>Updated at</span>
                        <span className="text-foreground">
                          {formatDateTime(editor.updatedAt)}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {editError ? (
                    <p className="text-sm text-destructive">{editError}</p>
                  ) : null}
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditor(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={savePayment}
                    disabled={savingPayment}
                  >
                    {savingPayment ? "Saving..." : "Save"}
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        <StudentEditSheet
          studentId={editStudentId}
          academicYearId={filterYearId || null}
          open={editStudentId != null}
          onOpenChange={(open) => {
            if (!open) setEditStudentId(null);
          }}
          onSaved={() => {
            setMessage("Student updated.");
            void loadRegister();
          }}
        />

        {cellTip ? (
          <div
            role="tooltip"
            className="bg-popover text-popover-foreground pointer-events-none fixed z-50 max-w-[280px] rounded-md border px-3 py-2 text-sm leading-relaxed whitespace-pre-line shadow-lg"
            style={{
              left: cellTip.left,
              top: cellTip.top,
              width: "max-content",
              transform:
                cellTip.placement === "top"
                  ? "translateY(-100%)"
                  : undefined,
            }}
          >
            {cellTip.text}
          </div>
        ) : null}
      </div>
    </DashboardShell>
  );
}
