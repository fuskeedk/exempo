import { notFound } from "next/navigation";
import { Flash } from "@/components/Flash";
import { publicDocumentFilePath } from "@/lib/document-share";
import { companyLogoSrc } from "@/lib/logo";
import { defaultTenantSlug, getTenant } from "@/lib/platform";
import { enterTenant, tenantPrisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { DOCUMENT_LABELS } from "@/lib/catalog";

export default async function CustomerDocumentSharePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; token: string }>;
  searchParams: Promise<{ besked?: string }>;
}) {
  const { slug, token } = await params;
  const { besked } = await searchParams;
  const clean = slug.trim().toLowerCase();
  if (clean !== defaultTenantSlug() && !getTenant(clean)) notFound();
  enterTenant(clean);
  const db = tenantPrisma(clean);

  const [share, settings] = await Promise.all([
    db.documentShare.findUnique({
      where: { token },
      include: {
        case: { select: { caseNumber: true, title: true, customerName: true } },
        createdBy: { select: { name: true } },
        items: {
          include: {
            document: true,
          },
        },
      },
    }),
    getSettings(),
  ]);
  if (!share || (!share.toCustomer && !share.viaApp && !share.viaEmail)) notFound();

  const company = settings.company_name || "Exempo";
  const logo = companyLogoSrc(clean, settings.company_logo);

  return (
    <div className="min-h-screen bg-pine px-5 py-10">
      <div className="mx-auto max-w-2xl">
        <Flash message={besked} />
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt={company} className="mb-4 h-12 max-w-[180px] object-contain" />
        ) : null}
        <p className="text-[11px] uppercase tracking-[0.28em] text-[#d7c9a8]">{company}</p>
        <h1 className="mt-2 font-serif text-3xl text-[#f4efe4]">Dokumentation</h1>
        <p className="mt-2 text-sm text-[#e4d8c0]">
          {share.case.caseNumber} · {share.case.title}
        </p>
        <div className="mt-6 rounded-3xl bg-[#f3eee4] p-7">
          <p className="text-sm text-[#3f3c38]">
            Delt med {share.case.customerName}
            {share.createdBy?.name ? ` af ${share.createdBy.name}` : ""}.
          </p>
          {share.message ? (
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#1a1a18]">{share.message}</p>
          ) : null}
          <ul className="mt-5 divide-y divide-[#e6dfd2]">
            {share.items.map(({ document: doc }) => (
              <li key={doc.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <a
                    className="font-semibold text-pine underline-offset-2 hover:underline"
                    href={publicDocumentFilePath(clean, share.token, doc.id)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {doc.originalName}
                  </a>
                  <p className="text-muted">
                    {DOCUMENT_LABELS[doc.category as keyof typeof DOCUMENT_LABELS] ?? doc.category}
                  </p>
                </div>
                {doc.mimeType.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={publicDocumentFilePath(clean, share.token, doc.id)}
                    alt=""
                    className="h-14 w-14 rounded-lg object-contain bg-white"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-5 text-center text-xs text-[#d7c9a8]">Sendt med Exempo</p>
      </div>
    </div>
  );
}
