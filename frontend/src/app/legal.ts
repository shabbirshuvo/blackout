// Legal notice and privacy policy. Who runs the website comes from the server, so that no name or address is in the code.
import type { Lang } from './texts.ts'

export interface Imprint { name: string; address: string[]; email: string; hosting: string }

/** The server sends the details turned around and encoded, so that simple collectors of addresses find nothing. */
export function reveal(hidden: string | null | undefined): Imprint | null {
  if (!hidden) return null
  try {
    const text = new TextDecoder().decode(Uint8Array.from(atob(hidden), (c) => c.charCodeAt(0)))
    return JSON.parse([...text].reverse().join('')) as Imprint
  } catch { return null }
}

export const PAGES = { notice: '#impressum', privacy: '#datenschutz' } as const
type Section = [title: string, ...paragraphs: (string | string[])[]]

const de = {
  notice: 'Impressum', privacy: 'Datenschutz', back: 'Zurück zur Startseite',
  missing: 'Die Angaben zum Betreiber fehlen. Entweder besteht gerade keine Verbindung, oder der Betreiber hat sie noch nicht eingetragen.',
  by: 'Angaben gemäß § 5 DDG', contact: 'Kontakt', mail: 'E-Mail',
  noticeSections: [
    ['Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV', 'Die oben genannte Person, Anschrift wie oben.'],
    ['Über Blackout', 'Blackout ist ein kostenloses Werkzeug, das persönliche Daten in PDF-Dateien schwärzt. Es wird privat betrieben. Der Quelltext steht unter der MIT-Lizenz.',
      'Blackout findet nicht alles. Bitte prüfen Sie jede Datei, bevor Sie sie weitergeben. Das Ergebnis ist nicht automatisch anonym im Sinne des Gesetzes.'],
    ['Verbraucherstreitbeilegung', 'Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.'],
  ] as Section[],
  privacyTitle: 'Datenschutzerklärung', updated: 'Stand: 30. Dezember 2026', responsible: '1. Verantwortlicher',
  privacySections: (hosting: string): Section[] => [
    ['2. Ihre Dokumente', 'Ihre PDF-Dateien werden nur in Ihrem Browser geöffnet, durchsucht und geschwärzt. Weder die Datei noch ihr Name, ihr Text oder die gefundenen Stellen werden an uns gesendet. Wir können sie nicht sehen. Wenn Sie das Dokument oder die Seite schließen, ist es aus dem Speicher gelöscht.',
      'Es gibt keine Werbung, kein Tracking und keine Dienste anderer Anbieter auf dieser Website. Schriften und Programme kommen von dieser Website selbst.'],
    ['3. Aufruf der Website', `Die Website läuft auf einem Server${hosting ? `, der bei ${hosting} gemietet ist. Der Anbieter arbeitet als Auftragsverarbeiter (Art. 28 DSGVO)` : ''}. Beim Aufruf verarbeitet der Server technisch Ihre IP-Adresse, den Zeitpunkt, die aufgerufene Adresse und die Kennung Ihres Browsers, um die Seite auszuliefern. Ein Protokoll der Zugriffe führen wir nicht.`,
      'Bei Anmeldung, Registrierung und Zählung merkt sich der Server Ihre IP-Adresse kurz im Arbeitsspeicher, um zu viele Versuche zu verhindern. Sie wird nicht auf die Festplatte geschrieben.',
      'Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 lit. f DSGVO).'],
    ['4. Zählung ohne Personenbezug', 'Wir zählen pro Tag, wie oft die Seite aufgerufen und wie oft ein PDF geöffnet, bereinigt oder nicht verarbeitet wurde. Gespeichert wird nur die Summe pro Tag und Modellversion, ohne IP-Adresse, Uhrzeit, Konto oder Kennung. Für die Zählung wird nichts auf Ihrem Gerät gespeichert. Die Gesamtzahl der bereinigten PDFs kann auf der Startseite stehen.',
      'Rechtsgrundlage ist unser berechtigtes Interesse, die Nutzung einzuschätzen (Art. 6 Abs. 1 lit. f DSGVO). Wenn Ihr Browser „Do Not Track“ oder „Global Privacy Control“ sendet, wird nicht gezählt.'],
    ['5. Konto (freiwillig)', 'Sie können Blackout ohne Konto nutzen. Für ein Konto speichern wir den Benutzernamen, den Zeitpunkt der Registrierung, einen Prüfwert Ihres Anmeldeschlüssels und Ihre Einstellungen mit den Wortlisten. Die Einstellungen verschlüsselt Ihr Browser vorher; wir können sie nicht lesen. Ihr Passwort verlässt den Browser nicht. Eine E-Mail-Adresse brauchen wir nicht. Bitte wählen Sie einen Benutzernamen, der nicht Ihr echter Name ist.',
      'Ändert ein Administrator etwas an einem Konto, wird das ohne den Benutzernamen festgehalten.',
      'Rechtsgrundlage ist die Bereitstellung des Kontos auf Ihren Wunsch (Art. 6 Abs. 1 lit. b DSGVO). Ohne Benutzername und Passwort können wir kein Konto anlegen.'],
    ['6. Speicher auf Ihrem Gerät', 'Wir verwenden nur Einträge, die für die gewünschte Funktion nötig sind. Eine Einwilligung ist dafür nicht erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG).',
      ['Cookie „session“: hält Sie angemeldet, höchstens 30 Tage, nur mit Konto', '„blackout-language“: Ihre gewählte Sprache', 'Datenbank „blackout“: Ihr geöffnetes Konto auf diesem Gerät, bis Sie sich abmelden', 'Zwischenspeicher „blackout-…“: die Programmdateien, damit die Seite ohne Verbindung funktioniert'],
      'Sie können alles in den Einstellungen Ihres Browsers löschen.'],
    ['7. Speicherdauer', 'Kontodaten speichern wir, bis Sie Ihr Konto löschen. Das können Sie jederzeit selbst auf der Kontoseite tun. Aus den täglichen Sicherungskopien verschwinden sie nach 14 Tagen. Die Zahlen aus Abschnitt 4 haben keinen Bezug zu einer Person und werden nicht gelöscht.'],
    ['8. Ihre Rechte', 'Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20). Schreiben Sie dazu an die oben genannte E-Mail-Adresse.',
      'Widerspruchsrecht: Sie können Verarbeitungen, die auf unserem berechtigten Interesse beruhen, aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO).',
      'Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel an Ihrem Wohnort. Wir treffen keine automatisierten Entscheidungen über Sie und erstellen keine Profile.'],
    ['9. E-Mail', 'Wenn Sie uns schreiben, verarbeiten wir Ihre Nachricht und Ihre Adresse, um zu antworten (Art. 6 Abs. 1 lit. f DSGVO), und löschen sie, wenn sie nicht mehr gebraucht werden. Bitte senden Sie uns keine Dokumente mit persönlichen Daten.'],
  ],
}

const en: typeof de = {
  notice: 'Legal notice', privacy: 'Privacy', back: 'Back to the start page',
  missing: 'The details of the operator are missing. Either there is no connection at the moment, or the operator has not entered them yet.',
  by: 'Information according to § 5 DDG (German Digital Services Act)', contact: 'Contact', mail: 'Email',
  noticeSections: [
    ['Responsible for the content according to § 18 (2) MStV', 'The person named above, address as above.'],
    ['About Blackout', 'Blackout is a free tool that blacks out personal data in PDF files. It is run privately. The source code is under the MIT licence.',
      'Blackout does not find everything. Please check every file before you pass it on. The result is not automatically anonymous in the legal sense.'],
    ['Consumer dispute resolution', 'We are neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.'],
  ],
  privacyTitle: 'Privacy policy', updated: 'Last changed: 30 December 2026. The German version is the binding one.', responsible: '1. Controller',
  privacySections: (hosting) => [
    ['2. Your documents', 'Your PDF files are opened, searched and blacked out only in your browser. Neither the file nor its name, its text or the places found are sent to us. We cannot see them. When you close the document or the page, it is gone from memory.',
      'There is no advertising, no tracking and no service of another provider on this website. Fonts and programs come from this website itself.'],
    ['3. Visiting the website', `The website runs on a server${hosting ? ` rented from ${hosting}. The provider acts as a processor (Art. 28 GDPR)` : ''}. When you visit, the server technically processes your IP address, the time, the address requested and the identification of your browser in order to deliver the page. We keep no access log.`,
      'For signing in, registering and counting, the server keeps your IP address in working memory for a short time to prevent too many tries. It is not written to disk.',
      'The legal basis is our legitimate interest in secure operation (Art. 6 (1) (f) GDPR).'],
    ['4. Counting without reference to a person', 'We count per day how often the page was visited and how often a PDF was opened, cleaned or could not be processed. Only the total per day and model version is stored, without IP address, time of day, account or identifier. Nothing is stored on your device for this. The total number of cleaned PDFs may be shown on the start page.',
      'The legal basis is our legitimate interest in estimating the use (Art. 6 (1) (f) GDPR). If your browser sends “Do Not Track” or “Global Privacy Control”, nothing is counted.'],
    ['5. Account (optional)', 'You can use Blackout without an account. For an account we store the user name, the time of registration, a check value of your login key and your settings with the word lists. Your browser encrypts the settings first; we cannot read them. Your password does not leave the browser. We do not need an email address. Please choose a user name that is not your real name.',
      'If an administrator changes something about an account, this is recorded without the user name.',
      'The legal basis is providing the account at your request (Art. 6 (1) (b) GDPR). Without a user name and password we cannot create an account.'],
    ['6. Storage on your device', 'We only use entries that are needed for the function you asked for. No consent is required for them (§ 25 (2) no. 2 TDDDG).',
      ['Cookie “session”: keeps you signed in, for 30 days at most, only with an account', '“blackout-language”: the language you chose', 'Database “blackout”: your opened account on this device, until you sign out', 'Cache “blackout-…”: the program files, so that the page works without a connection'],
      'You can delete all of this in the settings of your browser.'],
    ['7. How long data is kept', 'We keep account data until you delete your account. You can do that yourself at any time on the account page. It disappears from the daily backup copies after 14 days. The numbers from section 4 do not refer to a person and are not deleted.'],
    ['8. Your rights', 'You have the right of access (Art. 15 GDPR), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18) and data portability (Art. 20). Please write to the email address above.',
      'Right to object: you can object at any time, on grounds relating to your particular situation, to processing that is based on our legitimate interest (Art. 21 GDPR).',
      'You can also complain to a data protection authority, for example where you live. We make no automated decisions about you and create no profiles.'],
    ['9. Email', 'If you write to us, we process your message and your address in order to answer (Art. 6 (1) (f) GDPR) and delete them when they are no longer needed. Please do not send us documents with personal data.'],
  ],
}
export const legal: Record<Lang, typeof de> = { de, en }
