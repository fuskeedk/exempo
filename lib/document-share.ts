import { randomBytes } from "node:crypto";
import { DOCUMENT_LABELS } from "@/lib/catalog";
import { escapeHtml, isEmail } from "@/lib/quote-email";

export function newDocumentShareToken() {
  return randomBytes(18).toString("base64url");
}

export function customerDocumentSharePath(slug: string, token: string) {
  return `/t/${encodeURIComponent(slug)}/docs/${token}`;
}

export function publicDocumentFilePath(slug: string, token: string, documentId: string) {
  return `/api/public-docs/${encodeURIComponent(slug)}/${encodeURIComponent(token)}/${encodeURIComponent(documentId)}`;
}

export type ShareDocument = {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: string;
};

export function parseDocumentIds(raw: FormDataEntryValue | FormDataEntryValue[] | null): string[] {
  const values = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
  const ids = values
    .flatMap((value) => String(value ?? "").split(","))
    .map((value) => value.trim())
    .filter(Boolean);
  return [...new Set(ids)];
}

export function documentShareRecipients(input: {
  toCustomer: boolean;
  toLeader: boolean;
  customerEmail: string;
  leaderEmail: string;
}) {
  const recipients: { kind: "customer" | "leader"; email: string }[] = [];
  if (input.toCustomer) {
    const email = input.customerEmail.trim().toLowerCase();
    if (isEmail(email)) recipients.push({ kind: "customer", email });
  }
  if (input.toLeader) {
    const email = input.leaderEmail.trim().toLowerCase();
    if (isEmail(email)) recipients.push({ kind: "leader", email });
  }
  return recipients;
}

export function buildDocumentShareEmail(input: {
  caseNumber: string;
  title: string;
  customerName: string;
  recipientName: string;
  companyName: string;
  companyEmail: string;
  senderName: string;
  message: string;
  documents: ShareDocument[];
  shareUrl?: string;
  recipientKind: "customer" | "leader";
}) {
  const company = input.companyName || "Exempo";
  const subject = `Dokumentation · ${input.caseNumber} — ${company}`;
  const who =
    input.recipientKind === "customer"
      ? `Kære ${input.recipientName || input.customerName || "kunde"}`
      : `Hej ${input.recipientName || "projektleder"}`;
  const names = input.documents.map((doc) => `• ${doc.originalName}`).join("\n");
  const text = [
    who + ",",
    "",
    `${input.senderName} har delt dokumentation fra sag ${input.caseNumber} (${input.title}).`,
    input.message ? "" : null,
    input.message || null,
    "",
    "Filer:",
    names,
    input.shareUrl ? "" : null,
    input.shareUrl ? `Se dokumentationen her: ${input.shareUrl}` : null,
    "",
    "Med venlig hilsen",
    company,
    input.companyEmail,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  const rows = input.documents
    .map((doc) => {
      const category = DOCUMENT_LABELS[doc.category as keyof typeof DOCUMENT_LABELS] ?? doc.category;
      return `<li style="margin:0 0 6px">${escapeHtml(doc.originalName)} <span style="color:#6b6560">(${escapeHtml(category)})</span></li>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="da"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#16382c;font-family:Georgia,serif;color:#1a1a18">
  <div style="max-width:640px;margin:0 auto">
    <p style="margin:0 0 8px;letter-spacing:.28em;text-transform:uppercase;font-size:11px;color:#d7c9a8;font-family:Arial,sans-serif">${escapeHtml(company)}</p>
    <h1 style="margin:0 0 8px;font-size:26px;color:#f4efe4">Dokumentation</h1>
    <p style="margin:0 0 24px;color:#e4d8c0;font-family:Arial,sans-serif;font-size:14px">${escapeHtml(input.caseNumber)} · ${escapeHtml(input.title)}</p>
    <div style="background:#f3eee4;border-radius:24px;padding:28px;font-family:Arial,sans-serif;font-size:14px;line-height:1.55">
      <p style="margin:0 0 12px">${escapeHtml(who)},</p>
      <p style="margin:0 0 12px">${escapeHtml(input.senderName)} har delt dokumentation fra sagen.</p>
      ${input.message ? `<p style="margin:0 0 16px;white-space:pre-wrap">${escapeHtml(input.message)}</p>` : ""}
      <p style="margin:0 0 8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#6b6560">Filer</p>
      <ul style="margin:0;padding-left:18px">${rows}</ul>
      ${
        input.shareUrl
          ? `<p style="margin:20px 0 0;text-align:center"><a href="${escapeHtml(input.shareUrl)}" style="display:inline-block;background:#b85c38;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px">Åbn dokumentation</a></p>`
          : ""
      }
    </div>
    <p style="margin:20px 0 0;text-align:center;color:#d7c9a8;font-size:12px;font-family:Arial,sans-serif">Sendt med Exempo</p>
  </div>
</body></html>`;

  return { subject, text, html };
}

export function documentShareEventNote(input: {
  documentNames: string[];
  toCustomer: boolean;
  toLeader: boolean;
  viaEmail: boolean;
  viaApp: boolean;
  shareUrl?: string;
  emailedTo?: string[];
}) {
  const targets = [
    input.toCustomer ? "kunden" : null,
    input.toLeader ? "projektlederen" : null,
  ].filter(Boolean);
  const channels = [
    input.viaEmail ? "e-mail" : null,
    input.viaApp ? "i appen" : null,
  ].filter(Boolean);
  const files = input.documentNames.join(", ");
  const lines = [
    `Dokumentation delt med ${targets.join(" og ") || "modtagere"} via ${channels.join(" + ") || "ukendt kanal"}.`,
    `Filer: ${files || "—"}.`,
  ];
  if (input.emailedTo?.length) lines.push(`Sendt til: ${input.emailedTo.join(", ")}.`);
  if (input.shareUrl) lines.push(`Kundelink: ${input.shareUrl}`);
  return lines.join(" ");
}
