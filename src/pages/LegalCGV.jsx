import React from "react";
import { Link } from "react-router-dom";
import LegalShell from "./LegalShell.jsx";
import { COMPANY } from "../lib/company.js";

export default function LegalCGV() {
  return (
    <LegalShell title="Conditions Générales de Vente (CGV)">
      <p>
        <strong>⚠️ Modèle à personnaliser :</strong> ces CGV sont une base. Avant mise en ligne, fais-les relire/adapter
        (activité, livraisons, retours, TVA, B2B/B2C, etc.).
      </p>

      <h2 className="text-lg font-semibold text-white">1. Identité du vendeur</h2>
      <p>
        {COMPANY.name} {COMPANY.legalForm ? <span>— {COMPANY.legalForm}</span> : null}
        <br />
        {COMPANY.addressLines?.join(" • ")}
        <br />
        Email : {COMPANY.email}
      </p>

      <h2 className="text-lg font-semibold text-white">2. Produits</h2>
      <p>
        Les produits présentés (lunettes / accessoires) sont décrits et présentés avec la plus grande exactitude possible.
        Les photos sont non contractuelles.
      </p>

      <h2 className="text-lg font-semibold text-white">3. Prix</h2>
      <p>
        Les prix sont indiqués en euros. Les frais de livraison sont indiqués avant validation de la commande.
        ({" "}
        <em>Règle actuelle :</em> 2,90 € — offerts dès 3 articles.)
      </p>

      <h2 className="text-lg font-semibold text-white">4. Commande</h2>
      <p>
        Le client valide sa commande après vérification du panier et acceptation des CGV. Une confirmation de commande est
        affichée à l’écran.
      </p>

      <h2 className="text-lg font-semibold text-white">5. Paiement</h2>
      <p>
        <strong>À préciser :</strong> mode de paiement (CB/Stripe, virement, etc.). Sur la version actuelle, le checkout est
        en mode <em>démo</em> (pas de paiement en ligne).
      </p>

      <h2 className="text-lg font-semibold text-white">6. Livraison</h2>
      <p>
        Les modalités et délais de livraison sont à préciser (transporteur, zones desservies, suivi, etc.).
      </p>

      <h2 className="text-lg font-semibold text-white">7. Droit de rétractation / retours</h2>
      <p>
        <strong>À préciser :</strong> conditions de retour, exceptions (produits ouverts, hygiène, etc.), délais, procédure.
      </p>

      <h2 className="text-lg font-semibold text-white">8. Garanties</h2>
      <p>
        Le client bénéficie des garanties légales (conformité / vices cachés) selon la réglementation applicable.
      </p>

      <h2 className="text-lg font-semibold text-white">9. Données personnelles</h2>
      <p>
        Voir la page <Link className="underline" to="/confidentialite">Politique de confidentialité</Link>.
      </p>

      <h2 className="text-lg font-semibold text-white">10. Litiges</h2>
      <p>
        Droit applicable et juridiction compétente : <strong>à compléter</strong> (B2B/B2C, pays, etc.).
      </p>
    </LegalShell>
  );
}
