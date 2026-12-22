import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import type {
  CertificateData,
  ReceiptData,
  ReportCardBundle,
} from "@/lib/api/features";
import { esc, formatDate, letterhead, printHtml, rupees } from "@/lib/print";

// ---------------------------------------------------------------------------
// Fee receipt
// ---------------------------------------------------------------------------

function receiptBody(r: ReceiptData): string {
  return `<div class="page receipt">
    ${letterhead(r.school)}
    <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px">
      <h2 style="font-size:16px">FEE RECEIPT</h2>
      <div class="right"><div class="strong">${esc(r.receiptNumber)}</div>
      <div class="muted">Date: ${esc(formatDate(r.item.paidAt ?? r.issuedAt))}</div></div>
    </div>
    <table style="margin-bottom:12px">
      <tr><td class="muted" style="width:28%">Student</td><td class="strong">${esc(r.student.name)}</td>
          <td class="muted" style="width:22%">Admission No.</td><td>${esc(r.student.admissionNumber)}</td></tr>
      <tr><td class="muted">Class</td><td>${esc(r.student.className)}</td>
          <td class="muted">Parent / Guardian</td><td>${esc(r.student.guardianName || r.student.fatherName || "")}</td></tr>
    </table>
    <table style="border:1px solid #d1d5db">
      <thead><tr style="background:#f3f4f6">
        <th style="text-align:left;padding:6px 8px">Description</th>
        <th class="right" style="padding:6px 8px">Fee</th>
        <th class="right" style="padding:6px 8px">Paid</th>
        <th class="right" style="padding:6px 8px">Balance</th>
      </tr></thead>
      <tbody><tr>
        <td style="padding:8px">${esc(r.item.description)}</td>
        <td class="right" style="padding:8px">${esc(rupees(r.item.feeAmount))}</td>
        <td class="right strong" style="padding:8px">${esc(rupees(r.item.amountPaid))}</td>
        <td class="right" style="padding:8px">${esc(rupees(r.item.amountDue))}</td>
      </tr></tbody>
    </table>
    <p style="margin-top:8px">Status: <span class="strong">${esc(r.item.status)}</span></p>
    ${r.item.notes ? `<p class="muted" style="margin-top:4px">Note: ${esc(r.item.notes)}</p>` : ""}
    ${r.school.footer ? `<p class="muted" style="margin-top:14px">${esc(r.school.footer)}</p>` : ""}
    <div style="display:flex;justify-content:space-between;margin-top:36px">
      <span class="muted">This is a computer generated receipt.</span>
      <span style="border-top:1px solid #111827;padding-top:3px;min-width:140px;text-align:center">Authorised signatory</span>
    </div>
  </div>`;
}

export function printReceipt(receipt: ReceiptData): Promise<void> {
  return printHtml(
    `Receipt ${receipt.receiptNumber}`,
    receiptBody(receipt),
    "@page { size: A5 landscape; margin: 10mm; }",
  );
}

// ---------------------------------------------------------------------------
// Report cards
// ---------------------------------------------------------------------------

function reportCardPages(b: ReportCardBundle): string {
  const cfg = b.config;
  return b.cards
    .map((c) => {
      const rows = c.subjects
        .map(
          (s) => `<tr>
          <td style="padding:5px 8px">${esc(s.name)}</td>
          <td class="center">${esc(s.maxMarks)}</td>
          <td class="center strong">${s.marksObtained == null ? "—" : esc(s.marksObtained)}</td>
          <td class="center">${s.percent == null ? "—" : esc(s.percent.toFixed(1))}</td>
          ${cfg.showGrade ? `<td class="center">${esc(s.grade ?? "—")}</td>` : ""}
          <td class="center" style="color:${s.passed === false ? "#b91c1c" : "inherit"}">${
            s.passed == null ? "—" : s.passed ? "Pass" : "Fail"
          }</td></tr>`,
        )
        .join("");
      const resultColor =
        c.result === "PASS" ? "#15803d" : c.result === "FAIL" ? "#b91c1c" : "#6b7280";
      return `<div class="page">
        ${letterhead(b.school)}
        <h2 class="center" style="font-size:16px;margin-bottom:2px">PROGRESS REPORT</h2>
        <p class="center muted" style="margin-bottom:12px">${esc(b.examination.name)} · ${esc(b.examination.academicYear)}</p>
        <table style="margin-bottom:12px">
          <tr><td class="muted" style="width:18%">Student</td><td class="strong" style="width:32%">${esc(c.student.name)}</td>
              <td class="muted" style="width:18%">Class</td><td>${esc(b.class.label)}</td></tr>
          <tr><td class="muted">Admission No.</td><td>${esc(c.student.admissionNumber)}</td>
              <td class="muted">Roll No.</td><td>${esc(c.student.rollNumber ?? "—")}</td></tr>
          <tr><td class="muted">Father</td><td>${esc(c.student.fatherName ?? "—")}</td>
              <td class="muted">Date of birth</td><td>${esc(formatDate(c.student.dateOfBirth) || "—")}</td></tr>
        </table>
        <table style="border:1px solid #d1d5db">
          <thead><tr style="background:#f3f4f6">
            <th style="text-align:left;padding:6px 8px">Subject</th>
            <th class="center">Max</th><th class="center">Obtained</th><th class="center">%</th>
            ${cfg.showGrade ? '<th class="center">Grade</th>' : ""}
            <th class="center">Result</th>
          </tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr style="border-top:2px solid #111827;font-weight:600">
            <td style="padding:6px 8px">Total</td>
            <td class="center">${esc(c.totalMax)}</td>
            <td class="center">${esc(c.totalObtained)}</td>
            <td class="center">${c.percentage == null ? "—" : esc(c.percentage.toFixed(1))}</td>
            ${cfg.showGrade ? `<td class="center">${esc(c.grade ?? "—")}</td>` : ""}
            <td class="center" style="color:${resultColor}">${esc(c.result)}</td>
          </tr></tfoot>
        </table>
        <div style="display:flex;gap:24px;margin-top:10px">
          ${cfg.showRank && c.rank != null ? `<p>Rank: <span class="strong">${esc(c.rank)}</span> / ${esc(c.classSize)}</p>` : ""}
          ${
            cfg.showAttendance && c.attendance
              ? `<p>Attendance: <span class="strong">${esc(c.attendance.present)}/${esc(c.attendance.total)}${
                  c.attendance.percent != null ? ` (${esc(c.attendance.percent)}%)` : ""
                }</span></p>`
              : ""
          }
        </div>
        ${
          cfg.showRemarks && c.remarks
            ? `<p style="margin-top:10px"><span class="muted">Teacher's remarks:</span> ${esc(c.remarks)}</p>`
            : ""
        }
        ${cfg.footerNote ? `<p class="muted" style="margin-top:10px">${esc(cfg.footerNote)}</p>` : ""}
        <div style="display:flex;justify-content:space-between;margin-top:60px">
          <span style="border-top:1px solid #111827;padding-top:3px;min-width:130px;text-align:center">Class teacher</span>
          <span style="border-top:1px solid #111827;padding-top:3px;min-width:130px;text-align:center">Parent</span>
          <span style="border-top:1px solid #111827;padding-top:3px;min-width:130px;text-align:center">${esc(b.school.principalName || "Principal")}</span>
        </div>
      </div>`;
    })
    .join("");
}

export function printReportCards(bundle: ReportCardBundle): Promise<void> {
  return printHtml(
    `Report cards - ${bundle.class.label} - ${bundle.examination.name}`,
    reportCardPages(bundle),
  );
}

// ---------------------------------------------------------------------------
// Certificates
// ---------------------------------------------------------------------------

function str(v: unknown): string {
  return v == null ? "" : String(v);
}

function certificateBody(c: CertificateData): string {
  const d = c.data;
  const name = str(d.studentName);
  const parent = str(d.fatherName) || str(d.guardianName) || str(d.motherName);
  const cls = str(d.className);
  const year = str(d.academicYear);
  const dob = formatDate(str(d.dateOfBirth) || null);
  const gender = str(d.gender).toLowerCase();
  const relation = gender === "female" ? "daughter" : gender === "male" ? "son" : "child";
  const pronoun = gender === "female" ? "her" : gender === "male" ? "his" : "their";

  const title =
    c.type === "TRANSFER"
      ? "TRANSFER CERTIFICATE"
      : c.type === "BONAFIDE"
        ? "BONAFIDE CERTIFICATE"
        : "CHARACTER CERTIFICATE";

  let content = "";
  if (c.type === "BONAFIDE") {
    content = `<p style="font-size:14px;line-height:2;text-align:justify">
      This is to certify that <b>${esc(name)}</b>, ${esc(relation)} of <b>${esc(parent || "—")}</b>,
      bearing admission number <b>${esc(d.admissionNumber)}</b>${dob ? `, born on <b>${esc(dob)}</b>,` : ""}
      is a bonafide student of this school and is studying in class <b>${esc(cls || "—")}</b>
      during the academic year <b>${esc(year || "—")}</b>.
      ${d.purpose ? `<br/>This certificate is issued for the purpose of <b>${esc(d.purpose)}</b>.` : ""}
      ${d.remarks ? `<br/>${esc(d.remarks)}` : ""}</p>`;
  } else if (c.type === "CHARACTER") {
    content = `<p style="font-size:14px;line-height:2;text-align:justify">
      This is to certify that <b>${esc(name)}</b>, ${esc(relation)} of <b>${esc(parent || "—")}</b>,
      bearing admission number <b>${esc(d.admissionNumber)}</b>, has been a student of this school
      ${cls ? `in class <b>${esc(cls)}</b>` : ""}${year ? ` during <b>${esc(year)}</b>` : ""}.
      During ${esc(pronoun)} stay in the school, ${esc(pronoun)} conduct and character have been
      <b>${esc(d.conduct || "good")}</b>.
      ${d.remarks ? `<br/>${esc(d.remarks)}` : ""}
      ${d.purpose ? `<br/>Issued for: <b>${esc(d.purpose)}</b>.` : ""}</p>`;
  } else {
    const row = (label: string, value: string) =>
      `<tr><td class="muted" style="padding:6px 8px;width:38%;border:1px solid #d1d5db">${esc(label)}</td>
       <td style="padding:6px 8px;border:1px solid #d1d5db">${esc(value || "—")}</td></tr>`;
    content = `<table>
      ${row("Name of student", name)}
      ${row("Father's name", str(d.fatherName))}
      ${row("Mother's name", str(d.motherName))}
      ${row("Date of birth", dob)}
      ${row("Admission number", str(d.admissionNumber))}
      ${row("Date of admission", formatDate(str(d.joiningDate) || null))}
      ${row("Class last studied", str(d.lastClassStudied) || cls)}
      ${row("Date of leaving", formatDate(str(d.dateOfLeaving) || null))}
      ${row("Reason for leaving", str(d.reason))}
      ${row("School dues cleared", d.duesCleared == null ? "" : d.duesCleared ? "Yes" : "No")}
      ${row("General conduct", str(d.conduct))}
      ${row("Remarks", str(d.remarks))}
    </table>`;
  }

  return `<div class="page">
    ${letterhead(c.school)}
    <div style="display:flex;justify-content:space-between;margin-bottom:18px">
      <span>No: <b>${esc(c.number)}</b></span><span>Date: <b>${esc(formatDate(c.issuedOn))}</b></span>
    </div>
    <h2 class="center" style="font-size:20px;letter-spacing:1px;margin:18px 0 22px;text-decoration:underline">${title}</h2>
    ${content}
    <div style="display:flex;justify-content:space-between;margin-top:90px">
      <span style="border-top:1px solid #111827;padding-top:3px;min-width:140px;text-align:center">Prepared by</span>
      <span style="border-top:1px solid #111827;padding-top:3px;min-width:160px;text-align:center">${esc(c.school.principalName || "Principal")}</span>
    </div>
  </div>`;
}

export function printCertificate(c: CertificateData): Promise<void> {
  return printHtml(`${c.number} ${str(c.data.studentName)}`, certificateBody(c));
}

// ---------------------------------------------------------------------------
// Student ID cards (CR80, 8 per A4 sheet)
// ---------------------------------------------------------------------------

export type StudentIdCardInput = {
  name: string;
  admissionNumber: string;
  className: string;
  academicYear: string;
  rollNumber: string;
  dateOfBirth: string;
  bloodGroup: string;
  guardianName: string;
  guardianPhone: string;
};

export function printStudentIdCards(
  school: { name: string; logoUrl: string | null; address?: string; phone?: string | null },
  cards: StudentIdCardInput[],
): Promise<void> {
  const cardHtml = (c: StudentIdCardInput) => {
    const qr = renderToStaticMarkup(
      createElement(QRCodeSVG, {
        value: `${school.name}|${c.admissionNumber}`,
        size: 64,
        level: "M",
      }),
    );
    const line = (label: string, value: string) =>
      value
        ? `<div><span class="muted">${esc(label)}:</span> <b>${esc(value)}</b></div>`
        : "";
    return `<div class="idcard">
      <div class="idhead">
        ${school.logoUrl ? `<img src="${esc(school.logoUrl)}" alt="" crossorigin="anonymous"/>` : ""}
        <div><div class="idschool">${esc(school.name)}</div><div class="idyear">Student identity card${
          c.academicYear ? ` · ${esc(c.academicYear)}` : ""
        }</div></div>
      </div>
      <div class="idbody">
        <div class="idinfo">
          <div class="idname">${esc(c.name)}</div>
          ${line("Class", c.className)}
          ${line("Adm. No", c.admissionNumber)}
          ${line("Roll", c.rollNumber)}
          ${line("DOB", c.dateOfBirth)}
          ${line("Blood", c.bloodGroup)}
          ${line("Guardian", c.guardianName)}
          ${line("Phone", c.guardianPhone)}
        </div>
        <div class="idqr">${qr}</div>
      </div>
    </div>`;
  };

  const css = `
    @page { size: A4; margin: 10mm; }
    .sheet { display: grid; grid-template-columns: repeat(2, 86mm); gap: 6mm; justify-content: center; }
    .idcard { width: 86mm; height: 54mm; border: 1px solid #9ca3af; border-radius: 3mm; overflow: hidden; break-inside: avoid; display: flex; flex-direction: column; font-size: 8.5px; line-height: 1.35; }
    .idhead { background: #0f172a; color: #fff; display: flex; align-items: center; gap: 6px; padding: 5px 8px; }
    .idhead img { height: 26px; width: 26px; object-fit: contain; background: #fff; border-radius: 4px; }
    .idschool { font-size: 10.5px; font-weight: 700; }
    .idyear { font-size: 7.5px; opacity: .8; }
    .idbody { flex: 1; display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; gap: 8px; }
    .idname { font-size: 11.5px; font-weight: 700; margin-bottom: 3px; }
    .idqr svg { display: block; }
  `;
  const body = `<div class="sheet">${cards.map(cardHtml).join("")}</div>`;
  return printHtml("Student ID cards", body, css);
}
