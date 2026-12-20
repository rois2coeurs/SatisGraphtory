// Arrowhead marker: a triangle pointing along the path. `size` is the
// marker size (in stroke widths, or in user units with
// markerUnits="userSpaceOnUse").
export const appendMarkerAttributes = (marker, size = 10) => {
    return marker
        .attr("viewBox", "0 -5 10 10")
        .attr("markerWidth", size)
        .attr("markerHeight", size)
        .attr("orient", "auto")
        .append("svg:path")
        .attr("d", "M0,-5L10,0L0,5");
};
