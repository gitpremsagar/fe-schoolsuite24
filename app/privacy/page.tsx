import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = { title: "Privacy Policy - School Suite" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 2026">
      <section>
        <h2>Who we are</h2>
        <p>
          School Suite is a school management platform. Each school that uses School Suite is the
          controller of its students&apos;, parents&apos; and staff members&apos; data; School Suite
          processes that data on the school&apos;s behalf to provide the service.
        </p>
      </section>
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>Account data: name, email address, phone number, role and encrypted password.</li>
          <li>
            Student records entered by the school: admission details, class, attendance, exam marks,
            fee records, guardian contact details.
          </li>
          <li>Staff records: employee details and attendance/punch records.</li>
          <li>
            Notification data: in-app notifications and, if you opt in, a browser push subscription
            for your device.
          </li>
          <li>Security logs: sign-in activity and an audit trail of important changes inside a school.</li>
        </ul>
      </section>
      <section>
        <h2>How we use it</h2>
        <p>
          To run the school&apos;s attendance, fees, results, notices and communication features; to send
          notifications you have not turned off; to keep the service secure; and to provide support.
          We do not sell personal data and we do not show advertising.
        </p>
      </section>
      <section>
        <h2>Who can see data</h2>
        <p>
          Data is separated per school. Parents see only the students linked to their account. Teachers
          and staff see what their role allows. The School Suite team accesses data only to provide
          support or when legally required.
        </p>
      </section>
      <section>
        <h2>Storage and security</h2>
        <p>
          Data is stored in managed cloud databases with encrypted connections. Passwords are hashed.
          Access is controlled by role and school, and sensitive actions are recorded in an audit log.
        </p>
      </section>
      <section>
        <h2>Retention and deletion</h2>
        <p>
          Data is kept while the school has an account. A school can export its data at any time and
          request deletion; see our <a href="/data-deletion">data deletion page</a>. Individual
          corrections can be requested through the school.
        </p>
      </section>
      <section>
        <h2>Children&apos;s data</h2>
        <p>
          Student information is provided by schools and parents/guardians. Questions or requests about
          a child&apos;s data should go to the school first; we will assist the school in responding.
        </p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>For privacy questions, contact your school or the School Suite support team.</p>
      </section>
    </LegalPage>
  );
}
