// Small rate formulas shared by the rate solver (rateSolver.js).
//
// A throughput "entry" is what a node hands to the next one:
//   { throughput: { speed, overclock, quantity, item, time, power, inputs },
//     efficiency, source, calculatedItemPerSecond?, maxItemsPerSecLimiter? }
// speed and overclock are fractions (1 = 100 %), rates are items per second
// unless the name says per minute.
//
// Keep the operation order of these formulas: the results are compared
// exactly by tests/rateSolver.test.js.

// Items per minute of a machine making `quantity` items every `time` seconds
// at `speedPercent` (machine tier speed, 100 = normal) and `overclock`
// (fraction).
export const itemsPerMinute = (quantity, time, speedPercent, overclock) =>
    (((quantity / time) * 60 * speedPercent) / 100) * overclock;

// Items per second an entry can deliver before any limit.
export const rawEntryRate = (entry) => {
    const { quantity, time, overclock, speed } = entry.throughput;
    return (quantity / time) * entry.efficiency * overclock * speed || 0;
};

// Items per second an entry delivers, capped by the limit propagated from
// upstream belts (if any).
export const entryRate = (entry) =>
    Math.min(
        rawEntryRate(entry),
        entry.maxItemsPerSecLimiter === undefined
            ? Infinity
            : entry.maxItemsPerSecLimiter,
    );

// Items per minute received, by item, from a list of entries.
// Returns { items: Set of item ids in arrival order, perMinute: { item: n } }.
export const sumProvidedByItem = (entries) => {
    const items = new Set();
    const perMinute = {};
    entries.forEach((entry) => {
        const item = entry.throughput.item;
        items.add(item);
        perMinute[item] = perMinute[item] || 0;
        perMinute[item] += entry.calculatedItemPerSecond * 60;
    });
    return { items, perMinute };
};

// Adds to the { max, actual } items-per-minute counter of `item` on a node or
// link (`target.itemThroughPut[item]`), creating it if needed.
export const addThroughput = (target, item, max, actual) => {
    const counter = throughputCounter(target, item);
    counter.max += max;
    counter.actual += actual;
};

export const throughputCounter = (target, item) => {
    target.itemThroughPut = target.itemThroughPut || {};
    target.itemThroughPut[item] = target.itemThroughPut[item] || {
        max: 0,
        actual: 0,
    };
    return target.itemThroughPut[item];
};

// Deep copy of an entry. Deliberately JSON-based, not structuredClone: the
// solver relies on its quirks (Infinity / NaN become null, undefined fields
// are dropped), e.g. a loop marks an entry's overclock as Infinity and the
// next splitter / merger reads it back as null.
export const clone = (value) => JSON.parse(JSON.stringify(value));
