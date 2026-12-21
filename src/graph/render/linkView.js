// How a belt / pipe is drawn: a straight line from card edge to card edge
// with an arrowhead, and at its middle a small label: "Mk.1" and one
// "[icon] actual/max" row per item, coloured and marked by status.
//
//   buildLinks(engine, enter)      static structure of newly added links
//                                  (enter: their "#path-parent..." groups)
//   linkViewModel(engine, d)       what the label of one link shows (plain
//                                  data, compared to skip unchanged links)
//   renderLinkLabel(engine, g, d)  the label of one link (g: d3 selection
//                                  of its .link-label group); does nothing
//                                  when its view model is unchanged
//   renderLinkLabels(engine)       renderLinkLabel for every link
//   positionLink(engine, el, d)    line ends and label position of one link
//                                  (el: its .link-data-class element)
import * as d3 from "d3";
import constants from "../constants";
import { open_context_menu, setHover } from "../nodeActions";
import { pathMouseClick } from "../edgeActions";
import { formatThroughput } from "./throughput";
import { isApproximate, linkItemStatus, statusGlyph } from "./status";
import { nodeBox } from "./nodeView";
import { linkPortItem, outputPorts, portPosition } from "../ports";
import { appendText, estimateWidth, tierLabel } from "./text";

// Geometry, in graph units.
const LABEL = {
    tierSize: 11,
    tierHeight: 14,
    rowSize: 14,
    rowHeight: 17,
    iconSize: 14,
    iconGap: 3,
    paddingX: 5,
    paddingY: 3,
};
// gap between a card and the end of a line
const END_GAP = 3;
// Gap between an output port's spot on the card edge and its belts.
const PORT_GAP = END_GAP;
// gap between a line and its label
const LABEL_GAP = 3;

const isPipe = (d) => d.instance && d.instance.transport_type === "pipe";

// Appends the parts of newly added links that don't change.
export const buildLinks = (engine, enter) => {
    // selection highlight: a wide accent band and an accent arrow (shown
    // by selection.js through display)
    enter
        .append("path")
        .classed(constants.lineStylingPathClass, true)
        .classed(constants.lineStylingFullClass, true)
        .attr("display", "none");
    enter
        .append("path")
        .classed(constants.lineStylingArrowClass, true)
        .classed(constants.lineStylingFullClass, true)
        .attr("display", "none")
        .attr("marker-end", "url(#selected-path-arrow)");

    enter
        .append("path")
        .classed(constants.lineObjectClass, true)
        .classed("pipe-line", isPipe)
        .classed("belt-line", (d) => !isPipe(d))
        .attr("marker-end", (d) => (isPipe(d) ? "url(#pipe-path-arrow)" : "url(#default-path-arrow)"));

    enter.append("g").attr("class", "link-label");

    enter
        .append("path")
        .classed(constants.lineHitboxObjectClass, true)
        .on("click", function (event, d) {
            pathMouseClick(engine, d, this, event);
        })
        .on("contextmenu", function (event, d) {
            event.preventDefault();
            event.stopImmediatePropagation();
            open_context_menu(engine, d, event, true);
        })
        .on("mouseover", function (event, d) {
            setHover(engine, {
                kind: "link",
                target: d,
                x: event.clientX + 12,
                y: event.clientY + 12,
                left: event.clientX - 12,
            });
        })
        .on("mouseout", function () {
            setHover(engine, null);
        });
};

// Rows of a link: [{ icon, text, status }].
const rowsOf = (d) => {
    if (!d.itemIconLookup) return [];
    return Object.keys(d.itemThroughPut || {}).map((key) => {
        const item = d.itemThroughPut[key] || { actual: 0, max: 0 };
        const status = linkItemStatus(item);
        const glyph = status === "ok" ? "" : statusGlyph(status) + " ";
        const approx = isApproximate(item, d) ? constants.approximateGlyph : "";
        return {
            icon: d.itemIconLookup[key],
            text: glyph + approx + formatThroughput(item),
            status,
        };
    });
};

// What the label of link `d` shows. Rows within capacity are left out when
// "Show all belts" is off.
export const linkViewModel = (engine, d) => {
    const showAll = engine.state.showAllBelts !== false;
    const rows = rowsOf(d).filter((row) => showAll || row.status !== "ok");
    return { tier: tierLabel(d.instance), rows };
};

// Last view model drawn into a link label (element -> { datum, key }).
const drawn = new WeakMap();

// Redraws the label of one link, unless what it shows is unchanged since
// the last call; returns whether it redrew.
export const renderLinkLabel = (engine, g, d) => {
    const element = g.node();
    if (!element) return false;
    const vm = linkViewModel(engine, d);
    const key = JSON.stringify(vm);
    const last = drawn.get(element);
    if (last && last.datum === d && last.key === key) return false;
    drawn.set(element, { datum: d, key });

    g.selectAll("*").remove();
    const { tier, rows } = vm;
    const problems = rows.some((row) => row.status !== "ok");
    g.classed("link-has-problems", problems);
    // the line itself shows the status too (labels are hidden when zoomed
    // out, see semanticZoom.js)
    d3.select(element.parentNode).classed("link-over", rows.some((row) => row.status === "over"));
    d._labelSize = null;
    // the label's size decides where it sits (positionLink)
    d._layoutDirty = true;
    if (!tier && !rows.length) return true;

    const rowWidth = (row) => LABEL.iconSize + LABEL.iconGap + estimateWidth(row.text, LABEL.rowSize);
    const width =
        Math.max(tier ? estimateWidth(tier, LABEL.tierSize) : 0, ...rows.map(rowWidth)) +
        2 * LABEL.paddingX;
    const height =
        (tier ? LABEL.tierHeight : 0) + rows.length * LABEL.rowHeight + 2 * LABEL.paddingY;

    d._labelSize = { width, height };

    g.append("rect")
        .attr("class", "link-label-backdrop")
        .attr("x", -width / 2)
        .attr("y", -height / 2)
        .attr("width", width)
        .attr("height", height)
        .attr("rx", 5);

    let y = -height / 2 + LABEL.paddingY;
    if (tier) {
        appendText(g, {
            cls: constants.nodeVersionTextClass + " link-tier",
            y: y + LABEL.tierHeight / 2,
            size: LABEL.tierSize,
            anchor: "middle",
            text: tier,
        });
        y += LABEL.tierHeight;
    }
    const rowsWidth = rows.length ? Math.max(...rows.map(rowWidth)) : 0;
    const x = -rowsWidth / 2;
    rows.forEach((row) => {
        const rowY = y + LABEL.rowHeight / 2;
        g.append("svg:image")
            .classed(constants.lineLimitedThroughputClass, true)
            .attr("xlink:href", row.icon)
            .attr("x", x)
            .attr("y", rowY - LABEL.iconSize / 2)
            .attr("width", LABEL.iconSize)
            .attr("height", LABEL.iconSize);
        appendText(g, {
            cls: constants.lineLimitedThroughputText + " link-row status-" + row.status,
            x: x + LABEL.iconSize + LABEL.iconGap,
            y: rowY,
            size: LABEL.rowSize,
            text: row.text,
        });
        y += LABEL.rowHeight;
    });
    return true;
};

// renderLinkLabel for every link of the graph.
export const renderLinkLabels = (engine) => {
    engine.graphLinksGroup.selectAll(".link-label").each(function (d) {
        renderLinkLabel(engine, d3.select(this), d);
    });
};

// Distance from a node's centre to the edge of its card `box` along the
// unit vector (ux, uy).
const exitDistance = (box, ux, uy) => {
    const tx = ux > 0 ? box.x1 / ux : ux < 0 ? box.x0 / ux : Infinity;
    const ty = uy > 0 ? box.y1 / uy : uy < 0 ? box.y0 / uy : Infinity;
    return Math.min(tx, ty);
};

// Ends of the visible line of link `d` (card edge to card edge) and its
// middle. Falls back to the node centres when the cards overlap.
export const linkGeometry = (d, nearby = [d.source, d.target]) => {
    const { x: tx, y: ty } = d.target;
    // a link from an output port (ports.js) starts at that port
    const port = outputPorts(d.source).length
        ? portPosition(d.source, linkPortItem(d))
        : null;
    if (port) return portLinkGeometry(d, port, nearby);
    const { x: sx, y: sy } = d.source;
    const dx = tx - sx;
    const dy = ty - sy;
    const length = Math.hypot(dx, dy);
    let x1 = sx, y1 = sy, x2 = tx, y2 = ty;
    if (length > 0) {
        const ux = dx / length;
        const uy = dy / length;
        const start = exitDistance(nodeBox(d.source), ux, uy) + END_GAP;
        const end = exitDistance(nodeBox(d.target), -ux, -uy) + END_GAP;
        if (start + end < length) {
            x1 = sx + ux * start;
            y1 = sy + uy * start;
            x2 = tx - ux * end;
            y2 = ty - uy * end;
        }
    }
    return withLabel(d, { x1, y1, x2, y2 }, nearby);
};

// Ends of link `d` drawn from the output port at `port` (relative to the
// source's centre): from the port's spot on the card edge to the
// target's card edge.
const portLinkGeometry = (d, port, nearby) => {
    const { x: tx, y: ty } = d.target;
    const x1 = d.source.x + port.x + PORT_GAP;
    const y1 = d.source.y + port.y;
    const dx = tx - x1;
    const dy = ty - y1;
    const length = Math.hypot(dx, dy);
    let x2 = tx, y2 = ty;
    if (length > 0) {
        const ux = dx / length;
        const uy = dy / length;
        const end = exitDistance(nodeBox(d.target), -ux, -uy) + END_GAP;
        if (end < length) {
            x2 = tx - ux * end;
            y2 = ty - uy * end;
        }
    }
    return withLabel(d, { x1, y1, x2, y2 }, nearby);
};

// The line's ends and its middle, where the label of link `d` goes.
const withLabel = (d, { x1, y1, x2, y2 }, nearby) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    // The label sits beside the line (above it, or right of a vertical
    // line) so the line and its arrow stay visible; on the other side when
    // that one runs into a card (of the source, the target or one of
    // their neighbours: `nearby`), on the line when both do.
    let mx = (x1 + x2) / 2;
    let my = (y1 + y2) / 2;
    if (d._labelSize && length > 0) {
        let nx = -dy / length;
        let ny = dx / length;
        if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) {
            nx = -nx;
            ny = -ny;
        }
        const { width, height } = d._labelSize;
        const offset = Math.abs(nx) * width / 2 + Math.abs(ny) * height / 2 + LABEL_GAP;
        const hitsCard = (x, y) =>
            nearby.some((node) => {
                const box = nodeBox(node);
                return (
                    x + width / 2 > node.x + box.x0 &&
                    x - width / 2 < node.x + box.x1 &&
                    y + height / 2 > node.y + box.y0 &&
                    y - height / 2 < node.y + box.y1
                );
            });
        const side = [1, -1].find((sign) => !hitsCard(mx + sign * nx * offset, my + sign * ny * offset));
        if (side) {
            mx += side * nx * offset;
            my += side * ny * offset;
        }
    }
    return { x1, y1, x2, y2, mx, my };
};

// Nodes linked to `node` either way, and itself.
const withNeighbours = (engine, node) => [
    node,
    ...(engine.nodeIn[node.id] || []),
    ...(engine.nodeOut[node.id] || []),
];

// Puts every path of link `d` (its .link-data-class element `element`) on
// its line and its label beside the line's middle. Call when the link's
// nodes, their cards, their neighbours or the label changed.
export const positionLink = (engine, element, d) => {
    const nearby = new Set([
        ...withNeighbours(engine, d.source),
        ...withNeighbours(engine, d.target),
    ]);
    const geometry = linkGeometry(d, [...nearby]);
    d._geometry = geometry;
    const path = `M ${geometry.x1} ${geometry.y1} L ${geometry.x2} ${geometry.y2}`;
    const group = d3.select(element);
    group.selectAll("path").attr("d", path);
    group
        .select(".link-label")
        .attr("transform", `translate(${geometry.mx},${geometry.my})`);
};
