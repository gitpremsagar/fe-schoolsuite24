"use client";

export const PERMISSION_OPTIONS: Array<{ key: string; label: string; hint: string }> = [
  { key: "students", label: "Students", hint: "Add, edit and view students, ID cards" },
  { key: "staff", label: "Staff", hint: "Manage teachers and employees" },
  { key: "fees", label: "Fees", hint: "Fee collection, dues, receipts" },
  { key: "exams", label: "Exams & results", hint: "Exams, marks, report cards" },
  { key: "attendance", label: "Attendance", hint: "Student and staff attendance" },
  { key: "admissions", label: "Admissions", hint: "Enquiries and enrolment" },
  { key: "documents", label: "Documents", hint: "Certificates and parent accounts" },
  { key: "notices", label: "Notices", hint: "Send notices and homework" },
  { key: "reports", label: "Reports & export", hint: "Download data exports" },
  { key: "settings", label: "School settings", hint: "Settings, audit log (sensitive)" },
];

export function PermissionPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const toggle = (key: string) =>
    onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {PERMISSION_OPTIONS.map((p) => (
        <label
          key={p.key}
          className="flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm hover:bg-muted/50"
        >
          <input
            type="checkbox"
            className="mt-1"
            checked={value.includes(p.key)}
            onChange={() => toggle(p.key)}
          />
          <span>
            <span className="block font-medium">{p.label}</span>
            <span className="block text-xs text-muted-foreground">{p.hint}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
