export type Kind =
  | 'PERSON' | 'ADDRESS' | 'EMAIL' | 'PHONE' | 'BIRTH' | 'NUMBER' | 'ONLINE' | 'ORG'
  | 'IBAN' | 'TAX' | 'SOCIAL' | 'CARD' | 'PLATE'
  /** A signature: ink, not text. Its span is empty, only its place counts. */
  | 'SIGN'
  /** Searched or drawn by the user. */
  | 'OWN'

/** A piece of the document text, counted in JavaScript string positions. */
export interface Span { start: number; end: number; kind: Kind }

/** In PDF points, counted from the bottom left corner of the page. */
export interface Box { left: number; bottom: number; right: number; top: number }

/** One black box: at most one line of text on one page. */
export interface Place { page: number; box: Box; vertical: boolean }

/** A box that the user has drawn. Everything in it goes, also pictures. */
export interface Area { page: number; box: Box }

export interface Finding extends Span { id: number; text: string; places: Place[] }

export type View = [a: number, b: number, c: number, d: number, e: number, f: number]

/** Four bytes per point: red, green, blue, alpha. */
export interface Picture { width: number; height: number; pixels: Uint8ClampedArray<ArrayBuffer> }

export interface DocumentInfo {
  /** `view` turns a PDF position into shares of the shown page, counted from its top left: x = a*X + c*Y + e, y = b*X + d*Y + f. */
  pages: { width: number; height: number; letters: number; view: View }[]
  /** Pages without any readable text, usually scans. Nothing can be found there. */
  unreadable: number[]
  /** Attached files. They are not in the new file. */
  attachments: number
  /** Text that nobody can see on the pages. It is always deleted. */
  hidden: string[]
}

/** What was found, and on which pages text was read from pictures. */
export interface Found { findings: Finding[]; read: number[]; unreadable: number[] }

export interface CheckReport {
  ok: boolean
  /** Removed values that are still somewhere in the finished file. */
  leaks: string[]
  /** Letters that disappeared although nobody asked for it. */
  lost: number
  /** Pages that were turned into a picture, because a black box was over a picture or drawing. */
  pictures: number[]
}
