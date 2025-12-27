// ⚠️ À PERSONNALISER AVANT MISE EN LIGNE
// Ces infos sont utilisées dans la page Facture + pages légales.

export const COMPANY = {
  name: "NIGHT VISION",
  legalForm: "(forme juridique)",
  addressLines: ["(adresse)", "(CP) (Ville)", "France"],
  email: "contact@nightvision.fr",
  phone: "(téléphone)",
  siret: "(SIRET)",
  rcs: "(RCS / RM)",
  vat: "(TVA intracom) ou 'TVA non applicable, art. 293 B du CGI'",
  website: "nightvision.fr",
};

export function formatAddress(lines) {
  return (Array.isArray(lines) ? lines : []).filter(Boolean).join("\n");
}
