const round2 = (value) => Math.round(value * 100) / 100;

// "actual/max" label of an item throughput ({ actual, max }), 2 decimals.
export const formatThroughput = (item) =>
    round2(item.actual) + "/" + round2(item.max);
