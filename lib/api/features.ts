import { apiFetch } from "@/lib/api/client";

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type PortalChild = {
  id: string;
  name: string;
  admissionNumber: string;
  rollNumber: string | null;
  relation: string | null;
  classId: string | null;
  classLabel: string | null;
  academicYearName: string | null;
};

export type PortalOverview = {
  child: PortalChild;
  attendance: {
    month: { present: number; absent: number };
    year: { present: number; absent: number; percent: number | null };
  };
  fees: { totalDue: number; monthsDue: number; eventsDue: number };
  latestResult: { id: string; name: string } | null;
  homeworkThisWeek: number;
};

export type PortalAttendanceDay = {
  date: string;
  day: number;
  weekday: number;
  isHoliday: boolean;
  holidayName: string | null;
  status: "PRESENT" | "ABSENT" | null;
  notes: string | null;
};

export type PortalFeeMonth = {
  key: string;
  label: string;
  status: string;
  feeAmount: number;
  amountPaid: number;
  amountDue: number;
  paidAt: string | null;
  paymentId: string | null;
  receiptAvailable: boolean;
  isFuture: boolean;
};

export type PortalFeeEvent = {
  eventFeeId: string;
  name: string;
  description: string | null;
  eventDate: string | null;
  dueDate: string | null;
  status: string;
  feeAmount: number;
  amountPaid: number;
  amountDue: number;
  paidAt: string | null;
  paymentId: string | null;
  receiptAvailable: boolean;
};

export type PortalExamResult = {
  examination: { id: string; name: string; examDate: string; academicYear: string };
  classId: string;
  subjects: Array<{
    subjectId: string;
    name: string;
    marksObtained: number | null;
    maxMarks: number;
  }>;
  totalObtained: number;
  totalMax: number;
  percentage: number | null;
};

export type HomeworkItem = {
  id: string;
  kind: "HOMEWORK" | "DIARY";
  title: string;
  description: string;
  dueDate: string | null;
  subject: string | null;
  postedBy: string | null;
  createdAt: string;
};

export type TimetableData = {
  periodCount: number;
  recessAfter: number[];
  saturdayIsWorkingDay: boolean;
  slots: Array<{
    dayOfWeek: number;
    periodIndex: number;
    subject: string;
    teacher: string | null;
  }>;
};

export type ReceiptData = {
  receiptNumber: string;
  issuedAt: string;
  school: {
    name: string;
    address: string;
    phone: string | null;
    email: string | null;
    logoUrl: string | null;
    footer: string | null;
  };
  student: {
    name: string;
    admissionNumber: string;
    className: string;
    fatherName: string | null;
    guardianName: string | null;
  };
  item: {
    kind: "MONTHLY" | "EVENT";
    description: string;
    feeAmount: number;
    amountPaid: number;
    amountDue: number;
    status: string;
    paidAt: string | null;
    notes: string | null;
  };
};

export type ReportCardConfig = {
  showRank: boolean;
  showGrade: boolean;
  showAttendance: boolean;
  showRemarks: boolean;
  passPercent: number;
  footerNote: string;
  gradeScale: Array<{ min: number; grade: string }>;
};

export type ReportCard = {
  student: {
    id: string;
    name: string;
    admissionNumber: string;
    rollNumber: string | null;
    fatherName: string | null;
    motherName: string | null;
    dateOfBirth: string | null;
  };
  subjects: Array<{
    subjectId: string;
    name: string;
    maxMarks: number;
    marksObtained: number | null;
    percent: number | null;
    grade: string | null;
    passed: boolean | null;
  }>;
  totalObtained: number;
  totalMax: number;
  percentage: number | null;
  grade: string | null;
  rank: number | null;
  classSize: number;
  result: "PASS" | "FAIL" | "INCOMPLETE";
  attendance: { present: number; total: number; percent: number | null } | null;
  remarks: string | null;
};

export type ReportCardBundle = {
  school: {
    name: string;
    address: string;
    phone: string | null;
    email: string | null;
    logoUrl: string | null;
    principalName: string | null;
  };
  config: ReportCardConfig;
  examination: { id: string; name: string; examDate: string; academicYear: string };
  class: { id: string; label: string };
  cards: ReportCard[];
};

export type NoticeItem = {
  id: string;
  title: string;
  body: string;
  audience: "SCHOOL" | "CLASSES";
  classIds: string[];
  classLabels: string[];
  isPinned: boolean;
  expiresAt: string | null;
  createdByName: string | null;
  createdById: string | null;
  createdAt: string;
};

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type DueRow = {
  studentProfileId: string;
  name: string;
  admissionNumber: string;
  rollNumber: string | null;
  classId: string;
  className: string;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianEmail: string | null;
  months: Array<{ key: string; label: string; feeAmount: number; amountDue: number }>;
  events: Array<{ eventFeeId: string; name: string; amountDue: number }>;
  monthlyTotal: number;
  eventTotal: number;
  total: number;
};

export type CertificateType = "TRANSFER" | "BONAFIDE" | "CHARACTER";

export type CertificateData = {
  id: string;
  type: CertificateType;
  number: string;
  issuedOn: string;
  studentProfileId: string;
  data: Record<string, unknown>;
  school: {
    name: string;
    code: string | null;
    address: string;
    phone: string | null;
    email: string | null;
    logoUrl: string | null;
    principalName: string | null;
  };
};

export type AdmissionStatus =
  | "ENQUIRY"
  | "APPLIED"
  | "ACCEPTED"
  | "ENROLLED"
  | "REJECTED";

export type AdmissionRow = {
  id: string;
  status: AdmissionStatus;
  studentName: string;
  dateOfBirth: string | null;
  gender: string | null;
  appliedClassLevel: string | null;
  previousSchool: string | null;
  fatherName: string | null;
  motherName: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianEmail: string | null;
  address: string | null;
  notes: string | null;
  studentProfileId: string | null;
  source: string | null;
  createdAt: string;
};

export type ParentStudentRow = {
  id: string;
  name: string;
  admissionNumber: string;
  classId: string;
  className: string;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianEmail: string | null;
  parents: Array<{
    userId: string;
    name: string;
    email: string | null;
    phone: string | null;
    relation: string | null;
    isActive: boolean;
  }>;
};

export type OnboardingStep = {
  key: string;
  label: string;
  description: string;
  done: boolean;
  count: number | null;
  href: string;
};

export type AuditLogRow = {
  id: string;
  schoolId: string | null;
  userId: string | null;
  userName: string | null;
  userRole: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  summary: string | null;
  meta: unknown;
  ip: string | null;
  createdAt: string;
};

export type ImportResult = {
  created: number;
  failed: Array<{ row: number; email?: string; error: string }>;
  dryRun?: boolean;
  credentials?: Array<{ name: string; email: string; password: string }>;
};

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// ---------------------------------------------------------------------------
// Parent / student portal
// ---------------------------------------------------------------------------

export const portalApi = {
  children: () => apiFetch<{ children: PortalChild[] }>("/portal/children"),
  overview: (id: string) => apiFetch<PortalOverview>(`/portal/children/${id}/overview`),
  attendance: (id: string, year: number, month: number) =>
    apiFetch<{
      year: number;
      month: number;
      days: PortalAttendanceDay[];
      summary: { present: number; absent: number; percent: number | null };
    }>(`/portal/children/${id}/attendance${qs({ year, month })}`),
  fees: (id: string) =>
    apiFetch<{
      academicYear: { id: string; name: string } | null;
      months: PortalFeeMonth[];
      events: PortalFeeEvent[];
      totals: { due: number; paid: number };
    }>(`/portal/children/${id}/fees`),
  receipt: (id: string, kind: "monthly" | "event", paymentId: string) =>
    apiFetch<{ receipt: ReceiptData }>(
      `/portal/children/${id}/receipts/${kind}/${paymentId}`,
    ),
  results: (id: string) =>
    apiFetch<{ exams: PortalExamResult[] }>(`/portal/children/${id}/results`),
  reportCard: (id: string, examinationId: string) =>
    apiFetch<ReportCardBundle>(
      `/portal/children/${id}/report-card${qs({ examinationId })}`,
    ),
  timetable: (id: string) =>
    apiFetch<TimetableData>(`/portal/children/${id}/timetable`),
  homework: (id: string) =>
    apiFetch<{ items: HomeworkItem[] }>(`/portal/children/${id}/homework`),
  holidays: () =>
    apiFetch<{
      holidays: Array<{ id: string; date: string; name: string | null; notes: string | null }>;
    }>("/portal/holidays"),
};

// ---------------------------------------------------------------------------
// Notifications and push
// ---------------------------------------------------------------------------

export const notificationsApi = {
  list: (opts?: { limit?: number; unread?: boolean }) =>
    apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>(
      `/notifications${qs({ limit: opts?.limit, unread: opts?.unread ? 1 : undefined })}`,
    ),
  markRead: (body: { ids?: string[]; all?: boolean }) =>
    apiFetch<{ ok: boolean }>("/notifications/read", { method: "POST", body }),
  preferences: () =>
    apiFetch<{
      notifyEmail: boolean;
      notifyPush: boolean;
      pushConfigured: boolean;
      publicKey: string | null;
      pushDevices: number;
    }>("/notifications/preferences"),
  updatePreferences: (body: { notifyEmail?: boolean; notifyPush?: boolean }) =>
    apiFetch<{ ok: boolean }>("/notifications/preferences", { method: "PATCH", body }),
  subscribe: (subscription: PushSubscriptionJSON) =>
    apiFetch<{ ok: boolean }>("/notifications/push/subscribe", {
      method: "POST",
      body: subscription,
    }),
  unsubscribe: (endpoint: string) =>
    apiFetch<{ ok: boolean }>("/notifications/push/unsubscribe", {
      method: "POST",
      body: { endpoint },
    }),
};

// ---------------------------------------------------------------------------
// Notices, homework
// ---------------------------------------------------------------------------

export const noticesApi = {
  list: () => apiFetch<{ notices: NoticeItem[] }>("/notices"),
  create: (body: {
    title: string;
    body: string;
    audience: "SCHOOL" | "CLASSES";
    classIds?: string[];
    isPinned?: boolean;
    expiresAt?: string | null;
  }) => apiFetch<{ notice: NoticeItem }>("/notices", { method: "POST", body }),
  setPinned: (id: string, isPinned: boolean) =>
    apiFetch(`/notices/${id}`, { method: "PATCH", body: { isPinned } }),
  remove: (id: string) => apiFetch(`/notices/${id}`, { method: "DELETE" }),
};

export type HomeworkRow = HomeworkItem & { subjectId: string | null; createdById: string | null };

export const homeworkApi = {
  list: (classId: string) =>
    apiFetch<{ items: HomeworkRow[] }>(`/homework${qs({ classId })}`),
  create: (body: {
    classId: string;
    subjectId?: string | null;
    kind: "HOMEWORK" | "DIARY";
    title: string;
    description: string;
    dueDate?: string | null;
  }) => apiFetch("/homework", { method: "POST", body }),
  remove: (id: string) => apiFetch(`/homework/${id}`, { method: "DELETE" }),
};

// ---------------------------------------------------------------------------
// Fees: defaulters, reminders, receipts
// ---------------------------------------------------------------------------

export const feeReportsApi = {
  defaulters: (opts?: { academicYearId?: string; classId?: string; minDue?: number }) =>
    apiFetch<{
      academicYear: { id: string; name: string };
      students: DueRow[];
      summary: { count: number; totalDue: number };
    }>(`/fees/defaulters${qs({ ...opts })}`),
  remind: (body: { studentProfileIds?: string[]; classId?: string; academicYearId?: string }) =>
    apiFetch<{ students: number; notifiedUsers: number; withoutParentAccount: number }>(
      "/fees/reminders",
      { method: "POST", body },
    ),
  receipt: (paymentId: string) =>
    apiFetch<{ receipt: ReceiptData }>(`/fees/payments/${paymentId}/receipt-data`, {
      method: "POST",
    }),
  eventReceipt: (paymentId: string) =>
    apiFetch<{ receipt: ReceiptData }>(
      `/fees/event-payments/${paymentId}/receipt-data`,
      { method: "POST" },
    ),
};

// ---------------------------------------------------------------------------
// Report cards
// ---------------------------------------------------------------------------

export const reportsApi = {
  reportCards: (opts: { examinationId: string; classId: string; studentProfileId?: string }) =>
    apiFetch<ReportCardBundle>(`/reports/report-cards${qs({ ...opts })}`),
  saveRemarks: (body: {
    examinationId: string;
    classId: string;
    remarks: Array<{ studentProfileId: string; remarks: string }>;
  }) => apiFetch<{ ok: boolean; saved: number }>("/reports/report-cards/remarks", {
    method: "PUT",
    body,
  }),
};

// ---------------------------------------------------------------------------
// Certificates, admissions
// ---------------------------------------------------------------------------

export const certificatesApi = {
  list: (opts?: { studentProfileId?: string; type?: CertificateType }) =>
    apiFetch<{
      certificates: Array<{
        id: string;
        type: CertificateType;
        number: string;
        issuedOn: string;
        studentProfileId: string;
        studentName: string | null;
      }>;
    }>(`/certificates${qs({ ...opts })}`),
  get: (id: string) => apiFetch<{ certificate: CertificateData }>(`/certificates/${id}`),
  issue: (body: {
    studentProfileId: string;
    type: CertificateType;
    issuedOn?: string;
    details?: Record<string, unknown>;
  }) => apiFetch<{ certificate: CertificateData }>("/certificates", { method: "POST", body }),
};

export const admissionsApi = {
  list: (status?: AdmissionStatus) =>
    apiFetch<{ admissions: AdmissionRow[]; counts: Record<string, number> }>(
      `/admissions${qs({ status })}`,
    ),
  create: (body: Record<string, unknown>) =>
    apiFetch<{ admission: AdmissionRow }>("/admissions", { method: "POST", body }),
  update: (id: string, body: Record<string, unknown>) =>
    apiFetch<{ admission: AdmissionRow }>(`/admissions/${id}`, { method: "PATCH", body }),
  remove: (id: string) => apiFetch(`/admissions/${id}`, { method: "DELETE" }),
  enroll: (
    id: string,
    body: {
      classId: string;
      academicYearId: string;
      admissionNumber?: string;
      rollNumber?: string;
      createParentAccount?: boolean;
    },
  ) =>
    apiFetch<{
      studentProfileId: string;
      admissionNumber: string;
      parent: { loginId: string; password: string | null; created: boolean } | null;
      parentWarning: string | null;
    }>(`/admissions/${id}/enroll`, { method: "POST", body }),
};

export const publicApi = {
  school: (key: string) =>
    apiFetch<{
      school: { name: string; city: string | null; state: string | null; logoUrl: string | null };
      classLevels: string[];
    }>(`/public/schools/${encodeURIComponent(key)}`, { auth: false }),
  apply: (key: string, body: Record<string, unknown>) =>
    apiFetch<{ ok: boolean }>(`/public/schools/${encodeURIComponent(key)}/admissions`, {
      method: "POST",
      body,
      auth: false,
    }),
};

// ---------------------------------------------------------------------------
// Parent accounts (admin)
// ---------------------------------------------------------------------------

export const parentsApi = {
  list: (classId?: string) =>
    apiFetch<{
      students: ParentStudentRow[];
      summary: { total: number; withParent: number; withContact: number };
      mailConfigured: boolean;
    }>(`/parents${qs({ classId })}`),
  invite: (studentProfileIds: string[]) =>
    apiFetch<{
      created: number;
      linked: number;
      emailed: number;
      credentials: Array<{
        studentName: string;
        parentName: string;
        loginId: string;
        password: string;
      }>;
      skipped: Array<{ studentName: string; reason: string }>;
    }>("/parents/invite", { method: "POST", body: { studentProfileIds } }),
  link: (
    studentProfileId: string,
    body: { name: string; email?: string; phone?: string; relation?: string },
  ) =>
    apiFetch<{
      ok: boolean;
      created: boolean;
      credentials: { loginId: string; password: string } | null;
    }>(`/parents/students/${studentProfileId}/link`, { method: "POST", body }),
  unlink: (studentProfileId: string, parentUserId: string) =>
    apiFetch(`/parents/students/${studentProfileId}/links/${parentUserId}`, {
      method: "DELETE",
    }),
  resetPassword: (parentUserId: string) =>
    apiFetch<{ loginId: string; password: string }>(
      `/parents/${parentUserId}/reset-password`,
      { method: "POST" },
    ),
};

// ---------------------------------------------------------------------------
// Admin tools: onboarding, audit, export, import, deletion
// ---------------------------------------------------------------------------

export const adminToolsApi = {
  onboarding: () =>
    apiFetch<{ steps: OnboardingStep[]; completed: number; total: number }>(
      "/schools/onboarding",
    ),
  audit: (opts?: {
    entity?: string;
    action?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  }) =>
    apiFetch<{
      logs: AuditLogRow[];
      total: number;
      page: number;
      pageSize: number;
      entities: string[];
    }>(`/audit${qs({ ...opts })}`),
  exportDataset: (
    dataset: "students" | "staff" | "classes" | "fees" | "attendance" | "marks",
    opts?: { academicYearId?: string; from?: string; to?: string },
  ) =>
    apiFetch<{
      dataset: string;
      count: number;
      truncated: boolean;
      rows: Array<Record<string, unknown>>;
    }>(`/exports${qs({ dataset, ...opts })}`),
  importStudents: (
    students: Array<Record<string, unknown>>,
    opts: { rowOffset: number; dryRun: boolean },
  ) =>
    apiFetch<ImportResult>("/students/bulk", {
      method: "POST",
      body: { students, rowOffset: opts.rowOffset, dryRun: opts.dryRun },
    }),
  importStaff: (
    staff: Array<Record<string, unknown>>,
    opts: { rowOffset: number; dryRun: boolean },
  ) =>
    apiFetch<ImportResult>("/staff/bulk", {
      method: "POST",
      body: { staff, rowOffset: opts.rowOffset, dryRun: opts.dryRun },
    }),
  requestDeletion: (password: string, reason: string) =>
    apiFetch<{ ok: boolean; message: string }>("/schools/me/deletion-request", {
      method: "POST",
      body: { password, reason },
    }),
};
