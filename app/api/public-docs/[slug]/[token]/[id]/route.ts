import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { defaultTenantSlug, getTenant } from "@/lib/platform";
import { enterTenant, tenantPrisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; token: string; id: string }> },
) {
  const { slug, token, id } = await context.params;
  const clean = slug.trim().toLowerCase();
  if (clean !== defaultTenantSlug() && !getTenant(clean)) {
    return NextResponse.json({ error: "Filen findes ikke." }, { status: 404 });
  }
  enterTenant(clean);
  const db = tenantPrisma(clean);

  const share = await db.documentShare.findUnique({
    where: { token },
    include: {
      items: {
        where: { documentId: id },
        include: { document: true },
      },
    },
  });
  const document = share?.items[0]?.document;
  if (!share || !document) {
    return NextResponse.json({ error: "Filen findes ikke." }, { status: 404 });
  }
  if (!share.toCustomer && !share.viaApp && !share.viaEmail) {
    return NextResponse.json({ error: "Filen findes ikke." }, { status: 404 });
  }

  const filePath = path.join(process.cwd(), "uploads", document.filename);
  try {
    const data = await readFile(filePath);
    return new NextResponse(data, {
      headers: {
        "Content-Type": document.mimeType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(document.originalName)}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "Filen kunne ikke læses." }, { status: 404 });
  }
}
