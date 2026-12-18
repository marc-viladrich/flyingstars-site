// The one place that names record types in the editor: [singular, icon, plural, media collection (optional, defaults to the kind itself)].
// Shared by the editor chrome (labels, icons, "Inhalte verwalten") and the server (media collections).
// Order is the order in which content types are offered (Kunden, Team, Show-Pakete, Blog, Projekte, FAQ, …).
export const recordKinds = {
  "customer/": ["Kunde", "building-2", "Kunden"],
  "press/": ["Pressemedium", "newspaper", "Pressemedien"],
  "shared-list/": ["Gemeinsame Liste", "list-ordered", "Gemeinsame Listen"],
  "client/": ["Kunde", "building-2", "Kunden"],
  "person/": ["Person", "user", "Personen"],
  "team/": ["Teammitglied", "user", "Team"],
  "extra/": ["Paket-Upgrade", "package", "Paket-Upgrades"],
  "package/": ["Show-Paket", "package", "Show-Pakete"],
  "post/": ["Blogartikel", "newspaper", "Blog"],
  "project/": ["Projekt", "folder-open", "Projekte"],
  "faq/": ["FAQ", "circle-help", "FAQ"],
  "page/": ["Seite", "file-text", "Seiten"],
  "screen/": ["Seite", "panel-top", "Systemseiten", "page/"],
  "site/": ["Website-Daten", "mail", "Website-Daten"],
  "media/": ["Medium", "image", "Medien"],
  "translation/": ["Sprachfassung", "languages", "Sprachfassungen"],
};
const fallback = ["Inhalt", "file-text", "Inhalte"];
export const kindOf = (id) => recordKinds[String(id).split("/")[0] + "/"] || fallback;
export const kindPlural = (prefix) => (recordKinds[prefix] || fallback)[2];

// Server und Browser sperren das Löschen anhand derselben direkten Verwendungen.
// Geerbte Einträge gehören der gemeinsamen Liste, abweichende Auswahlen der Seite.
function logoReferences(records, target, collection, field) {
  const slug = target.address?.id ?? target.id.split('/').at(-1);
  const uses = ids => Array.isArray(ids) && ids.includes(slug);
  return records.filter(record => {
    const kind = record.type ?? record.id.split('/')[0];
    if (kind === 'shared-list') return record.data?.itemCollection === collection && uses(record.data.items);
    return kind === 'page' && record.data?.sections?.some(section => section.type === 'logoBar' &&
      (uses(section[field]?.override) || (collection === 'customers' && uses(section.customers))));
  }).map(record => record.id);
}
export const customerReferences = (records, target) => logoReferences(records, target, 'customers', 'customerList');
export const pressReferences = (records, target) => logoReferences(records, target, 'press', 'pressList');
