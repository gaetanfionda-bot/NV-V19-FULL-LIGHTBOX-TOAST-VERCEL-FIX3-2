import React from "react";
import LegalShell from "./LegalShell.jsx";
import { COMPANY } from "../lib/company.js";

export default function LegalMentions() {
  return (
    <LegalShell title="Mentions légales">
      <h2 className="text-lg font-semibold text-white">Éditeur du site</h2>
      <p>
        {COMPANY.name} {COMPANY.legalForm ? <span>— {COMPANY.legalForm}</span> : null}
        <br />
        {COMPANY.addressLines?.join(" • ")}
        <br />
        Email : {COMPANY.email}
        {COMPANY.phone ? <><br />Téléphone : {COMPANY.phone}</> : null}
        {COMPANY.siret ? <><br />SIRET : {COMPANY.siret}</> : null}
        {COMPANY.rcs ? <><br />Immatriculation : {COMPANY.rcs}</> : null}
        {COMPANY.vat ? <><br />TVA : {COMPANY.vat}</> : null}
      </p>

      <h2 className="text-lg font-semibold text-white">Hébergement</h2>
      <p>
        Site hébergé par Netlify (à compléter : raison sociale / adresse si tu veux être exhaustif).
      </p>

      <h2 className="text-lg font-semibold text-white">Propriété intellectuelle</h2>
      <p>
        Les contenus (textes, visuels, logo) sont protégés. Toute reproduction non autorisée est interdite.
      </p>

      <h2 className="text-lg font-semibold text-white">Contact</h2>
      <p>Pour toute question, écris à {COMPANY.email}.</p>
    </LegalShell>
  );
}
