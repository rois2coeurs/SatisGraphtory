// Status of the canvas' rates, one of the keys of constants.status
// ("ok", "under", "over", "idle"). See the status palette in PLAN.md.
//
// Mapping from the colours used before U08:
//   node row white (actual = max)          -> ok
//   node row gold (actual < max)           -> under
//   node row LightCoral (actual > max)     -> over (surplus input)
//   belt row white (actual <= max)         -> ok
//   belt row LightCoral (actual > max)     -> over (over capacity)
//   belt row LightBlue (over, in a loop)   -> over, value prefixed with
//                                             constants.approximateGlyph
//   efficiency arc green (100%)            -> ok
//   efficiency arc yellow/orange (0-100%)  -> under
//   efficiency arc red (0%, no input)      -> idle
import constants from "../constants";
import { compareThroughput } from "./throughput";

// One item row of a machine / splitter...: actual (received) vs max (needed).
export const nodeItemStatus = (item) => {
    const cmp = compareThroughput(item);
    if (cmp === 0) return "ok";
    return cmp < 0 ? "under" : "over";
};

// One item row of a belt / pipe: actual (carried) vs max (capacity).
export const linkItemStatus = (item) => (compareThroughput(item) <= 0 ? "ok" : "over");

// A belt row value is approximate when the belt is in a loop and over its max.
export const isApproximate = (item, link) =>
    !!link.forceOverwritable && linkItemStatus(item) === "over";

// Efficiency (0..1) of a machine: 100% ok, partial underfed, none idle.
export const efficiencyStatus = (efficiency) => {
    if (!(efficiency > 0)) return "idle";
    return efficiency >= 0.9995 ? "ok" : "under";
};

export const statusColor = (status) => constants.status[status].color;
export const statusGlyph = (status) => constants.status[status].glyph;
