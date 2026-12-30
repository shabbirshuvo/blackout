// All words of the page, in German and English. The numbers come from docs/RESULTS.md.
import { createContext, useContext } from 'react'
import type { Kind } from '../engine/types.ts'

export type Lang = 'de' | 'en'

const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const de = {
  title: 'Blackout: PDF schwärzen',
  language: 'Sprache',
  hero: 'Schwärzt PDFs, ohne sie zu verschicken',
  heroText: 'Blackout findet Namen, Adressen, Kontonummern und andere persönliche Daten in Ihrem PDF und löscht sie. Alles passiert in Ihrem Browser.',
  choose: 'PDF auswählen',
  orDrop: 'oder die Datei auf diese Seite ziehen',
  sample: 'Mit Musterbrief ausprobieren',
  dropHere: 'PDF hier loslassen',
  madeUp: 'Der Brief und alle Personen darin sind erfunden.',

  coverTitle: 'Ein schwarzer Balken allein löscht nichts',
  coverText: 'Viele Programme malen den Balken nur über den Text. Wer ihn markiert und kopiert, liest wieder alles. Blackout nimmt die Buchstaben aus der Datei und durchsucht sie danach noch einmal.',
  covered: 'Nur überdeckt', deleted: 'Mit Blackout gelöscht',
  copy: 'Text unter dem Balken kopieren', copied: 'Kopiert:', nothing: 'nichts, dort steht kein Text mehr',
  holder: 'Kontoinhaber:',

  total: (n: string) => `Schon ${n} PDFs bereinigt`,
  testTitle: 'In Zeitungssätzen blieben 4 von 100 Buchstaben lesbar',
  testText: 'So viel blieb von den Namen in 1.000 echten Sätzen stehen. In 96 erfundenen deutschen Briefen war es weniger als 1 von 100. Kein Programm findet alles. Deshalb prüfen Sie das Ergebnis, bevor Sie es weitergeben.',
  testPicture: '100 Felder, 96 davon geschwärzt, 4 noch lesbar',
  numbers: [
    ['986 von 992', 'Namen vollständig gefunden'],
    ['368 von 370', 'Adressen vollständig gefunden'],
    ['alle 34', 'IBANs gefunden, ebenso alle E-Mails und Telefonnummern'],
    ['etwa 1 von 100', 'harmlose Buchstaben zu viel geschwärzt'],
  ],
  testWeak: 'Die Zahlen darüber gelten für die erfundenen Briefe. Echte Briefe können schwieriger sein.',
  testMore: 'Alle Ergebnisse und schwachen Stellen',

  proofTitle: 'Prüfen Sie selbst, dass nichts gesendet wird',
  proofs: [
    ['WLAN ausschalten', 'Schalten Sie die Verbindung ab, bevor Sie Ihr PDF öffnen. Blackout arbeitet weiter.'],
    ['Zähler beobachten', 'Oben zählt die Seite jede Datei, die sie anfordert, seit Ihr Dokument offen ist. Dort muss 0 stehen.'],
    ['Browser als Wächter', 'Die Seite verbietet Ihrem Browser jeden Kontakt zu fremden Servern.'],
  ],
  offlineReady: 'Alles geladen. Sie können das WLAN jetzt ausschalten.',
  offlineLoading: 'Die Dateien für den Betrieb ohne Internet werden noch geladen.',

  limitsTitle: 'Was Blackout nicht kann',
  limits: [
    'Text in gescannten Seiten liest es aus dem Bild. Dabei entstehen Fehler, und Handschrift liest es nicht. Dort zeichnen Sie die Kästen selbst.',
    'Unterschriften findet es nur unter einer Grußformel oder neben dem Wort „Unterschrift“. An anderen Stellen zeichnen Sie einen Kasten.',
    'Ein Balken zeigt weiterhin, wie lang der Text ungefähr war.',
    'Lesezeichen, Links und angehängte Dateien fehlen in der neuen Datei. Formularfelder lassen sich nicht mehr ausfüllen, und digitale Unterschriften gelten nicht mehr.',
    'Aus dem Zusammenhang kann man Personen trotzdem erkennen. Das Ergebnis ist nicht automatisch anonym im Sinne des Gesetzes.',
  ],
  footer: 'Blackout speichert keine Dokumente, keine Funde und keine Dateinamen. Gezählt wird nur, wie oft an einem Tag ein PDF geöffnet und bereinigt wurde. Diese Zahlen werden gesendet, wenn kein Dokument offen ist.',

  working: { load: 'Programm wird geladen', open: 'PDF wird gelesen', find: 'Persönliche Daten werden gesucht', clean: 'Text wird gelöscht und die Datei noch einmal durchsucht' },
  requests: (n: number) => `Netzanfragen seit dem Öffnen: ${n}`,
  close: 'Dokument schließen',
  cancel: 'Abbrechen',

  reviewTitle: 'Bitte prüfen',
  reviewText: 'Blackout übersieht manches. Sehen Sie jede Seite durch und ergänzen Sie, was fehlt.',
  seen: (n: number, all: number) => (n >= all ? 'Alle Seiten angesehen' : `${n} von ${all} Seiten angesehen`),
  pages: 'Seiten', page: (n: number) => `Seite ${n}`,
  draw: 'Kasten zeichnen', drawHelp: 'Ziehen Sie auf der Seite einen Kasten auf. Alles darunter wird gelöscht, auch Bilder.',
  addBox: 'Kasten auf dieser Seite einfügen',
  boxHelp: 'Pfeiltasten verschieben den Kasten, mit Umschalt ändern sie die Größe, Entf löscht ihn.',
  ownBox: (page: number) => `Eigener Kasten auf Seite ${page}`,
  through: 'Durch die Balken sehen', undo: 'Rückgängig', redo: 'Wiederholen', larger: 'Größer', smaller: 'Kleiner',
  search: 'Wort suchen und schwärzen', searchButton: 'Schwärzen',
  found: (n: number, words: string) => (n ? `„${words}“ ${s(n, 'Mal', 'Mal')} geschwärzt` : `„${words}“ kommt im Dokument nicht vor`),
  searchShort: 'Bitte mindestens zwei Buchstaben eingeben.',
  list: 'Funde', none: 'Es wurde nichts gefunden. Bitte prüfen Sie das Dokument selbst.',
  show: (text: string) => `„${text}“ im Dokument zeigen`, all: (kind: string) => `${kind}: alle`,
  remove: 'Entfernen', openList: 'Liste öffnen', closeList: 'Liste schließen',
  scan: (pages: string) => `Auf Seite ${pages} wurde kein lesbarer Text gefunden. Steht dort etwas Persönliches, zeichnen Sie die Kästen selbst.`,
  readScan: (pages: string) => `Auf Seite ${pages} wurde Text aus einem Bild gelesen. Dabei entstehen leicht Fehler. Prüfen Sie dort besonders genau.`,
  hidden: (n: number) => `Unsichtbarer Text in diesem PDF: ${s(n, 'Stelle', 'Stellen')}. Er wird immer gelöscht.`,
  attachments: (n: number) => `An dem PDF ${n === 1 ? 'hängt 1 Datei' : `hängen ${n} Dateien`}. In der neuen Datei fehlen sie.`,
  clean: (n: number) => `${s(n, 'Stelle', 'Stellen')} löschen`,
  unseenTitle: 'Sie haben noch nicht alles angesehen',
  unseenText: (pages: string) => `Noch nicht angesehen: Seite ${pages}. Dort kann noch etwas Persönliches stehen.`,
  lookAgain: 'Weiter prüfen', goOn: 'Trotzdem löschen',

  doneTitle: 'Gelöscht und geprüft',
  doneText: (n: number) => `${s(n, 'Stelle ist', 'Stellen sind')} aus der Datei gelöscht. Danach wurde die neue Datei durchsucht: Von diesen Texten war nichts mehr zu finden.`,
  doneSelf: 'Ob etwas übersehen wurde, kann nur ein Mensch sehen. Lesen Sie die neue Datei noch einmal, bevor Sie sie weitergeben.',
  donePictures: (pages: string) => `Seite ${pages} ist jetzt ein Bild, weil dort ein Balken über einem Bild oder einer Zeichnung lag. Text auf dieser Seite lässt sich nicht mehr markieren.`,
  doneLost: (n: number) => `${s(n, 'anderer Buchstabe ist', 'andere Buchstaben sind')} mit verschwunden. Sehen Sie sich die Stellen neben den Balken an.`,
  doneName: 'Die Datei heißt „geschwaerzt.pdf“, weil auch der alte Dateiname etwas verraten kann.',
  download: 'Neue Datei speichern', fileName: 'geschwaerzt.pdf', back: 'Zurück zum Prüfen', another: 'Anderes PDF öffnen',
  leakTitle: 'Nicht alles ließ sich löschen',
  leakText: 'Die Prüfung hat diese Texte noch in der neuen Datei gefunden. Darum gibt es keinen Download. Zeichnen Sie einen Kasten über die Stelle und versuchen Sie es noch einmal.',

  passwordTitle: 'Dieses PDF hat ein Passwort', password: 'Passwort', unlock: 'Öffnen', wrongPassword: 'Das Passwort stimmt nicht.',
  passwordNote: 'Die neue Datei hat danach kein Passwort mehr.',
  errors: {
    type: 'Das ist kein PDF. Bitte wählen Sie eine PDF-Datei.',
    broken: 'Dieses PDF lässt sich nicht lesen. Vielleicht ist es beschädigt.',
    large: 'Dieses PDF ist zu groß für den Speicher Ihres Browsers. Teilen Sie es und versuchen Sie es noch einmal.',
    load: 'Das Programm konnte nicht geladen werden. Prüfen Sie die Verbindung und laden Sie die Seite neu.',
    failed: 'Das hat nicht geklappt. Ihre Datei wurde nicht verändert. Bitte versuchen Sie es noch einmal.',
  },
  signature: 'Unterschrift',
  kinds: {
    PERSON: 'Namen', SIGN: 'Unterschriften', ADDRESS: 'Adressen', EMAIL: 'E-Mail', PHONE: 'Telefon', BIRTH: 'Geburtsdaten', NUMBER: 'Nummern', ONLINE: 'Internet',
    ORG: 'Firmen', IBAN: 'IBAN', TAX: 'Steuernummern', SOCIAL: 'Sozialversicherung', CARD: 'Kartennummern', PLATE: 'Kennzeichen', OWN: 'Eigene',
  } as Record<Kind, string>,
}

const en: typeof de = {
  title: 'Blackout: redact a PDF',
  language: 'Language',
  hero: 'Redacts PDFs without sending them anywhere',
  heroText: 'Blackout finds names, addresses, account numbers and other personal data in your PDF and deletes them. Everything happens in your browser.',
  choose: 'Choose a PDF',
  orDrop: 'or drop the file on this page',
  sample: 'Try it with a sample letter',
  dropHere: 'Drop the PDF here',
  madeUp: 'The letter and everyone in it are made up.',

  coverTitle: 'A black bar alone deletes nothing',
  coverText: 'Many programs only paint the bar over the text. Select it, copy it, and you can read everything again. Blackout takes the letters out of the file and then searches the file once more.',
  covered: 'Only covered', deleted: 'Deleted with Blackout',
  copy: 'Copy the text under the bar', copied: 'Copied:', nothing: 'nothing, there is no text left',
  holder: 'Account holder:',

  total: (n: string) => `${n} PDFs cleaned so far`,
  testTitle: 'In news sentences, 4 of 100 letters stayed readable',
  testText: 'That is how much was left of the names in 1,000 real German sentences. In 96 made-up German letters it was less than 1 of 100. No program finds everything, so you check the result before you pass it on.',
  testPicture: '100 fields, 96 of them black, 4 still readable',
  numbers: [
    ['986 of 992', 'names found completely'],
    ['368 of 370', 'addresses found completely'],
    ['all 34', 'IBANs found, and all emails and phone numbers'],
    ['about 1 of 100', 'harmless letters blacked out by mistake'],
  ],
  testWeak: 'The numbers above are for the made-up letters. Real letters can be harder.',
  testMore: 'All results and weak points',

  proofTitle: 'Check for yourself that nothing is sent',
  proofs: [
    ['Turn off your wifi', 'Disconnect before you open your PDF. Blackout keeps working.'],
    ['Watch the counter', 'At the top, the page counts every file it asks for while your document is open. It must say 0.'],
    ['Your browser stands guard', 'The page forbids your browser any contact with other servers.'],
  ],
  offlineReady: 'Everything is loaded. You can turn off your wifi now.',
  offlineLoading: 'The files for working offline are still loading.',

  limitsTitle: 'What Blackout cannot do',
  limits: [
    'It reads text in scanned pages from the picture. That causes mistakes, and it does not read handwriting. Draw the boxes there yourself.',
    'It finds signatures only below a closing line such as “Yours sincerely” or next to the word “Signature”. Anywhere else, draw a box.',
    'A bar still shows roughly how long the text was.',
    'Bookmarks, links and attached files are missing from the new file. Form fields can no longer be filled in, and digital signatures are no longer valid.',
    'People can still be recognised from the context. The result is not automatically anonymous in the legal sense.',
  ],
  footer: 'Blackout stores no documents, no findings and no file names. It only counts how often a PDF was opened and cleaned on a day. These numbers are sent when no document is open.',

  working: { load: 'Loading the program', open: 'Reading the PDF', find: 'Looking for personal data', clean: 'Deleting the text and searching the file again' },
  requests: (n) => `Network requests since opening: ${n}`,
  close: 'Close document',
  cancel: 'Cancel',

  reviewTitle: 'Please check',
  reviewText: 'Blackout misses some things. Look through every page and add what is missing.',
  seen: (n, all) => (n >= all ? 'All pages viewed' : `${n} of ${all} pages viewed`),
  pages: 'Pages', page: (n) => `Page ${n}`,
  draw: 'Draw a box', drawHelp: 'Drag a box on the page. Everything under it is deleted, pictures too.',
  addBox: 'Add a box on this page',
  boxHelp: 'Arrow keys move the box, with Shift they change its size, Delete removes it.',
  ownBox: (page) => `Your box on page ${page}`,
  through: 'See through the bars', undo: 'Undo', redo: 'Redo', larger: 'Larger', smaller: 'Smaller',
  search: 'Find a word and black it out', searchButton: 'Black out',
  found: (n, words) => (n ? `“${words}” blacked out ${s(n, 'time', 'times')}` : `“${words}” is not in the document`),
  searchShort: 'Please type at least two letters.',
  list: 'Findings', none: 'Nothing was found. Please check the document yourself.',
  show: (text) => `Show “${text}” in the document`, all: (kind) => `${kind}: all`,
  remove: 'Remove', openList: 'Open list', closeList: 'Close list',
  scan: (pages) => `No readable text was found on page ${pages}. If it shows anything personal, please draw the boxes yourself.`,
  readScan: (pages) => `Text on page ${pages} was read from a picture. That easily causes mistakes. Please check it with extra care.`,
  hidden: (n) => `Invisible text in this PDF: ${s(n, 'place', 'places')}. It is always deleted.`,
  attachments: (n) => `${s(n, 'file is', 'files are')} attached to this PDF. The new file will not contain ${n === 1 ? 'it' : 'them'}.`,
  clean: (n) => `Delete ${s(n, 'place', 'places')}`,
  unseenTitle: 'You have not looked at everything yet',
  unseenText: (pages) => `Not viewed yet: page ${pages}. There may still be something personal on it.`,
  lookAgain: 'Keep checking', goOn: 'Delete anyway',

  doneTitle: 'Deleted and checked',
  doneText: (n) => `${s(n, 'place was', 'places were')} deleted from the file. Then the new file was searched: none of these texts could be found.`,
  doneSelf: 'Only a person can see whether something was missed. Read the new file once more before you pass it on.',
  donePictures: (pages) => `Page ${pages} is now a picture, because a bar was over a picture or drawing. Text on that page can no longer be selected.`,
  doneLost: (n) => `${s(n, 'other letter', 'other letters')} disappeared as well. Look at the places next to the bars.`,
  doneName: 'The file is called “redacted.pdf”, because the old file name can give something away too.',
  download: 'Save the new file', fileName: 'redacted.pdf', back: 'Back to checking', another: 'Open another PDF',
  leakTitle: 'Not everything could be deleted',
  leakText: 'The check still found these texts in the new file, so there is no download. Draw a box over the place and try again.',

  passwordTitle: 'This PDF has a password', password: 'Password', unlock: 'Open', wrongPassword: 'That password is not right.',
  passwordNote: 'The new file will no longer have a password.',
  errors: {
    type: 'That is not a PDF. Please choose a PDF file.',
    broken: 'This PDF cannot be read. It may be damaged.',
    large: 'This PDF is too large for the memory of your browser. Split it and try again.',
    load: 'The program could not be loaded. Check your connection and reload the page.',
    failed: 'That did not work. Your file was not changed. Please try again.',
  },
  signature: 'Signature',
  kinds: {
    PERSON: 'Names', SIGN: 'Signatures', ADDRESS: 'Addresses', EMAIL: 'Email', PHONE: 'Phone', BIRTH: 'Dates of birth', NUMBER: 'Numbers', ONLINE: 'Internet',
    ORG: 'Companies', IBAN: 'IBAN', TAX: 'Tax numbers', SOCIAL: 'Social insurance', CARD: 'Card numbers', PLATE: 'Licence plates', OWN: 'Your own',
  },
}

export const texts = { de, en }
export type Texts = typeof de

const KEY = 'blackout-language'
/** A link can ask for a language with ?lang=de or ?lang=en. */
export function firstLanguage(): Lang {
  const asked = new URLSearchParams(location.search).get('lang')
  if (asked === 'de' || asked === 'en') return asked
  try { const kept = localStorage.getItem(KEY); if (kept === 'de' || kept === 'en') return kept } catch { /* storage can be switched off */ }
  return navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en'
}
export function keepLanguage(lang: Lang) { try { localStorage.setItem(KEY, lang) } catch { /* see above */ } }

export const LanguageContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({ lang: 'de', setLang: () => {} })
export const useTexts = () => texts[useContext(LanguageContext).lang]
