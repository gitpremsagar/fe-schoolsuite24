import { apiFetch } from "@/lib/api/client";
import type { ChapterAnswer } from "@/lib/chapter-answers";

export const schoolApi = {
  me: () => apiFetch<{ school: Record<string, unknown> }>("/schools/me"),
  updateMe: (body: Record<string, unknown>) =>
    apiFetch("/schools/me", { method: "PATCH", body }),
  dashboard: () =>
    apiFetch<Record<string, unknown>>("/schools/dashboard"),
  academicYears: {
    list: () =>
      apiFetch<{ academicYears: Array<Record<string, unknown>> }>(
        "/academic-years",
      ),
    create: (body: Record<string, unknown>) =>
      apiFetch("/academic-years", { method: "POST", body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/academic-years/${id}`, { method: "PATCH", body }),
  },
  classes: {
    list: (academicYearId?: string) => {
      const qs = academicYearId ? `?academicYearId=${academicYearId}` : "";
      return apiFetch<{ classes: Array<Record<string, unknown>> }>(
        `/classes${qs}`,
      );
    },
    mine: () =>
      apiFetch<{ classes: Array<Record<string, unknown>> }>("/classes/mine"),
    get: (id: string) =>
      apiFetch<{ class: Record<string, unknown> }>(`/classes/${id}`),
    getTimetable: (id: string) =>
      apiFetch<{
        periodCount: number;
        recessAfter: number[];
        saturdayIsWorkingDay: boolean;
        slots: Array<Record<string, unknown>>;
      }>(`/classes/${id}/timetable`),
    setTimetable: (
      id: string,
      body: {
        slots: Array<{
          dayOfWeek: number;
          periodIndex: number;
          subjectId: string;
        }>;
      },
    ) =>
      apiFetch<{
        periodCount: number;
        recessAfter: number[];
        saturdayIsWorkingDay: boolean;
        slots: Array<Record<string, unknown>>;
      }>(`/classes/${id}/timetable`, { method: "PUT", body }),
    create: (body: Record<string, unknown>) =>
      apiFetch("/classes", { method: "POST", body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch<{ class: Record<string, unknown> }>(`/classes/${id}`, {
        method: "PATCH",
        body,
      }),
    setSubjects: (
      id: string,
      body: {
        subjects: Array<{
          subjectId: string;
          staffProfileId?: string | null;
        }>;
      },
    ) => apiFetch(`/classes/${id}/subjects`, { method: "PUT", body }),
    assignTeacher: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/classes/${id}/teachers`, { method: "POST", body }),
  },
  subjects: {
    list: () =>
      apiFetch<{ subjects: Array<Record<string, unknown>> }>("/subjects"),
    create: (body: { name: string }) =>
      apiFetch<{ subject: Record<string, unknown> }>("/subjects", {
        method: "POST",
        body,
      }),
    update: (id: string, body: { name: string }) =>
      apiFetch<{ subject: Record<string, unknown> }>(`/subjects/${id}`, {
        method: "PATCH",
        body,
      }),
    remove: (id: string) =>
      apiFetch<{ ok: boolean }>(`/subjects/${id}`, { method: "DELETE" }),
  },
  chapters: {
    list: (classId: string, subjectId: string) =>
      apiFetch<{ chapters: Array<Record<string, unknown>> }>(
        `/classes/${classId}/subjects/${subjectId}/chapters`,
      ),
    create: (
      classId: string,
      subjectId: string,
      body: { title: string; content: string; exercise?: string },
    ) =>
      apiFetch<{ chapter: Record<string, unknown> }>(
        `/classes/${classId}/subjects/${subjectId}/chapters`,
        { method: "POST", body },
      ),
    update: (
      classId: string,
      subjectId: string,
      chapterId: string,
      body: {
        title?: string;
        content?: string;
        exercise?: string;
        answers?: ChapterAnswer[];
      },
    ) =>
      apiFetch<{ chapter: Record<string, unknown> }>(
        `/classes/${classId}/subjects/${subjectId}/chapters/${chapterId}`,
        { method: "PATCH", body },
      ),
    remove: (classId: string, subjectId: string, chapterId: string) =>
      apiFetch<{ ok: boolean }>(
        `/classes/${classId}/subjects/${subjectId}/chapters/${chapterId}`,
        { method: "DELETE" },
      ),
    move: (
      classId: string,
      subjectId: string,
      chapterId: string,
      direction: "up" | "down",
    ) =>
      apiFetch<{ chapters: Array<Record<string, unknown>> }>(
        `/classes/${classId}/subjects/${subjectId}/chapters/${chapterId}/move`,
        { method: "POST", body: { direction } },
      ),
    generate: (classId: string, subjectId: string, formData: FormData) =>
      apiFetch<{
        draft: { title: string; content: string; exercise: string };
      }>(`/classes/${classId}/subjects/${subjectId}/chapters/generate`, {
        method: "POST",
        body: formData,
      }),
    generateExercise: (
      classId: string,
      subjectId: string,
      chapterId: string,
      formData: FormData,
    ) =>
      apiFetch<{ draft: { exercise: string } }>(
        `/classes/${classId}/subjects/${subjectId}/chapters/${chapterId}/exercise/generate`,
        { method: "POST", body: formData },
      ),
    generateAnswers: (
      classId: string,
      subjectId: string,
      chapterId: string,
      effort: "low" | "high" | "max",
    ) =>
      apiFetch<{
        chapter: Record<string, unknown>;
        answers: ChapterAnswer[];
      }>(
        `/classes/${classId}/subjects/${subjectId}/chapters/${chapterId}/answers/generate`,
        { method: "POST", body: { effort } },
      ),
  },
  students: {
    list: (opts?: { academicYearId?: string; all?: boolean }) => {
      const params = new URLSearchParams();
      if (opts?.all) params.set("all", "1");
      else if (opts?.academicYearId) {
        params.set("academicYearId", opts.academicYearId);
      }
      const qs = params.toString();
      return apiFetch<{
        students: Array<Record<string, unknown>>;
        academicYearId: string | null;
      }>(`/students${qs ? `?${qs}` : ""}`);
    },
    get: (id: string) =>
      apiFetch<{ student: Record<string, unknown> }>(`/students/${id}`),
    create: (body: Record<string, unknown>) =>
      apiFetch("/students", { method: "POST", body }),
    bulkCreate: (
      students: Array<Record<string, unknown>>,
      opts?: { rowOffset?: number },
    ) =>
      apiFetch<{
        created: number;
        failed: Array<{ row: number; email?: string; error: string }>;
      }>("/students/bulk", {
        method: "POST",
        body: {
          students,
          ...(opts?.rowOffset !== undefined
            ? { rowOffset: opts.rowOffset }
            : {}),
        },
      }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/students/${id}`, { method: "PATCH", body }),
    enroll: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/students/${id}/enrollments`, { method: "POST", body }),
    purge: (id: string, password: string) =>
      apiFetch(`/students/${id}/purge`, {
        method: "POST",
        body: { password },
      }),
    me: () => apiFetch<{ student: Record<string, unknown> }>("/students/me"),
  },
  staff: {
    list: (staffType?: string) => {
      const qs = staffType ? `?staffType=${staffType}` : "";
      return apiFetch<{ staff: Array<Record<string, unknown>> }>(`/staff${qs}`);
    },
    get: (id: string) =>
      apiFetch<{ staff: Record<string, unknown> }>(`/staff/${id}`),
    create: (body: Record<string, unknown>) =>
      apiFetch("/staff", { method: "POST", body }),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch(`/staff/${id}`, { method: "PATCH", body }),
    remove: (id: string) =>
      apiFetch(`/staff/${id}`, { method: "DELETE" }),
    purge: (id: string, password: string) =>
      apiFetch(`/staff/${id}/purge`, {
        method: "POST",
        body: { password },
      }),
    me: () => apiFetch<{ staff: Record<string, unknown> }>("/staff/me"),
    idCards: () =>
      apiFetch<{
        school: { name: string; logoUrl: string | null };
        cards: Array<Record<string, unknown>>;
      }>("/staff/id-cards"),
    idCard: (id: string) =>
      apiFetch<{
        school: { name: string; logoUrl: string | null };
        card: Record<string, unknown>;
      }>(`/staff/${id}/id-card`),
    rotateIdCard: (id: string) =>
      apiFetch<{ card: Record<string, unknown> }>(
        `/staff/${id}/id-card/rotate`,
        { method: "POST" },
      ),
    setIdCardScanAccess: (id: string, canScanStaffIdCards: boolean) =>
      apiFetch<{ staff: Record<string, unknown> }>(
        `/staff/${id}/id-card-scan`,
        { method: "PATCH", body: { canScanStaffIdCards } },
      ),
  },
  billing: {
    summary: () => apiFetch<Record<string, unknown>>("/billing/summary"),
  },
  fees: {
    register: (academicYearId?: string) => {
      const qs = academicYearId
        ? `?academicYearId=${encodeURIComponent(academicYearId)}`
        : "";
      return apiFetch<{
        academicYear: Record<string, unknown>;
        months: Array<{
          year: number;
          month: number;
          key: string;
          label: string;
        }>;
        students: Array<Record<string, unknown>>;
      }>(`/fees/register${qs}`);
    },
    upsertPayment: (body: Record<string, unknown>) =>
      apiFetch("/fees/payments", { method: "PUT", body }),
    updateReceipt: (paymentId: string, hasPhysicalReceipt: boolean) =>
      apiFetch<{ payment: Record<string, unknown> }>(
        `/fees/payments/${paymentId}/receipt`,
        { method: "PATCH", body: { hasPhysicalReceipt } },
      ),
  },
  eventFees: {
    list: (opts?: { academicYearId?: string; includeInactive?: boolean }) => {
      const params = new URLSearchParams();
      if (opts?.academicYearId) {
        params.set("academicYearId", opts.academicYearId);
      }
      if (opts?.includeInactive) params.set("includeInactive", "1");
      const qs = params.toString();
      return apiFetch<{
        academicYear: Record<string, unknown>;
        eventFees: Array<Record<string, unknown>>;
      }>(`/event-fees${qs ? `?${qs}` : ""}`);
    },
    create: (body: Record<string, unknown>) =>
      apiFetch<{ eventFee: Record<string, unknown> }>("/event-fees", {
        method: "POST",
        body,
      }),
    get: (id: string) =>
      apiFetch<{ eventFee: Record<string, unknown> }>(`/event-fees/${id}`),
    update: (id: string, body: Record<string, unknown>) =>
      apiFetch<{ eventFee: Record<string, unknown> }>(`/event-fees/${id}`, {
        method: "PATCH",
        body,
      }),
    deactivate: (id: string) =>
      apiFetch<{ eventFee: Record<string, unknown> }>(`/event-fees/${id}`, {
        method: "DELETE",
      }),
    register: (id: string) =>
      apiFetch<{
        event: Record<string, unknown>;
        students: Array<Record<string, unknown>>;
      }>(`/event-fees/${id}/register`),
    upsertPayment: (id: string, body: Record<string, unknown>) =>
      apiFetch<{ payment: Record<string, unknown> }>(
        `/event-fees/${id}/payments`,
        { method: "PUT", body },
      ),
  },
  holidays: {
    list: (year: number, month: number) =>
      apiFetch<{
        year: number;
        month: number;
        holidays: Array<{
          id: string;
          date: string;
          name: string | null;
          notes: string | null;
          createdBy: { id: string; name: string; email: string } | null;
          createdAt: string;
          updatedAt: string;
        }>;
      }>(`/holidays?year=${year}&month=${month}`),
    create: (body: { date: string; name?: string | null; notes?: string | null }) =>
      apiFetch<{ holiday: Record<string, unknown> }>("/holidays", {
        method: "POST",
        body,
      }),
    remove: (id: string) =>
      apiFetch(`/holidays/${id}`, { method: "DELETE" }),
  },
};

export const examsApi = {
  list: (academicYearId?: string) => {
    const qs = academicYearId ? `?academicYearId=${academicYearId}` : "";
    return apiFetch<{ examinations: Array<Record<string, unknown>> }>(
      `/exams${qs}`,
    );
  },
  create: (body: Record<string, unknown>) =>
    apiFetch<{ examination: Record<string, unknown> }>("/exams", {
      method: "POST",
      body,
    }),
  get: (id: string) =>
    apiFetch<{ examination: Record<string, unknown> }>(`/exams/${id}`),
  update: (id: string, body: Record<string, unknown>) =>
    apiFetch<{ examination: Record<string, unknown> }>(`/exams/${id}`, {
      method: "PATCH",
      body,
    }),
  remove: (id: string) =>
    apiFetch<{ ok: boolean }>(`/exams/${id}`, { method: "DELETE" }),
  markSheets: (id: string, classId?: string, subjectId?: string) => {
    const params = new URLSearchParams();
    if (classId) params.set("classId", classId);
    if (subjectId) params.set("subjectId", subjectId);
    const qs = params.toString();
    return apiFetch<{ markSheets: Array<Record<string, unknown>> }>(
      `/exams/${id}/marksheets${qs ? `?${qs}` : ""}`,
    );
  },
  saveMarks: (
    id: string,
    body: { records: Array<{ id: string; marksObtained: number | null }> },
  ) =>
    apiFetch<{ ok: boolean; updated: number }>(`/exams/${id}/marksheets`, {
      method: "PUT",
      body,
    }),
  publish: (
    id: string,
    body: {
      publish?: boolean;
      ids?: string[];
      classId?: string;
      subjectId?: string;
    },
  ) =>
    apiFetch<{ ok: boolean; updated: number; published: boolean }>(
      `/exams/${id}/marksheets/publish`,
      { method: "POST", body },
    ),
  myMarkSheets: () =>
    apiFetch<{ exams: Array<Record<string, unknown>> }>(
      "/exams/me/marksheets",
    ),
};

export const attendanceApi = {
  classAttendance: (classId: string, date: string) =>
    apiFetch<Record<string, unknown>>(
      `/attendance/students?classId=${classId}&date=${encodeURIComponent(date)}`,
    ),
  classMonth: (classId: string | null | undefined, year: number, month: number) => {
    const params = new URLSearchParams({
      year: String(year),
      month: String(month),
    });
    if (classId) params.set("classId", classId);
    return apiFetch<{
      year: number;
      month: number;
      daysInMonth: number;
      days: number[];
      holidays: string[];
      classId: string | null;
      students: Array<Record<string, unknown>>;
    }>(`/attendance/students/month?${params.toString()}`);
  },
  saveStudentAttendance: (body: Record<string, unknown>) =>
    apiFetch("/attendance/students", { method: "POST", body }),
  saveStudentMonth: (body: Record<string, unknown>) =>
    apiFetch("/attendance/students/month", { method: "POST", body }),
  myStudentAttendance: () =>
    apiFetch<{ records: Array<Record<string, unknown>> }>(
      "/attendance/students/me",
    ),
  staffToday: () =>
    apiFetch<{ attendance: Record<string, unknown> | null }>(
      "/attendance/staff/today",
    ),
  punchIn: () => apiFetch("/attendance/staff/punch-in", { method: "POST" }),
  punchOut: () => apiFetch("/attendance/staff/punch-out", { method: "POST" }),
  listStaff: (from?: string, to?: string) => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const qs = params.toString();
    return apiFetch<{ records: Array<Record<string, unknown>> }>(
      `/attendance/staff${qs ? `?${qs}` : ""}`,
    );
  },
  staffMonth: (year: number, month: number) =>
    apiFetch<{
      year: number;
      month: number;
      daysInMonth: number;
      days: number[];
      holidays: string[];
      staff: Array<Record<string, unknown>>;
    }>(`/attendance/staff/month?year=${year}&month=${month}`),
  staffRange: (staffId: string, from: string, to: string) =>
    apiFetch<{
      from: string;
      to: string;
      holidays: string[];
      workStartTime: string;
      workEndTime: string;
      staffOptions: Array<{
        staffProfileId: string;
        employeeCode: string;
        name: string;
        staffType: string;
      }>;
      staff: {
        staffProfileId: string;
        employeeCode: string;
        staffType: string;
        name: string;
        email: string;
        role: string;
      };
      days: Array<{
        date: string;
        day: number;
        weekday: number;
        isHoliday: boolean;
        status: "PRESENT" | "ABSENT" | null;
        punchInAt: string | null;
        punchOutAt: string | null;
        punchInMethod: string | null;
        punchOutMethod: string | null;
        notes: string | null;
      }>;
    }>(
      `/attendance/staff/${encodeURIComponent(staffId)}/range?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    ),
  saveStaffDay: (body: {
    staffProfileId: string;
    date: string;
    status: "PRESENT" | "ABSENT" | null;
    punchInAt?: string | null;
    punchOutAt?: string | null;
  }) =>
    apiFetch<{
      attendance?: Record<string, unknown>;
      deleted?: boolean;
      staffProfileId?: string;
      date?: string;
    }>("/attendance/staff/day", { method: "POST", body }),
  staffQr: () =>
    apiFetch<{ qr: { token: string; link: string; rotatedAt: string } }>(
      "/attendance/staff/qr",
    ),
  rotateStaffQr: () =>
    apiFetch<{ qr: { token: string; link: string; rotatedAt: string } }>(
      "/attendance/staff/qr/rotate",
      { method: "POST" },
    ),
  idCardPunch: (token: string) =>
    apiFetch<{
      action: "PUNCH_IN" | "PUNCH_OUT";
      attendance: Record<string, unknown>;
      staff: Record<string, unknown>;
    }>("/attendance/staff/id-card-punch", {
      method: "POST",
      body: { token },
    }),
};
