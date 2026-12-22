import * as XLSX from "xlsx";
import { CLASS_LEVELS } from "@/lib/class-levels";

export type ImportSpec = {
  key: "students" | "staff";
  sheetName: string;
  filename: string;
  /** Canonical column keys, in template order. */
  columns: string[];
  required: string[];
  /** lowercase header text -> canonical key */
  aliases: Record<string, string>;
  sample: Record<string, string>;
  /** Maximum rows per API request. */
  batchSize: number;
  note: string;
};

function aliasesFor(columns: string[], extra: Record<string, string> = {}) {
  const out: Record<string, string> = {};
  for (const c of columns) {
    out[c.toLowerCase()] = c;
    out[c.replace(/([A-Z])/g, " $1").toLowerCase()] = c; // "admission Number" style
  }
  return { ...out, ...extra };
}

const STUDENT_COLUMNS = [
  "name",
  "admissionNumber",
  "classLevel",
  "section",
  "academicYear",
  "rollNumber",
  "dateOfBirth",
  "gender",
  "fatherName",
  "motherName",
  "guardianName",
  "guardianPhone",
  "guardianEmail",
  "phone",
  "email",
  "password",
  "permanentAddress",
  "currentAddress",
  "bloodGroup",
  "joiningDate",
];

const STAFF_COLUMNS = [
  "name",
  "email",
  "phone",
  "staffType",
  "employeeCode",
  "designation",
  "department",
  "joiningDate",
  "password",
];

export const STUDENT_SPEC: ImportSpec = {
  key: "students",
  sheetName: "Students",
  filename: "student-import-template.xlsx",
  columns: STUDENT_COLUMNS,
  required: ["name", "admissionNumber"],
  aliases: aliasesFor(STUDENT_COLUMNS, {
    "student name": "name",
    "full name": "name",
    "admission no": "admissionNumber",
    "admission number": "admissionNumber",
    "adm no": "admissionNumber",
    class: "classLevel",
    "class level": "classLevel",
    "academic year": "academicYear",
    year: "academicYear",
    "roll no": "rollNumber",
    "roll number": "rollNumber",
    dob: "dateOfBirth",
    "date of birth": "dateOfBirth",
    "father name": "fatherName",
    "father's name": "fatherName",
    "mother name": "motherName",
    "mother's name": "motherName",
    "guardian phone": "guardianPhone",
    "parent phone": "guardianPhone",
    "parent mobile": "guardianPhone",
    "guardian email": "guardianEmail",
    "parent email": "guardianEmail",
    mobile: "phone",
    "blood group": "bloodGroup",
    "permanent address": "permanentAddress",
    "current address": "currentAddress",
    address: "currentAddress",
    "joining date": "joiningDate",
    "admission date": "joiningDate",
  }),
  sample: {
    name: "Asha Kumar",
    admissionNumber: "ADM-001",
    classLevel: "5",
    section: "A",
    academicYear: "2026-27",
    rollNumber: "12",
    dateOfBirth: "2015-06-21",
    gender: "Female",
    fatherName: "Ravi Kumar",
    motherName: "Sita Kumar",
    guardianName: "Ravi Kumar",
    guardianPhone: "9876543210",
    guardianEmail: "ravi.kumar@example.com",
    phone: "",
    email: "",
    password: "",
    permanentAddress: "12 Park Street, City",
    currentAddress: "12 Park Street, City",
    bloodGroup: "O+",
    joiningDate: "2026-04-01",
  },
  batchSize: 100,
  note:
    "Required: name and admissionNumber. Leave email/password empty — students get a system login and parents sign in with the guardian phone/email. classLevel, section and academicYear must be filled together (academicYear must match an existing year name exactly).",
};

export const STAFF_SPEC: ImportSpec = {
  key: "staff",
  sheetName: "Staff",
  filename: "staff-import-template.xlsx",
  columns: STAFF_COLUMNS,
  required: ["name", "email", "employeeCode", "staffType"],
  aliases: aliasesFor(STAFF_COLUMNS, {
    "full name": "name",
    "employee code": "employeeCode",
    "emp code": "employeeCode",
    "staff type": "staffType",
    type: "staffType",
    role: "staffType",
    mobile: "phone",
    "joining date": "joiningDate",
  }),
  sample: {
    name: "Meera Sharma",
    email: "meera.sharma@example.com",
    phone: "9812345678",
    staffType: "TEACHER",
    employeeCode: "T-001",
    designation: "Maths teacher",
    department: "Secondary",
    joiningDate: "2026-04-01",
    password: "",
  },
  batchSize: 50,
  note:
    "Required: name, email, employeeCode and staffType (TEACHER or EMPLOYEE). Leave password empty to generate one; generated passwords are shown once after import.",
};

function cellToString(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") return String(value);
  return String(value).trim();
}

/** Excel stores phone numbers as numbers; make sure long digit strings stay intact. */
function normalizeCell(key: string, value: unknown): string {
  if (typeof value === "number" && /phone|mobile/i.test(key)) {
    return String(Math.round(value));
  }
  return cellToString(value);
}

export function downloadTemplate(spec: ImportSpec) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    spec.columns,
    spec.columns.map((c) => spec.sample[c] ?? ""),
  ]);
  ws["!cols"] = spec.columns.map((c) => ({ wch: Math.max(14, c.length + 2) }));
  XLSX.utils.book_append_sheet(wb, ws, spec.sheetName);
  const notes = XLSX.utils.aoa_to_sheet([
    ["Notes"],
    [spec.note],
    [""],
    ...(spec.key === "students"
      ? [["classLevel values (use exactly):"], ...CLASS_LEVELS.map((l) => [l])]
      : [["staffType values: TEACHER, EMPLOYEE"]]),
  ]);
  XLSX.utils.book_append_sheet(wb, notes, "Read me");
  XLSX.writeFile(wb, spec.filename);
}

export type ParsedSheet = {
  rows: Array<Record<string, string>>;
  unknownColumns: string[];
};

export async function parseImportFile(file: File, spec: ImportSpec): Promise<ParsedSheet> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: "array", cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error("The file has no sheets");
  const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName]!, {
    header: 1,
    defval: "",
    raw: true,
  });
  if (grid.length < 2) {
    throw new Error("The file needs a header row and at least one data row");
  }

  const headerCells = grid[0] ?? [];
  const unknownColumns: string[] = [];
  const keys = headerCells.map((cell) => {
    const text = cellToString(cell);
    if (!text) return null;
    const key = spec.aliases[text.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ")];
    if (!key) unknownColumns.push(text);
    return key ?? null;
  });
  for (const req of spec.required) {
    if (!keys.includes(req)) throw new Error(`Missing required column: ${req}`);
  }

  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < grid.length; i += 1) {
    const cells = grid[i] ?? [];
    const row: Record<string, string> = {};
    keys.forEach((key, col) => {
      if (!key) return;
      const value = normalizeCell(key, cells[col]);
      if (value) row[key] = value;
    });
    if (Object.keys(row).length > 0) rows.push(row);
  }
  if (rows.length === 0) throw new Error("No data rows found in the file");
  if (rows.length > 2000) throw new Error("Please import at most 2,000 rows per file");
  return { rows, unknownColumns };
}
