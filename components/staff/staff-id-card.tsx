"use client";

import { QRCodeSVG } from "qrcode.react";

export type StaffIdCardData = {
  staffProfileId: string;
  name: string;
  phone: string | null;
  employeeCode: string;
  staffType: string;
  designation: string | null;
  department: string | null;
  isCurrentlyWorking: boolean;
  isActive: boolean;
  qrPayload: string;
  rotatedAt: string;
};

export type StaffIdCardSchool = {
  name: string;
  logoUrl: string | null;
};

function str(v: unknown): string {
  return v == null ? "" : String(v);
}

export function parseStaffIdCard(row: Record<string, unknown>): StaffIdCardData {
  return {
    staffProfileId: str(row.staffProfileId),
    name: str(row.name),
    phone: str(row.phone) || null,
    employeeCode: str(row.employeeCode),
    staffType: str(row.staffType),
    designation: str(row.designation) || null,
    department: str(row.department) || null,
    isCurrentlyWorking: row.isCurrentlyWorking !== false,
    isActive: row.isActive !== false,
    qrPayload: str(row.qrPayload),
    rotatedAt: str(row.rotatedAt),
  };
}

function staffTypeLabel(type: string) {
  if (type === "TEACHER") return "Teacher";
  if (type === "EMPLOYEE") return "Employee";
  if (type === "ADMIN") return "Admin";
  return type || "Staff";
}

export function StaffIdCard({
  card,
  school,
}: {
  card: StaffIdCardData;
  school: StaffIdCardSchool;
}) {
  const inactive = !card.isActive || !card.isCurrentlyWorking;
  return (
    <article className="staff-id-card flex w-[320px] flex-col overflow-hidden rounded-xl border border-slate-300 bg-white text-slate-950 shadow-sm print:break-inside-avoid print:shadow-none">
      <div className="flex items-center gap-3 bg-slate-900 px-4 py-3 text-white">
        {school.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={school.logoUrl}
            alt=""
            className="h-10 w-10 rounded-md bg-white object-contain"
          />
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-white/10 text-sm font-semibold">
            {(school.name || "S").slice(0, 1)}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {school.name || "School"}
          </p>
          <p className="text-xs text-slate-200">Staff identity card</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 px-4 py-4">
        <div>
          <p className="text-lg font-semibold leading-tight">{card.name}</p>
          <p className="text-sm text-slate-600">
            {card.designation || staffTypeLabel(card.staffType)}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <div>
            <dt className="text-slate-500">Code</dt>
            <dd className="font-medium">{card.employeeCode || "—"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Type</dt>
            <dd className="font-medium">{staffTypeLabel(card.staffType)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Department</dt>
            <dd className="font-medium">{card.department || "—"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Phone</dt>
            <dd className="font-medium">{card.phone || "—"}</dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-col items-center gap-2 pt-1">
          <QRCodeSVG value={card.qrPayload} size={148} level="M" marginSize={2} />
          <p className="text-center text-[11px] text-slate-500">
            Admin scans this code to punch in or out
          </p>
          {inactive ? (
            <p className="text-xs font-medium text-red-600">Inactive</p>
          ) : null}
        </div>
      </div>
    </article>
  );
}
