// Short issue titles built from the words that set each group apart from the others.
// Class-based TF-IDF over words and word pairs, computed in the browser with no model or API.
const STOPWORDS = new Set(("a about after again all also am an and any app are as at be because been before being but by can " +
  "cannot could did do does doing don dont done each even every for from get gets getting got had has have having he her here " +
  "him his how i if im in into is it its ive just keep keeps like me more most much my need needs no not now of off ok on once " +
  "one only or other our out over really same so some still such than that thats the their them then there these they this " +
  "those through to too try trying up us use used using very was we were what when where which while who why will with " +
  "would yet you your youre time times thing things way day days please thanks thank lot bit actually since again ever never " +
  "always new make makes made let lets go going went see seen want wanted last first").split(" "));

// Words and adjacent word pairs. A pair is kept only when neither word is a stopword, so "add combine" can't
// appear just because the words between them were dropped.
function terms(text: string) {
  const raw = (text.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu) ?? []).map((word) => word.replace(/'.*$/, ""));
  const keep = (word: string | undefined) => Boolean(word && word.length > 1 && !/^\d+$/.test(word) && !STOPWORDS.has(word));
  const result = new Set<string>();
  raw.forEach((word, index) => {
    if (!keep(word)) return;
    result.add(word);
    if (keep(raw[index + 1])) result.add(`${word} ${raw[index + 1]}`);
  });
  return result;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// groups: the review texts of every group in the same grouping. Returns one title per group, or "" when no term stands out.
export function keyphraseTitles(groups: string[][], { maxTerms = 3, maxLength = 60 } = {}) {
  const documents = groups.map((texts) => texts.map(terms));
  const groupsWith = new Map<string, number>();
  for (const group of documents) for (const term of new Set(group.flatMap((set) => [...set]))) groupsWith.set(term, (groupsWith.get(term) ?? 0) + 1);
  return documents.map((group) => {
    if (!group.length) return "";
    const counts = new Map<string, number>();
    for (const set of group) for (const term of set) counts.set(term, (counts.get(term) ?? 0) + 1);
    // A term must recur in the group (in at least two reviews) to name it.
    const ranked = [...counts].filter(([, count]) => count >= Math.min(2, group.length)).map(([term, count]) => ({
      term, count,
      weight: (count / group.length) * Math.log(1 + groups.length / groupsWith.get(term)!) * (term.includes(" ") ? 1.2 : 1),
    })).sort((a, b) => b.weight - a.weight || b.count - a.count || (a.term < b.term ? -1 : 1));
    const chosen: string[] = [];
    for (const { term } of ranked) {
      if (chosen.length >= maxTerms) break;
      // Skip a word already covered by a chosen pair, and a pair that repeats chosen words.
      const stem = (word: string) => word.replace(/(?<=..)(es|s)$/, "");
      if (chosen.some((picked) => picked.split(" ").some((word) => term.split(" ").some((other) => stem(other) === stem(word))))) continue;
      if ([...chosen, term].join(", ").length > maxLength) continue;
      chosen.push(term);
    }
    return chosen.length ? capitalize(chosen.join(", ")) : "";
  });
}

// Fallback when no term stands out: the start of the representative review, cut at a word boundary.
export function snippetTitle(text: string, maxLength = 60) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  const cut = clean.slice(0, maxLength - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 20 ? cut.lastIndexOf(" ") : cut.length).replace(/[\s,.;:!?-]+$/, "")}…`;
}
