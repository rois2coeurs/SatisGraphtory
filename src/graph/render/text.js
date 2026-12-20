// Small SVG text helpers shared by the node and belt views. Canvas text is
// styled by the "canvas-text" class (app.css): sans-serif, tabular numbers,
// a halo in the canvas colour instead of a black outline.

const round2 = (value) => Math.round(value * 100) / 100;

// "20.1" style number: at most 2 decimals, 0 for missing values.
export const formatRate = (value) => String(round2(value || 0));

// Tier label of a machine or belt instance: "Mk.1", "Mk.2"... or "" for
// instances without Mk tiers (splitters, mergers, containers).
export const tierLabel = (instance) => {
    const version = instance && instance.machine_version;
    return version && /^Mk/.test(version.name || "") ? version.name : "";
};

// Width in graph units of `text` at `fontSize`, estimated without measuring
// (measuring forces a layout per label). Digits are tabular (about 0.56em);
// the estimate errs on the wide side.
export const estimateWidth = (text, fontSize) => String(text).length * fontSize * 0.58;

// Appends a <text> to `parent` (a d3 selection).
//   cls       extra classes, e.g. "node-caption status-under"
//   x, y      position (y is the vertical centre)
//   size      font size in graph units
//   anchor    text-anchor (default "start")
//   text      the text
export const appendText = (parent, { cls = "", x = 0, y = 0, size = 12, anchor = "start", text = "" }) =>
    parent
        .append("text")
        .attr("class", ("canvas-text " + cls).trim())
        .attr("x", x)
        .attr("y", y)
        .attr("font-size", size)
        .attr("text-anchor", anchor)
        .attr("dominant-baseline", "central")
        .text(text);
