import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Terms of Service - School Suite" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 2026">
      <section>
        <h2>The service</h2>
        <p>
          School Suite provides web and mobile tools for schools: classes, attendance, fees, exams,
          notices and parent/student access. Schools subscribe on a per-student basis after any trial
          period.
        </p>
      </section>
      <section>
        <h2>Accounts</h2>
        <p>
          The school administrator is responsible for the accounts created for staff, parents and
          students, for keeping passwords confidential and for the accuracy of the data entered.
        </p>
      </section>
      <section>
        <h2>Acceptable use</h2>
        <ul>
          <li>Use the service only for legitimate school administration and communication.</li>
          <li>Do not attempt to access another school&apos;s data or disrupt the service.</li>
          <li>Do not upload unlawful content or send unsolicited bulk messages.</li>
        </ul>
      </section>
      <section>
        <h2>Fees and payments</h2>
        <p>
          Subscription fees are set out in the school&apos;s plan. Fee collection inside the app is a
          record-keeping tool: School Suite does not process payments between parents and schools.
        </p>
      </section>
      <section>
        <h2>Data ownership</h2>
        <p>
          The school owns its data. We process it to deliver the service and will help the school
          export or delete it on request.
        </p>
      </section>
      <section>
        <h2>Availability and liability</h2>
        <p>
          We work to keep the service available and backed up, but it is provided &quot;as is&quot;. To the
          extent permitted by law, our liability is limited to the fees paid for the service in the
          preceding three months.
        </p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>We may update these terms; continued use after an update means you accept the new terms.</p>
      </section>
    </LegalPage>
  );
}
