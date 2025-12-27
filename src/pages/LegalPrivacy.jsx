import React from "react";
import LegalShell from "./LegalShell.jsx";
import { COMPANY } from "../lib/company.js";

export default function LegalPrivacy() {
  return (
    <LegalShell title="Politique de confidentialité">
      <p>
        Cette page décrit comment {COMPANY.name} traite les données personnelles collectées via le site.
        <strong> À adapter</strong> selon ton usage réel (tracking, newsletter, etc.).
      </p>

      <h2 className="text-lg font-semibold text-white">Données collectées</h2>
      <p>
        • Données de commande : nom, email, téléphone, adresse, contenu du panier.
        <br />
        • Messages envoyés via le formulaire de contact.
      </p>

      <h2 className="text-lg font-semibold text-white">Finalités</h2>
      <p>
        Traitement des commandes, suivi client, gestion administrative, amélioration du service.
      </p>

      <h2 className="text-lg font-semibold text-white">Base légale</h2>
      <p>
        Exécution du contrat (commande) et intérêt légitime (sécurité, prévention fraude). À compléter si nécessaire.
      </p>

      <h2 className="text-lg font-semibold text-white">Durée de conservation</h2>
      <p>
        À définir (ex : données de commande conservées le temps nécessaire aux obligations légales et comptables).
      </p>

      <h2 className="text-lg font-semibold text-white">Vos droits</h2>
      <p>
        Accès, rectification, suppression, opposition, limitation, portabilité. Pour exercer tes droits : {COMPANY.email}.
      </p>

      <h2 className="text-lg font-semibold text-white">Cookies</h2>
      <p>
        Le site peut utiliser des cookies techniques (panier, session). Si tu ajoutes de l’analytics, il faudra une bannière.
      </p>
    </LegalShell>
  );
}
