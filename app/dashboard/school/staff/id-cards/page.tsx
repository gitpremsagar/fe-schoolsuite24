"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Printer, RefreshCw } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  parseStaffIdCard,
  StaffIdCard,
  type StaffIdCardData,
  type StaffIdCardSchool,
} from "@/components/staff/staff-id-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingPulseCard } from "@/components/ui/loading-pulse-card";
import { schoolApi } from "@/lib/api/school";
import { errorMessage, isSubscriptionInactive } from "@/lib/api/subscription";

const printStyles = `
@media print {
  body * {
    visibility: hidden;
  }
  #staff-id-card-sheet,
  #staff-id-card-sheet * {
    visibility: visible;
  }
  #staff-id-card-sheet {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
  }
}
`;

export default function StaffIdCardsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const staffId = searchParams.get("staffId")?.trim() || "";
  const [school, setSchool] = useState<StaffIdCardSchool>({
    name: "",
    logoUrl: null,
  });
  const [cards, setCards] = useState<StaffIdCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [rotating, setRotating] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleErr = useCallback(
    (err: unknown, fallback: string) => {
      if (isSubscriptionInactive(err)) {
        router.replace("/access-blocked");
        return "";
      }
      return errorMessage(err, fallback);
    },
    [router],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (staffId) {
        const res = await schoolApi.staff.idCard(staffId);
        setSchool({
          name: res.school.name,
          logoUrl: res.school.logoUrl,
        });
        setCards([parseStaffIdCard(res.card)]);
      } else {
        const res = await schoolApi.staff.idCards();
        setSchool({
          name: res.school.name,
          logoUrl: res.school.logoUrl,
        });
        setCards(res.cards.map((row) => parseStaffIdCard(row)));
      }
    } catch (err) {
      setError(handleErr(err, "Failed to load staff ID cards"));
    } finally {
      setLoading(false);
    }
  }, [handleErr, staffId]);

  useEffect(() => {
    void load();
  }, [load]);

  const singleCard = cards.length === 1 ? cards[0] : null;
  const backHref = staffId
    ? `/dashboard/school/staff/${staffId}`
    : "/dashboard/school/staff";

  const printableCards = useMemo(() => cards.filter((card) => card.qrPayload), [cards]);

  async function rotate() {
    if (!staffId) return;
    setRotating(true);
    setError("");
    setMessage("");
    try {
      const res = await schoolApi.staff.rotateIdCard(staffId);
      setCards([parseStaffIdCard(res.card)]);
      setConfirmOpen(false);
      setMessage("New ID card QR generated. Print and replace the old card.");
    } catch (err) {
      setError(handleErr(err, "Failed to regenerate the staff ID card"));
    } finally {
      setRotating(false);
    }
  }

  return (
    <DashboardShell allowedRoles={["ADMIN"]}>
      <style>{printStyles}</style>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Button variant="ghost" size="sm" asChild>
            <Link href={backHref}>
              <ArrowLeft className="mr-1 h-4 w-4" />
              {staffId ? "Back to staff" : "Back to staff list"}
            </Link>
          </Button>
          <div className="flex flex-wrap gap-2">
            {staffId ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmOpen(true)}
                disabled={loading || rotating || !singleCard}
              >
                <RefreshCw className="mr-1 h-4 w-4" />
                Regenerate QR
              </Button>
            ) : null}
            <Button
              type="button"
              onClick={() => window.print()}
              disabled={loading || printableCards.length === 0}
            >
              <Printer className="mr-1 h-4 w-4" />
              {staffId ? "Print card" : "Print cards"}
            </Button>
          </div>
        </div>

        <p className="text-sm text-muted-foreground print:hidden">
          Print these cards and give one to each staff member. A school admin
          scans the card in the SchoolSuite Admin app to punch that person in or
          out. The first scan of the day records punch in, the next scan records
          punch out.
        </p>

        {error ? (
          <p className="text-sm text-destructive print:hidden">{error}</p>
        ) : null}
        {message ? (
          <p className="text-sm text-green-600 print:hidden">{message}</p>
        ) : null}

        {loading ? (
          <LoadingPulseCard />
        ) : (
          <div
            id="staff-id-card-sheet"
            className="flex flex-wrap justify-center gap-4 print:justify-start"
          >
            {printableCards.map((card) => (
              <StaffIdCard
                key={card.staffProfileId}
                card={card}
                school={school}
              />
            ))}
          </div>
        )}
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Regenerate this ID card QR?</DialogTitle>
            <DialogDescription>
              The previously printed card will stop working. Print the new card
              before using it for attendance.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmOpen(false)}
              disabled={rotating}
            >
              Cancel
            </Button>
            <Button type="button" onClick={() => void rotate()} disabled={rotating}>
              {rotating ? "Generating..." : "Regenerate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
