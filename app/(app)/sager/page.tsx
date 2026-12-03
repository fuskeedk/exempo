import Link from "next/link";
import { Flash } from "@/components/Flash";
import { CoverageBadge, PriorityBadge, StatusBadge } from "@/components/StatusBadge";
import { Card, PageHeader, Select } from "@/components/ui";
import { canManageOffice, canSeeCaseCoverage, requireSession } from "@/lib/auth";
import {
  CASE_PRIORITIES,
  CASE_PRIORITY_LABELS,
  CASE_PRIORITY_RANK,
  CASE_TRADES,
  TRADE_LABELS,
  isCasePriority,
} from "@/lib/catalog";
import { caseEconomics } from "@/lib/coverage";
import { CASE_STATES, STATE_LABELS, isCaseState } from "@/lib/fsm";
import { prisma } from "@/lib/prisma";

export default async function CasesPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; prioritet?: string; q?: string; besked?: string }>;
}) {
  const user = await requireSession();
  const { state, prioritet, q, besked } = await searchParams;
  const office = canManageOffice(user.role);
  const priorityFilter = prioritet && isCasePriority(prioritet) ? prioritet : "";

  const cases = await prisma.case.findMany({
    where: {
      AND: [
        office ? {} : { assignedToId: user.id },
        state && isCaseState(state) ? { state } : {},
        priorityFilter ? { priority: priorityFilter } : {},
        q
          ? {
              OR: [
                { title: { contains: q } },
                { caseNumber: { contains: q } },
                { customerName: { contains: q } },
                { claimNumber: { contains: q } },
              ],
            }
          : {},
      ],
    },
    include: {
      assignedTo: true,
      invoices: { include: { lines: true } },
      timeEntries: true,
      materials: true,
    },
    orderBy: [{ updatedAt: "desc" }],
  });

  const ranked = [...cases].sort((a, b) => {
    const aRank = isCasePriority(a.priority) ? CASE_PRIORITY_RANK[a.priority] : 99;
    const bRank = isCasePriority(b.priority) ? CASE_PRIORITY_RANK[b.priority] : 99;
    if (aRank !== bRank) return aRank - bRank;
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });

  return (
    <>
      <PageHeader
        kicker="Sager"
        title="Alle sager"
        description="Opret, filtrér og følg sager gennem FSM-statusserne."
        tour="tour-page"
      />
      <Flash message={besked} />
      <form className="mb-6 flex flex-wrap gap-3">
        <input
          name="q"
          defaultValue={q}
          placeholder="Søg på sag, kunde eller skadenr."
          className="w-full max-w-sm rounded-xl border border-line bg-white px-3 py-2.5"
        />
        <Select name="state" defaultValue={state ?? ""}>
          <option value="">Alle statusser</option>
          {CASE_STATES.map((item) => (
            <option key={item} value={item}>
              {STATE_LABELS[item]}
            </option>
          ))}
        </Select>
        <Select name="prioritet" defaultValue={priorityFilter}>
          <option value="">Alle prioriteter</option>
          {CASE_PRIORITIES.map((item) => (
            <option key={item} value={item}>
              {CASE_PRIORITY_LABELS[item]}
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
              <th className="px-5 py-3">Sag</th>
              <th className="px-5 py-3">Kunde / sted</th>
              <th className="px-5 py-3">Medarbejder</th>
              <th className="px-5 py-3">Prioritet</th>
              <th className="px-5 py-3">Status</th>
              {office ? <th className="px-5 py-3">DG</th> : null}
            </tr>
          </thead>
          <tbody>
            {ranked.map((sag) => {
              const economics = caseEconomics(sag);
              return (
                <tr key={sag.id} className="border-t border-line">
                  <td className="px-5 py-3">
                    <Link href={`/sager/${sag.id}`} className="font-medium hover:underline">
                      {sag.caseNumber}
                      <span className="block text-muted font-normal">{sag.title}</span>
                    </Link>
                  </td>
                  <td className="px-5 py-3">
                    {sag.customerName}
                    <p className="text-muted">
                      {sag.customerAddress}, {sag.customerCity}
                    </p>
                  </td>
                  <td className="px-5 py-3">{sag.assignedTo?.name ?? "—"}</td>
                  <td className="px-5 py-3">
                    <PriorityBadge priority={sag.priority} />
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge state={sag.state} />
                  </td>
                  {office ? (
                    <td className="px-5 py-3">
                      {canSeeCaseCoverage(user, sag.projectLeaderId) ? (
                        <CoverageBadge value={economics.coverage} />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
        {ranked.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted">Ingen sager matcher filteret.</p>
        ) : null}
      </Card>
      <p className="mt-3 text-xs text-muted">
        Fag: {CASE_TRADES.map((trade) => TRADE_LABELS[trade]).join(" · ")}
      </p>
    </>
  );
}
