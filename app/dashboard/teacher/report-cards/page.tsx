import { ReportCardsView } from "@/components/reports/report-cards-view";

export default function Page() {
  return <ReportCardsView allowedRoles={["TEACHER"]} />;
}

