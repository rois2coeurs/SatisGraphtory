// Text drawn twice so it stays readable over any background: first a copy
// with a thick black stroke (the outline), then the fill copy on top.

const appendText = (parent, { className, anchor, fill, attrs, text }, outlined) => {
    const el = parent
        .append("text")
        .attr("fill", fill)
        .attr("class", "overclockFont")
        .classed(className, true)
        .style("text-anchor", anchor)
        .style("dominant-baseline", "central");
    if (outlined) {
        el.attr("stroke", "black").attr("stroke-width", 4);
    }
    // attribute order is kept as given (insertion order of `attrs`)
    Object.keys(attrs).forEach((name) => el.attr(name, attrs[name]));
    if (text !== undefined) el.text(text);
    return el;
};

// Appends the outline + fill <text> pair to `parent` (a d3 selection).
//   className    class added to both texts (after "overclockFont")
//   anchor       text-anchor style ("start", "middle", "end")
//   fill         fill colour of the visible text
//   outlineFill  fill colour of the outline copy (defaults to `fill`)
//   attrs        extra attributes, e.g. { x, y, "font-size": 20 }
//   text         text value or d3 text callback; omit to set it later
// Returns { outline, fill } selections.
export const appendOutlinedText = (
    parent,
    { className, anchor, fill, outlineFill = fill, attrs = {}, text },
) => ({
    outline: appendText(
        parent,
        { className, anchor, fill: outlineFill, attrs, text },
        true,
    ),
    fill: appendText(parent, { className, anchor, fill, attrs, text }, false),
});
