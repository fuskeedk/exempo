export const AUDIT_KINDS = [
  "CASE_DELETED",
  "CALENDAR_BOOKING_DELETED",
  "CASE_SCHEDULE_CLEARED",
] as const;

export type AuditKind = (typeof AUDIT_KINDS)[number];

export const AUDIT_KIND_LABELS: Record<AuditKind, string> = {
  CASE_DELETED: "Sag slettet",
  CALENDAR_BOOKING_DELETED: "Kalenderbooking slettet",
  CASE_SCHEDULE_CLEARED: "Planlagt tid fjernet",
};

export function isAuditKind(value: string): value is AuditKind {
  return (AUDIT_KINDS as readonly string[]).includes(value);
}

export type AuditActor = {
  id: string;
  name: string;
  email: string;
};

export function stringifyAuditPayload(payload: unknown): string {
  try {
    return JSON.stringify(payload ?? {});
  } catch {
    return "{}";
  }
}

export function parseAuditPayload<T = Record<string, unknown>>(raw: string): T | null {
  try {
    return JSON.parse(raw || "{}") as T;
  } catch {
    return null;
  }
}

export function caseDeleteSummary(input: {
  caseNumber: string;
  title: string;
  customerName: string;
}) {
  return `Slettede sag ${input.caseNumber} · ${input.title} · ${input.customerName}`;
}

export function bookingDeleteSummary(input: {
  workerName: string;
  startLabel: string;
  endLabel: string;
  caseNumber?: string;
  kindLabel?: string;
}) {
  const target = input.caseNumber
    ? `sag ${input.caseNumber}`
    : input.kindLabel || "aktivitet";
  return `Slettede booking for ${input.workerName}: ${target} (${input.startLabel}–${input.endLabel})`;
}

export function scheduleClearSummary(input: { caseNumber: string; workerName?: string }) {
  const who = input.workerName ? ` for ${input.workerName}` : "";
  return `Fjernede planlagt tid${who} på sag ${input.caseNumber}`;
}
