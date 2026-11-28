const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Share of the query's words found in the title, from 0 to 1. */
export function relevance(title: string, query: string): number {
  const inTitle = new Set(words(title));
  const wanted = words(query);
  return wanted.length === 0 ? 1 : wanted.filter((w) => inTitle.has(w)).length / wanted.length;
}
