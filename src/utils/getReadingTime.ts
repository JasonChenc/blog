/** Estimate reading time using separate Chinese-character and English-word rates. */
export function getReadingTime(body?: string): number {
  if (!body?.trim()) return 1;
  const chineseCharacters = (body.match(/[\u3400-\u9fff]/g) ?? []).length;
  const latinWords = (
    body
      .replace(/[\u3400-\u9fff]/g, " ")
      .match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []
  ).length;
  return Math.max(1, Math.ceil(chineseCharacters / 400 + latinWords / 200));
}
