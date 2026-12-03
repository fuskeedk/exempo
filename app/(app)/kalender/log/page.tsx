import Link from "next/link";
import { Flash } from "@/components/Flash";
import { Card, PageHeader, Select } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import {
  AUDIT_KINDS,
  AUDIT_KIND_LABELS,
  isAuditKind,
  parseAuditPayload,
} from "@/lib/audit-log";
import { formatDateTime } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export default async function CalendarAuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; besked?: string }>;
}) {
  await requireRole(["ADMIN", "PL"]);
  const { kind, besked } = await searchParams;
  const kindFilter = kind && isAuditKind(kind) ? kind : "";

  const entries = await prisma.auditLog.findMany({
    where: kindFilter ? { kind: kindFilter } : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <>
      <PageHeader
        kicker="Planlægning"
        title="Revisionslog"
        description="Hvem slettede en sag eller en booking, hvornår, og hvad der forsvandt — så det kan huskes eller genskabes."
      />
      <Flash message={besked} />
      <p className="mb-4 text-sm">
        <Link href="/kalender" className="font-medium text-pine-2 hover:underline">
          ← Tilbage til planlægning
        </Link>
      </p>
      <form className="mb-6 flex flex-wrap gap-3">
        <Select name="kind" defaultValue={kindFilter}>
          <option value="">Alle hændelser</option>
          {AUDIT_KINDS.map((item) => (
            <option key={item} value={item}>
              {AUDIT_KIND_LABELS[item]}
            </option>
          ))}
        </Select>
        <button className="rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold">
          Filtrér
        </button>
      </form>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-5 py-3">Tidspunkt</th>
              <th className="px-5 py-3">Type</th>
              <th className="px-5 py-3">Hvem</th>
              <th className="px-5 py-3">Hvad</th>
              <th className="px-5 py-3">Snapshot</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const payload = parseAuditPayload(entry.payloadJson);
              const pretty = payload ? JSON.stringify(payload, null, 2) : entry.payloadJson;
              return (
                <tr key={entry.id} className="border-t border-line align-top">
                  <td className="px-5 py-3 whitespace-nowrap">{formatDateTime(entry.createdAt)}</td>
                  <td className="px-5 py-3">
                    <span className="tone-stone inline-flex rounded-full px-2.5 py-1 text-xs font-semibold">
                      {isAuditKind(entry.kind) ? AUDIT_KIND_LABELS[entry.kind] : entry.kind}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <p className="font-medium">{entry.actorName || "—"}</p>
                    <p className="text-muted">{entry.actorEmail || entry.actorUserId || ""}</p>
                    {entry.targetName ? (
                      <p className="mt-1 text-xs text-muted">Påvirket: {entry.targetName}</p>
                    ) : null}
                  </td>
                  <td className="px-5 py-3">
                    <p>{entry.summary}</p>
                    {entry.caseNumber ? (
                      <p className="mt-1 text-xs text-muted">Sag {entry.caseNumber}</p>
                    ) : null}
                  </td>
                  <td className="px-5 py-3">
                    <details>
                      <summary className="cursor-pointer text-pine-2 hover:underline">Se data</summary>
                      <pre className="mt-2 max-h-64 max-w-xl overflow-auto rounded-xl bg-[#f6f1e8] p-3 text-[11px] leading-relaxed">
                        {pretty}
                      </pre>
                    </details>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {entries.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted">Ingen sletninger er logget endnu.</p>
        ) : null}
      </Card>
    </>
  );
}
