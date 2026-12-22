import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Data deletion - School Suite" };

export default function DataDeletionPage() {
  return (
    <LegalPage title="Data deletion & export" updated="December 2026">
      <section>
        <h2>Export your data</h2>
        <p>
          School administrators can download students, staff, classes, fees, attendance and marks as
          Excel files at any time from <b>Import &amp; Export</b> in the dashboard.
        </p>
      </section>
      <section>
        <h2>Delete a school&apos;s data</h2>
        <p>
          The school owner can submit a deletion request from <b>Settings → Data deletion</b> (owner
          password required). We will contact the owner to verify the request, share a final export if
          wanted, and then permanently delete the school&apos;s records.
        </p>
        <ul>
          <li>Requests are verified before anything is deleted.</li>
          <li>Deletion covers student, staff, parent, fee, attendance, exam and notice data.</li>
          <li>Routine backups are overwritten on their normal rotation (up to 35 days).</li>
        </ul>
      </section>
      <section>
        <h2>Parents and students</h2>
        <p>
          To correct or delete an individual child&apos;s or parent&apos;s data, please contact the school
          office. The school can update or remove records and parent logins from the dashboard.
        </p>
      </section>
      <section>
        <h2>Push notifications</h2>
        <p>
          You can turn off push notifications at any time under <b>Notifications → Notification
          settings</b>, or by removing the app/site permission in your browser.
        </p>
      </section>
    </LegalPage>
  );
}
