import { NoticesView } from "@/components/notices/notices-view";

export default function Page() {
  return <NoticesView allowedRoles={["EMPLOYEE"]} />;
}

