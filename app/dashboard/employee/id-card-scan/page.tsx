"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { IdCardScanner } from "@/components/attendance/id-card-scanner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { attendanceApi, schoolApi } from "@/lib/api/school";
import { errorMessage, isSubscriptionInactive } from "@/lib/api/subscription";

type Row = Record<string, unknown>;

function str(v: unknown): string {
  return v == null ? "" : String(v);
}
function obj(v: unknown): Row {
  return v && typeof v === "object" ? (v as Row) : {};
}

export default function EmployeeIdCardScanPage() {
  const router = useRouter();
  const [staff, setStaff] = useState<Row | null>(null);
  const [attendance, setAttendance] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([schoolApi.staff.me(), attendanceApi.staffToday()])
      .then(([me, today]) => {
        if (!active) return;
        setStaff(me.staff);
        setAttendance(today.attendance);
      })
      .catch((err) => {
        if (!active) return;
        if (isSubscriptionInactive(err)) {
          router.replace("/access-blocked");
          return;
        }
        setError(errorMessage(err, "Failed to load scan access"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const allowed = staff?.canScanStaffIdCards === true;
  const punchedIn = Boolean(str(obj(attendance).punchInAt));
  const punchedOut = Boolean(str(obj(attendance).punchOutAt));
  const present = punchedIn && !punchedOut;

  return (
    <DashboardShell allowedRoles={["EMPLOYEE"]}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Scan staff ID card</h1>
          <p className="text-sm text-muted-foreground">
            Punch in yourself first, then scan another staff member&apos;s ID
            card to punch them in or out.
          </p>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading...</p>
        ) : !allowed ? (
          <Card>
            <CardHeader>
              <CardTitle>Scanning is not assigned</CardTitle>
              <CardDescription>
                Ask a school admin to allow ID-card scanning on your staff
                profile.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : !present ? (
          <Card>
            <CardHeader>
              <CardTitle>Punch in first</CardTitle>
              <CardDescription>
                {punchedOut
                  ? "You have already punched out today, so you cannot scan other staff."
                  : "Punch in yourself before scanning other staff."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                After you punch in, come back here to scan ID cards.
              </p>
            </CardContent>
          </Card>
        ) : (
          <IdCardScanner />
        )}
      </div>
    </DashboardShell>
  );
}
