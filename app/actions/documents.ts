"use server";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canManageOffice, requireSession } from "@/lib/auth";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/catalog";
import {
  buildDocumentShareEmail,
  customerDocumentSharePath,
  documentShareEventNote,
  documentShareRecipients,
  newDocumentShareToken,
  parseDocumentIds,
} from "@/lib/document-share";
import { mailAccountFor, sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

const UPLOAD_DIR = path.join(process.cwd(), "uploads");

function bounce(caseId: string, message: string, error = false): never {
  const key = error ? "fejl" : "besked";
  redirect(`/sager/${caseId}?${key}=${encodeURIComponent(message)}#dokumentation`);
}

export async function uploadDocumentAction(formData: FormData) {
  const user = await requireSession();
  const caseId = String(formData.get("caseId") ?? "");
  const categoryRaw = String(formData.get("category") ?? "ANDET");
  const category: DocumentCategory = DOCUMENT_CATEGORIES.includes(
    categoryRaw as DocumentCategory,
  )
    ? (categoryRaw as DocumentCategory)
    : "ANDET";
  const extraWorkId = String(formData.get("extraWorkId") ?? "").trim();
  const signerName = String(formData.get("signerName") ?? "").trim();
  const back = caseId ? `/sager/${caseId}` : "/min-dag";
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect(`${back}?besked=${encodeURIComponent("Vælg en fil.")}`);
  }
  if (file.size > 15 * 1024 * 1024) {
    redirect(`${back}?besked=${encodeURIComponent("Filen må højst være 15 MB.")}`);
  }
  await mkdir(UPLOAD_DIR, { recursive: true });
  const ext = path.extname(file.name).slice(0, 12) || (file.type.includes("png") ? ".png" : "");
  const filename = `${randomUUID()}${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_DIR, filename), buffer);

  await prisma.document.create({
    data: {
      caseId,
      filename,
      originalName: signerName ? `Underskrift ${signerName}.png` : file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      category,
      uploadedById: user.id,
    },
  });

  if (extraWorkId && signerName) {
    const extra = await prisma.extraWork.findFirst({ where: { id: extraWorkId, caseId } });
    if (extra) {
      await prisma.extraWork.update({
        where: { id: extraWorkId },
        data: { status: "GODKENDT", signedName: signerName, signedAt: new Date() },
      });
    }
  }

  revalidatePath(`/sager/${caseId}`);
  revalidatePath("/min-dag");
}

export async function sendCaseDocumentsAction(formData: FormData) {
  const user = await requireSession();
  const caseId = String(formData.get("caseId") ?? "").trim();
  if (!caseId) redirect("/sager");

  const documentIds = parseDocumentIds(formData.getAll("documentIds"));
  const toCustomer = formData.get("toCustomer") === "1";
  const toLeader = formData.get("toLeader") === "1";
  const viaEmail = formData.get("viaEmail") === "1";
  const viaApp = formData.get("viaApp") === "1";
  const message = String(formData.get("message") ?? "").trim().slice(0, 2000);

  if (documentIds.length === 0) bounce(caseId, "Vælg mindst ét dokument.", true);
  if (!toCustomer && !toLeader) bounce(caseId, "Vælg kunde og/eller projektleder.", true);
  if (!viaEmail && !viaApp) bounce(caseId, "Vælg e-mail og/eller i appen.", true);

  const sag = await prisma.case.findUnique({
    where: { id: caseId },
    include: {
      projectLeader: true,
      documents: { where: { id: { in: documentIds } } },
    },
  });
  if (!sag) bounce(caseId, "Sagen findes ikke.", true);
  if (!canManageOffice(user.role) && sag.assignedToId !== user.id) {
    bounce(caseId, "Du har ikke adgang til at sende dokumentation på denne sag.", true);
  }
  if (sag.documents.length === 0) bounce(caseId, "De valgte dokumenter findes ikke på sagen.", true);

  if (viaEmail) {
    const recipients = documentShareRecipients({
      toCustomer,
      toLeader,
      customerEmail: sag.customerEmail,
      leaderEmail: sag.projectLeader?.email ?? "",
    });
    if (toCustomer && !recipients.some((row) => row.kind === "customer")) {
      bounce(caseId, "Kunden mangler en gyldig e-mail.", true);
    }
    if (toLeader && !recipients.some((row) => row.kind === "leader")) {
      bounce(caseId, "Projektlederen mangler en gyldig e-mail.", true);
    }
    const profile = await mailAccountFor("GENEREL");
    if (!profile) {
      redirect(
        `/indstillinger?besked=${encodeURIComponent("Tilføj en mailkonto med SMTP under Indstillinger, før I kan sende dokumentation.")}`,
      );
    }
  }

  const token = newDocumentShareToken();
  const share = await prisma.documentShare.create({
    data: {
      caseId,
      token,
      message,
      toCustomer,
      toLeader,
      viaEmail,
      viaApp,
      createdById: user.id,
      items: {
        create: sag.documents.map((doc) => ({ documentId: doc.id })),
      },
    },
  });

  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") || headerStore.get("host") || "localhost:3000";
  const proto = headerStore.get("x-forwarded-proto") || "https";
  const shareUrl = `${proto}://${host}${customerDocumentSharePath(user.tenantSlug, share.token)}`;
  const settings = await getSettings();
  const emailedTo: string[] = [];

  if (viaEmail) {
    const profile = await mailAccountFor("GENEREL");
    if (!profile) bounce(caseId, "Mailkonto mangler.", true);
    const recipients = documentShareRecipients({
      toCustomer,
      toLeader,
      customerEmail: sag.customerEmail,
      leaderEmail: sag.projectLeader?.email ?? "",
    });
    const attachments = await Promise.all(
      sag.documents.map(async (doc) => ({
        filename: doc.originalName,
        content: await readFile(path.join(UPLOAD_DIR, doc.filename)),
        contentType: doc.mimeType,
      })),
    );

    for (const recipient of recipients) {
      const mail = buildDocumentShareEmail({
        caseNumber: sag.caseNumber,
        title: sag.title,
        customerName: sag.customerName,
        recipientName:
          recipient.kind === "customer" ? sag.customerName : sag.projectLeader?.name || "projektleder",
        companyName: settings.company_name,
        companyEmail: settings.company_email || profile.fromEmail,
        senderName: user.name,
        message,
        documents: sag.documents,
        shareUrl: viaApp || recipient.kind === "customer" ? shareUrl : undefined,
        recipientKind: recipient.kind,
      });
      try {
        await sendMail({
          profile,
          to: recipient.email,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          attachments,
        });
        emailedTo.push(recipient.email);
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Ukendt fejl";
        bounce(caseId, `Dokumentationen kunne ikke sendes: ${reason}`, true);
      }
    }

    if (emailedTo.length) {
      await prisma.documentShare.update({
        where: { id: share.id },
        data: { emailedTo: emailedTo.join(", ") },
      });
    }
  }

  await prisma.caseEvent.create({
    data: {
      caseId,
      fromState: sag.state,
      toState: sag.state,
      note: documentShareEventNote({
        documentNames: sag.documents.map((doc) => doc.originalName),
        toCustomer,
        toLeader,
        viaEmail,
        viaApp,
        shareUrl: viaApp || toCustomer ? shareUrl : undefined,
        emailedTo,
      }),
      userId: user.id,
    },
  });

  revalidatePath(`/sager/${caseId}`);
  revalidatePath("/sager");
  const parts = [
    viaEmail && emailedTo.length ? `e-mail til ${emailedTo.join(", ")}` : null,
    viaApp ? "i appen / kundelink" : null,
  ].filter(Boolean);
  bounce(caseId, `Dokumentation sendt (${parts.join(" · ")}).`);
}
