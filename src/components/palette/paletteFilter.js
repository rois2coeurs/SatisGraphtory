// Inline filter of the palette: which search catalog entries (see
// stores/database.js searchCatalog) match what the user typed.

const haystack = (entry) =>
    [entry.name, entry.sublabel, entry.keywords || ''].join(' ').toLowerCase();

// How well `entry` matches the lowercase query `q`: 0 when its name starts
// with it, 1 when a word of its name does, 2 when its name contains it, 3
// otherwise (it only matched through the machine or product names).
const rank = (entry, q) => {
    const name = entry.name.toLowerCase();
    if (name.startsWith(q)) return 0;
    if (name.split(/[\s(:-]+/).some((word) => word.startsWith(q))) return 1;
    if (name.includes(q)) return 2;
    return 3;
};

// Entries whose name, machine or product names contain every word of
// `query`, best matches first (catalog order among equals). Returns the first
// `limit` matches and the total count.
export function filterCatalog(catalog, query, limit = 40) {
    const q = query.trim().toLowerCase();
    if (!q) return { matches: [], total: 0 };
    const words = q.split(/\s+/);
    const found = catalog
        .map((entry, index) => ({ entry, index, text: haystack(entry) }))
        .filter(({ text }) => words.every((word) => text.includes(word)))
        .map((hit) => ({ ...hit, rank: rank(hit.entry, q) }))
        .sort((a, b) => a.rank - b.rank || a.index - b.index);
    return { matches: found.slice(0, limit).map((hit) => hit.entry), total: found.length };
}
