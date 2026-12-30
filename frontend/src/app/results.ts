// The words and numbers of the results page. The numbers come from docs/RESULTS.md.
import type { Lang } from './texts.ts'

/** Name, download in MB, then missed letters of 100: German letters, English letters, German news; last: harmless letters hidden in German letters. */
type Row = [name: string, size: number, de: number, en: number, news: number, over: number]
export const ROWS: Row[] = [
  ['Blackout', 22, 0.5, 0.4, 4.5, 0.7],
  ['nym small', 139, 3.7, 3.2, 5.1, 0.9],
  ['bardsai eu-pii', 279, 3.5, 5.3, 6.2, 1.8],
  ['newmean pii-large', 21, 4.3, 2.3, 23.9, 2.8],
  ['newmean pii-medium', 14, 4.8, 3.3, 28.0, 2.8],
  ['newmean pii-small', 7, 5.2, 2.0, 29.7, 5.1],
]

const de = {
  back: 'Zurück zur Startseite',
  title: 'Was das Modell findet und was es übersieht',
  intro: 'Wir haben unser Modell und fünf freie Modelle mit denselben Texten geprüft. Gezählt wird, wie viele von 100 persönlichen Buchstaben und Ziffern lesbar bleiben. Weniger ist besser.',
  columns: ['Modell', 'Größe', 'Deutsche Briefe', 'Englische Briefe', 'Deutsche Zeitungssätze', 'Zu viel geschwärzt'],
  ours: 'unser Modell',
  tableNote: 'Nur die Modelle, ohne die festen Regeln von Blackout. Mit den Regeln bleiben 0,4 von 100 in deutschen Briefen lesbar, 0,2 in englischen und 4,3 in Zeitungssätzen. „Zu viel geschwärzt“ zählt harmlose Buchstaben in deutschen Briefen.',
  weakTitle: 'Schwache Stellen',
  weak: [
    ['Nachnamen, die normale Wörter sind', 'Heißt jemand Eigenwillig oder Schüler, bleibt der Name manchmal stehen. In einem Testbrief blieb derselbe Name an mehreren Stellen lesbar.'],
    ['Ungewöhnliche Adressen', 'Straßen mit Zahlen im Namen, etwa die Straße des 17. Juni, werden nicht immer vollständig erkannt.'],
    ['Seltene Namen in Zeitungstexten', 'Von 321 Namen in den Zeitungssätzen fand Blackout 300 vollständig. Es fehlten vor allem einzelne Vornamen und Nachnamen ohne Zusammenhang.'],
    ['Gescannte Seiten', 'Aus 96 erfundenen, künstlich verschmutzten Scans blieben 0,3 von 100 persönlichen Buchstaben lesbar, und 1,0 von 100 harmlosen wurden mitgeschwärzt. An denselben Seiten haben wir das Lesen eingestellt, die Zahl ist also eher zu gut. Echte Scans, Fotos und Handschrift sind schwieriger.'],
    ['Unterschriften', 'Von 90 erfundenen Unterschriften in einem zweiten Satz Testbriefe wurden 87 vollständig verdeckt, eine zum Teil und zwei gar nicht. Gesucht wird nur unter Grußformeln und neben dem Wort „Unterschrift“. Echte Unterschriften können anders aussehen.'],
    ['Zu viel geschwärzt', 'Überschriften in Großbuchstaben hält das Modell manchmal für Namen und ein gewöhnliches Datum für einen Geburtstag.'],
  ],
  fairTitle: 'Wie weit man den Zahlen trauen kann',
  fair: [
    'Die 128 Testbriefe sind erfunden, denn echte Briefe mit persönlichen Daten benutzen wir nicht. Bei echten Briefen kann das Ergebnis schlechter sein.',
    'Unser Modell lernte mit Briefen anderer Art, anderen Namen und anderen Schreibprogrammen. Die Anweisung an diese Programme war aber ähnlich wie bei den Testbriefen. Das hilft unserem Modell.',
    'Die 1.000 Zeitungssätze stammen von Menschen. Unser Modell lernte mit anderen Sätzen aus derselben Sammlung (GermEval 2014). Auch das hilft ihm.',
    'Die freien Modelle sind für viele Sprachen gemacht, unseres nur für Deutsch und Englisch.',
    'Die Testtexte wurden nie zum Lernen benutzt und nie geändert.',
  ],
  madeTitle: 'Woraus das Modell besteht',
  made: 'Grundlage ist das freie Modell multilingual-e5-small (MIT-Lizenz). Wir haben die Wortliste auf Deutsch und Englisch verkleinert und es auf einem gewöhnlichen Laptop mit rund 1.500 erfundenen Briefvorlagen und 24.000 Sätzen aus Zeitungen und Wikipedia weiter trainiert.',
}

const en: typeof de = {
  back: 'Back to the start page',
  title: 'What the model finds and what it misses',
  intro: 'We tested our model and five free models with the same texts. We count how many of 100 personal letters and digits stay readable. Lower is better.',
  columns: ['Model', 'Size', 'German letters', 'English letters', 'German news sentences', 'Hidden by mistake'],
  ours: 'our model',
  tableNote: 'Models only, without the fixed rules of Blackout. With the rules, 0.4 of 100 stay readable in German letters, 0.2 in English ones and 4.3 in news sentences. “Hidden by mistake” counts harmless characters in German letters.',
  weakTitle: 'Weak points',
  weak: [
    ['Surnames that are ordinary words', 'If somebody is called Eigenwillig (“stubborn”) or Schüler (“pupil”), the name sometimes stays. In one test letter the same name stayed readable in several places.'],
    ['Unusual addresses', 'Streets with numbers in their name, such as Straße des 17. Juni, are not always found completely.'],
    ['Rare names in news texts', 'Blackout found 300 of 321 names in the news sentences completely. Most of the others were single first names or surnames without context.'],
    ['Scanned pages', 'In 96 made-up scans with artificial dirt, 0.3 of 100 personal letters stayed readable, and 1.0 of 100 harmless ones were hidden too. We adjusted the reading with these same pages, so the number is probably too good. Real scans, photos and handwriting are harder.'],
    ['Signatures', 'Of 90 made-up signatures in a second set of test letters, 87 were covered completely, one partly and two not at all. Blackout only looks below closing lines and next to the word “Signature”. Real signatures may look different.'],
    ['Too much hidden', 'The model sometimes takes headings in capitals for names, and an ordinary date for a birthday.'],
  ],
  fairTitle: 'How far you can trust these numbers',
  fair: [
    'The 128 test letters are made up, because we do not use real letters with personal data. Results on real letters may be worse.',
    'Our model learned from other kinds of letters, with other names and other writing programs. But the instructions for those programs were similar to those for the test letters. That helps our model.',
    'The 1,000 news sentences were written by people. Our model learned from other sentences of the same collection (GermEval 2014). That helps it too.',
    'The free models are made for many languages, ours only for German and English.',
    'The test texts were never used for learning and never changed.',
  ],
  madeTitle: 'What the model is made of',
  made: 'It is based on the free model multilingual-e5-small (MIT licence). We cut its word list down to German and English and trained it further on an ordinary laptop, with about 1,500 made-up letter templates and 24,000 sentences from newspapers and Wikipedia.',
}

export const results: Record<Lang, typeof de> = { de, en }
