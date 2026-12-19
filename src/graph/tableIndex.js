// Id and key lookups into database tables (arrays of rows with an `id`, and
// a stable `key` for the tables saves reference: see tools/README.md).
// The Map for each table array is built once and cached; tables are loaded
// once and never resized, so the cache never goes stale.
const caches = { id: new WeakMap(), key: new WeakMap() };

const indexBy = (field) => (rows) => {
    if (!rows) return new Map();
    const cache = caches[field];
    let index = cache.get(rows);
    if (!index) {
        index = new Map();
        rows.forEach((row) => {
            // keep the first row for a value, like Array.prototype.find
            if (row[field] != null && !index.has(row[field])) index.set(row[field], row);
        });
        cache.set(rows, index);
    }
    return index;
};

export const indexById = indexBy('id');
export const indexByKey = indexBy('key');

// Row with the given id, or undefined.
export const rowById = (rows, id) => indexById(rows).get(id);

// Row with the given stable key, or undefined.
export const rowByKey = (rows, key) => indexByKey(rows).get(key);
