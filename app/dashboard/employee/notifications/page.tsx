import { NotificationsView } from "@/components/notifications/notifications-view";

export default function Page() {
  return <NotificationsView allowedRoles={["EMPLOYEE"]} />;
}

