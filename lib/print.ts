/**
 * Printing / "Save as PDF" helper. Documents are rendered as plain HTML in a hidden
 * iframe and handed to the browser's print dialog. This keeps every script (Hindi,
 * Tamil, ...) rendering correctly and works the same on desktop and phones.
 */

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const rupeeFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

/** Fee amounts are stored as plain rupee numbers (not paise). */
export function rupees(amount: number | null | undefined): string {
  return rupeeFormat.format(amount ?? 0);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const BASE_PRINT_CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", Arial, sans-serif; color: #111827; font-size: 12px; line-height: 1.45; }
  h1, h2, h3, p { margin: 0; }
  table { border-collapse: collapse; width: 100%; }
  .page { page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .muted { color: #6b7280; }
  .center { text-align: center; }
  .right { text-align: right; }
  .strong { font-weight: 600; }
  .letterhead { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 12px; }
  .letterhead img { height: 56px; width: 56px; object-fit: contain; }
  .letterhead .name { font-size: 18px; font-weight: 700; }
  @media print { .no-print { display: none !important; } }
`;

export function letterhead(school: {
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
}): string {
  const contact = [school.phone, school.email].filter(Boolean).map(esc).join(" · ");
  return `<div class="letterhead">
    ${school.logoUrl ? `<img src="${esc(school.logoUrl)}" alt="" crossorigin="anonymous" />` : ""}
    <div>
      <div class="name">${esc(school.name)}</div>
      ${school.address ? `<div class="muted">${esc(school.address)}</div>` : ""}
      ${contact ? `<div class="muted">${contact}</div>` : ""}
    </div>
  </div>`;
}

function waitForImages(doc: Document): Promise<void> {
  const images = Array.from(doc.images);
  return Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) return resolve();
          img.onload = () => resolve();
          img.onerror = () => resolve();
        }),
    ),
  ).then(() => undefined);
}

/**
 * Open the browser print dialog for the given HTML body.
 * `pageCss` may contain an `@page { size: ...; margin: ... }` rule.
 */
export async function printHtml(
  title: string,
  bodyHtml: string,
  pageCss = "@page { size: A4; margin: 14mm; }",
): Promise<void> {
  if (typeof document === "undefined") return;
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    throw new Error("Could not open the print view");
  }
  doc.open();
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(title)}</title>` +
      `<style>${BASE_PRINT_CSS}${pageCss}</style></head><body>${bodyHtml}</body></html>`,
  );
  doc.close();

  await waitForImages(doc);
  await new Promise((r) => setTimeout(r, 50));

  const cleanup = () => setTimeout(() => iframe.remove(), 1000);
  win.addEventListener("afterprint", cleanup, { once: true });
  win.focus();
  win.print();
  // Fallback in case afterprint never fires (some mobile browsers).
  setTimeout(() => iframe.remove(), 120_000);
}
