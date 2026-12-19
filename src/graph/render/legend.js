// What the canvas' colours, glyphs and numbers mean: shown by the canvas
// legend (CanvasLegend.vue) and the help dialog's Legend tab.
import constants from "../constants";

export const STATUS_LEGEND = [
    { status: "ok", text: "Balanced: gets what it needs; belt within capacity" },
    { status: "under", text: "Underfed: receives less than it needs" },
    { status: "over", text: "Surplus: receives more than it uses; belt over capacity" },
    { status: "idle", text: "Idle: not connected or not running" },
].map((entry) => ({ ...entry, ...constants.status[entry.status] }));

export const FORMAT_LEGEND = [
    { symbol: "40/20.1", text: "Per minute, actual/max: received/needed on machines, carried/capacity on belts" },
    { symbol: constants.approximateGlyph, text: "Approximate (belt in a loop)" },
    { symbol: "◔", text: "Ring around a machine: how much of the time it runs" },
];
