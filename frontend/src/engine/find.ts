// From the places of the model to the findings of the app: whole words, whole names, rules, repeated names.
import { repeatNames } from './repeat.ts'
import { findByRules } from './rules.ts'
import { combine, wholeDates, wholeNames, wholeWords } from './spans.ts'
import type { Span } from './types.ts'

export const complete = (text: string, model: Span[]): Span[] =>
  repeatNames(text, wholeDates(text, wholeNames(text, combine(wholeWords(text, model), findByRules(text)))))
