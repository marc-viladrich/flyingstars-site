export {FOUNDERS} from '../content/people.mjs';
export {contact as CONTACT} from '../content/contact.mjs';
// Einheitliche Porträtbreite für Faces.astro und ContactDetails.astro: auf /kontakt/ erscheinen dieselben drei Gesichter
// in beiden Sections und laden so exakt eine Datei je Person (240 px deckt 157 CSS-px in ContactDetails bis 1,53× ab).
export const FOUNDER_PORTRAIT_WIDTH = 240;
