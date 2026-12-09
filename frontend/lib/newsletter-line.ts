/** Replace controls, not legitimate Unicode or ordinary spaces. No trimming or transliteration. */
export const normalizeNewsletterLine = (value: string): string =>
  value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ");
