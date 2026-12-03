"use client";

import { useState } from "react";
import { updateCaseAction } from "@/app/actions/cases";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
import { SubmitButton } from "@/components/SubmitButton";
import {
  CASE_TRADES,
  PRICING_MODES,
  PRICING_MODE_LABELS,
  TRADE_LABELS,
  isTrade,
} from "@/lib/catalog";
import { formatKr, oreToKrInput } from "@/lib/money";

export type StamdataCase = {
  id: string;
  title: string;
  description: string;
  customerName: string;
  customerAddress: string;
  customerPostal: string;
  customerCity: string;
  customerPhone: string;
  customerEmail: string;
  insuranceCompany: string;
  claimNumber: string;
  trade: string;
  pricingMode: string;
  estimatedRevenue: number;
  estimatedCost: number;
};

export function StamdataForm({ sag }: { sag: StamdataCase }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const tradeLabel = isTrade(sag.trade) ? TRADE_LABELS[sag.trade] : sag.trade;
  const pricingLabel =
    sag.pricingMode in PRICING_MODE_LABELS
      ? PRICING_MODE_LABELS[sag.pricingMode as keyof typeof PRICING_MODE_LABELS]
      : sag.pricingMode;

  if (!editing) {
    return (
      <div className="wo-stamdata">
        <div className="wo-stamdata-toolbar">
          <p className="wo-hint">Stamdata er skrivebeskyttet, indtil du trykker Rediger.</p>
          <button type="button" className="wo-edit-btn is-visible" onClick={() => setEditing(true)}>
            Rediger
          </button>
        </div>
        <dl className="wo-dl">
          <div>
            <dt>Titel</dt>
            <dd>{sag.title}</dd>
          </div>
          <div>
            <dt>Kunde</dt>
            <dd>{sag.customerName}</dd>
          </div>
          <div>
            <dt>Adresse</dt>
            <dd>
              {sag.customerAddress}
              {sag.customerPostal || sag.customerCity
                ? `, ${[sag.customerPostal, sag.customerCity].filter(Boolean).join(" ")}`
                : ""}
            </dd>
          </div>
          <div>
            <dt>Telefon</dt>
            <dd>{sag.customerPhone || "—"}</dd>
          </div>
          <div>
            <dt>E-mail</dt>
            <dd>{sag.customerEmail || "—"}</dd>
          </div>
          <div>
            <dt>Forsikring</dt>
            <dd>{sag.insuranceCompany || "—"}</dd>
          </div>
          <div>
            <dt>Skadenr.</dt>
            <dd>{sag.claimNumber || "—"}</dd>
          </div>
          <div>
            <dt>Fag</dt>
            <dd>{tradeLabel}</dd>
          </div>
          <div>
            <dt>Prisform</dt>
            <dd>{pricingLabel}</dd>
          </div>
          <div>
            <dt>{sag.pricingMode === "FAST_PRIS" ? "Aftalt beløb" : "Estimeret omsætning"}</dt>
            <dd>{formatKr(sag.estimatedRevenue)}</dd>
          </div>
          <div>
            <dt>Estimeret omkostning</dt>
            <dd>{formatKr(sag.estimatedCost)}</dd>
          </div>
          <div>
            <dt>Beskrivelse</dt>
            <dd className="whitespace-pre-wrap">{sag.description || "—"}</dd>
          </div>
        </dl>
      </div>
    );
  }

  return (
    <form
      className="wo-edit-form wo-stamdata-form"
      action={async (formData) => {
        setError("");
        try {
          await updateCaseAction(formData);
          setEditing(false);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Kunne ikke gemme.");
        }
      }}
    >
      <input type="hidden" name="caseId" value={sag.id} />
      <label>
        Titel
        <input name="title" defaultValue={sag.title} required />
      </label>
      <label>
        Kunde
        <input name="customerName" defaultValue={sag.customerName} required />
      </label>
      <div className="wo-span">
        <AddressAutocomplete
          variant="wo"
          streetName="customerAddress"
          postalName="customerPostal"
          cityName="customerCity"
          streetRequired
          defaultStreet={sag.customerAddress}
          defaultPostal={sag.customerPostal}
          defaultCity={sag.customerCity}
        />
      </div>
      <label>
        Telefon
        <input name="customerPhone" type="tel" inputMode="tel" defaultValue={sag.customerPhone} />
      </label>
      <label>
        E-mail
        <input name="customerEmail" type="email" defaultValue={sag.customerEmail} />
      </label>
      <label>
        Forsikring
        <input name="insuranceCompany" defaultValue={sag.insuranceCompany} />
      </label>
      <label>
        Skadenr.
        <input name="claimNumber" defaultValue={sag.claimNumber} />
      </label>
      <label>
        Fag
        <select name="trade" defaultValue={sag.trade}>
          {CASE_TRADES.map((trade) => (
            <option key={trade} value={trade}>
              {TRADE_LABELS[trade]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Prisform
        <select name="pricingMode" defaultValue={sag.pricingMode}>
          {PRICING_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {PRICING_MODE_LABELS[mode]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {sag.pricingMode === "FAST_PRIS" ? "Aftalt beløb, kr." : "Estimeret omsætning, kr."}
        <input name="estimatedRevenue" inputMode="decimal" defaultValue={oreToKrInput(sag.estimatedRevenue)} />
      </label>
      <label>
        Estimeret omkostning, kr.
        <input name="estimatedCost" inputMode="decimal" defaultValue={oreToKrInput(sag.estimatedCost)} />
      </label>
      <label className="wo-span">
        Beskrivelse
        <textarea name="description" rows={3} defaultValue={sag.description} />
      </label>
      {error ? <p className="wo-edit-error">{error}</p> : null}
      <div className="wo-edit-actions">
        <SubmitButton>Gem stamdata</SubmitButton>
        <button type="button" className="wo-edit-cancel" onClick={() => setEditing(false)}>
          Annuller
        </button>
      </div>
    </form>
  );
}
