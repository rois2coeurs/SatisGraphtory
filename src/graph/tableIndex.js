// Id lookups into database tables (arrays of rows with an `id`).
// The Map for each table array is built once and cached; tables are loaded
// once and never resized, so the cache never goes stale.
const cache = new WeakMap();

export function indexById(rows) {
    if (!rows) return new Map();
    let index = cache.get(rows);
    if (!index) {
        index = new Map();
        rows.forEach((row) => {
            // keep the first row for an id, like Array.prototype.find
            if (!index.has(row.id)) index.set(row.id, row);
        });
        cache.set(rows, index);
    }
    return index;
}

// Row with the given id, or undefined.
export const rowById = (rows, id) => indexById(rows).get(id);
