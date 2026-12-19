import { appendOutlinedText } from "./outlinedText";

const round2 = (value) => Math.round(value * 100) / 100;

// "actual/max" label of an item throughput ({ actual, max }), 2 decimals.
export const formatThroughput = (item) =>
    round2(item.actual) + "/" + round2(item.max);

// actual vs max compared at 3 decimals: -1 below, 0 equal, 1 above
export const compareThroughput = (item) =>
    Math.sign(Math.round(item.actual * 1000) - Math.round(item.max * 1000));

// One "<icon> actual/max" row per item of d.itemThroughPut, appended to
// `parent` (the d3 selection of one node's or link's throughput group).
// Also toggles `<problemPrefix>-has-problems` / `-has-no-problems` on
// `parent` (the last row decides).
//   status(item, d)        -> { color, problem } of a row
//   imageClass, textClass  classes of the row's icon and texts
//   imageAttrs(key, index) icon attributes after xlink:href
//   textAttrs(key, index)  text attributes (see appendOutlinedText)
export const renderThroughputRows = (
    parent,
    d,
    { status, problemPrefix, imageClass, textClass, imageAttrs, textAttrs },
) => {
    if (!d.itemIconLookup) return;
    Object.keys(d.itemThroughPut || {}).forEach((key, index) => {
        const item = d.itemThroughPut[key] || { actual: 0, max: 0 };
        const { color, problem } = status(item, d);
        const icon = d.itemIconLookup[key];

        parent.classed(problemPrefix + "-has-problems", problem);
        parent.classed(problemPrefix + "-has-no-problems", !problem);

        const image = parent
            .append("svg:image")
            .classed(imageClass, true)
            .attr("xlink:href", () => icon);
        const attrs = imageAttrs(key, index);
        Object.keys(attrs).forEach((name) => image.attr(name, attrs[name]));

        appendOutlinedText(parent, {
            className: textClass,
            anchor: "start",
            outlineFill: "black",
            fill: color,
            attrs: textAttrs(key, index),
            text: formatThroughput(item),
        });
    });
};
