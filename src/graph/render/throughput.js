const round2 = (value) => Math.round(value * 100) / 100;

// "actual/max" label of an item throughput ({ actual, max }), 2 decimals.
export const formatThroughput = (item) =>
    round2(item.actual) + "/" + round2(item.max);

// actual vs max compared at 3 decimals: -1 below, 0 equal, 1 above
export const compareThroughput = (item) =>
    Math.sign(Math.round(item.actual * 1000) - Math.round(item.max * 1000));
