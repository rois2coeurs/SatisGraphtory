// How a node is drawn: a card holding the machine icon on a round plate
// ringed by its efficiency arc, a caption "Mk.1 · 134%", the main output
// /min and one "actual/max" row per input item.
//
//   buildNodes(engine, enter)      static structure of newly added nodes
//   nodeViewModel(engine, d)       what the labels of one node show (plain
//                                  data, compared to skip unchanged nodes)
//   renderNodeLabel(engine, g, d)  everything that depends on the node's
//                                  tier, overclock, links and rates, for one
//                                  node (g: d3 selection of its <g>); does
//                                  nothing when its view model is unchanged
//   renderNodeLabels(engine)       renderNodeLabel for every node
//   applyNodeBoxes(engine)         card sizes for engine.zoomLevel
//
// Each node has two labels: .node-label (everything, shown at full zoom)
// and .node-label-compact (larger caption and main output only, shown at
// mid zoom); see semanticZoom.js. The card is sized for the zoom level:
// d._boxes holds the box of each level and d._box the current one (graph
// units, relative to the node's centre), read by the belt geometry
// (linkView.js) and the link-target outline.
import * as d3 from "d3";
import constants from "../constants";
import { isLogisticOrContainer, isProducer } from "../nodeKinds";
import { rowById } from "../tableIndex";
import { spliceUtil } from "../util";
import { effectiveOutputSlots, open_missing_item_menu } from "../nodeActions";
import { formatThroughput } from "./throughput";
import { efficiencyStatus, nodeItemStatus, statusGlyph } from "./status";
import { appendText, estimateWidth, formatRate, tierLabel } from "./text";
import { nodeAriaLabel } from "./describe";
import { PORT_X, claimedPortItems, outputPorts, portY } from "../ports";

// Geometry, in graph units.
export const NODE = {
    halfWidth: 62,
    top: -54,
    plateRadius: 40,
    arcRadius: 45,
    iconSize: 60,
    captionY: 61,
    captionSize: 13,
    rateY: 81,
    rateSize: 17,
    rateIconSize: 20,
    rowStartY: 103,
    rowStep: 19,
    rowSize: 14,
    rowIconSize: 16,
    bottomPadding: 10,
    cornerRadius: 12,
};

// The compact label of the mid zoom level: bigger text, fewer lines.
const COMPACT = {
    captionY: 59,
    captionSize: 18,
    rateY: 84,
    rateSize: 20,
    rateIconSize: 22,
    bottomPadding: 8,
};

// The connect handle: a dot with an arrow, and a larger invisible hit area
// for fingers.
const HANDLE = {
    radius: 9,
    hitRadius: 17,
    glyph: "M-4,0H4M1,-3.5L4.5,0L1,3.5",
};

// An output port (ports.js): a larger dot holding the item's icon.
const PORT = {
    radius: 12,
    hitRadius: 17,
    iconSize: 18,
};

// Card of the far zoom level: the plate only.
const FAR_BOX_BOTTOM = -NODE.top;

// Box of a node whose labels were not drawn yet.
export const DEFAULT_NODE_BOX = {
    x0: -NODE.halfWidth,
    x1: NODE.halfWidth,
    y0: NODE.top,
    y1: -NODE.top,
};

export const nodeBox = (d) => d._box || DEFAULT_NODE_BOX;

export { tierLabel };


// --- static structure -------------------------------------------------

const arcPath = d3.arc().innerRadius(NODE.arcRadius).outerRadius(NODE.arcRadius);

const machineIcon = (d) => {
    if (d.instance && d.instance.icon) return d.instance.icon;
    if (d.machine && d.machine.icon) return d.machine.icon;
    return constants.fallbackMachineIcon;
};

// Appends the parts of newly added nodes (`enter`: d3 enter selection of
// node <g>s) that don't change while the node exists.
export const buildNodes = (engine, enter) => {
    enter.append("rect").attr("class", "node-card").attr("rx", NODE.cornerRadius);
    // hover / selection outline (CSS shows it), same box as the card
    enter.append("rect").attr("class", "node-outline").attr("rx", NODE.cornerRadius + 3);
    // keyboard focus ring (CSS shows it on :focus-visible), further out
    enter.append("rect").attr("class", "node-focus-ring").attr("rx", NODE.cornerRadius + 6);

    enter
        .append("circle")
        .classed(constants.graphNodeClass, true)
        .attr("r", NODE.plateRadius);

    const machines = enter.filter((d) => !isLogisticOrContainer(d));
    machines.append("circle").attr("class", "efficiency-track").attr("r", NODE.arcRadius);
    machines.append("path").attr("class", constants.overclockedArcClass);

    enter
        .append("svg:image")
        .attr("class", (d) => (d.machine && d.machine.icon ? "machine-icon" : "dev-icon"))
        .attr("xlink:href", machineIcon)
        .attr("x", -NODE.iconSize / 2)
        .attr("y", -NODE.iconSize / 2)
        .attr("width", NODE.iconSize)
        .attr("height", NODE.iconSize);

    // byproduct badges, bottom-right of the plate
    machines.filter(isProducer).each(function (d) {
        const group = d3.select(this).append("g").attr("class", "byproduct-badges");
        (d.data.recipe.byproducts || []).forEach((byproduct, index) => {
            const cx = 28 - 24 * index;
            const cy = 28;
            group
                .append("circle")
                .attr("class", "badge-backdrop")
                .attr("cx", cx)
                .attr("cy", cy)
                .attr("r", 12);
            group
                .append("svg:image")
                .classed(constants.nodeProducesClass, true)
                .classed(constants.nodeByproductIconClass, true)
                .attr("xlink:href", byproduct.item.icon)
                .attr("x", cx - 10)
                .attr("y", cy - 10)
                .attr("width", 20)
                .attr("height", 20)
                .append("title")
                .text("Byproduct: " + byproduct.item.name);
        });
    });

    enter
        .append("g")
        .attr("class", "node-label")
        .attr("id", (d) => "node-level-accessor-" + d.id);
    enter.append("g").attr("class", "node-label-compact");
    enter.append("g").classed(constants.nodeRequirementsIconClass, true);

    // connect handle on the right (output) edge, shown on hover and
    // selection (canvas.css): dragging it draws a link like Shift-drag
    // (nodeActions.js node_pointer_down). The body is scaled up at the
    // lower zoom levels so it keeps a usable size on screen.
    // A machine with byproducts gets one handle per output item instead
    // (ports.js), showing the item's icon.
    enter.each(function (d) {
        const ports = outputPorts(d);
        const node = d3.select(this);
        if (!ports.length) {
            const handle = node
                .append("g")
                .attr("class", "connect-handle")
                .attr("transform", "translate(" + NODE.halfWidth + ",0)");
            const body = handle.append("g").attr("class", "connect-handle-body");
            body.append("circle").attr("class", "connect-handle-hit").attr("r", HANDLE.hitRadius);
            body.append("circle").attr("class", "connect-handle-dot").attr("r", HANDLE.radius);
            body.append("path").attr("class", "connect-handle-glyph").attr("d", HANDLE.glyph);
            return;
        }
        node.classed("multi-port", true);
        ports.forEach((port, index) => {
            const handle = node
                .append("g")
                .attr("class", "connect-handle output-port")
                .attr("data-item", port.itemId)
                .attr("transform", "translate(" + PORT_X + "," + portY(index, ports.length) + ")");
            handle.append("title").text("Drag to connect " + port.name);
            const body = handle.append("g").attr("class", "connect-handle-body");
            body.append("circle").attr("class", "connect-handle-hit").attr("r", PORT.hitRadius);
            body.append("circle").attr("class", "connect-handle-dot").attr("r", PORT.radius);
            body
                .append("svg:image")
                .attr("class", "output-port-icon")
                .attr("xlink:href", port.icon)
                .attr("x", -PORT.iconSize / 2)
                .attr("y", -PORT.iconSize / 2)
                .attr("width", PORT.iconSize)
                .attr("height", PORT.iconSize);
        });
    });
};

// Marks the output ports whose item a link already carries.
const renderPorts = (g, usedPorts) => {
    if (!usedPorts) return;
    g.selectAll(".output-port").classed("port-used", function () {
        return usedPorts.includes(Number(this.getAttribute("data-item")));
    });
};

// --- efficiency arc -----------------------------------------------------

// Ring around a machine: its efficiency (0..1) as a clockwise arc from the
// top, coloured by status; the empty track shows the rest.
const arcOf = (d) => ({
    efficiency: Math.max(0, Math.min(1, d.efficiency || 0)),
    status: efficiencyStatus(d.efficiency),
});

const renderEfficiencyArc = (g, { efficiency, status }) => {
    g.select("." + constants.overclockedArcClass)
        .attr("d", arcPath({ startAngle: 0, endAngle: efficiency * 2 * Math.PI }))
        .attr("class", constants.overclockedArcClass + " status-" + status);
};

// --- labels ---------------------------------------------------------------

// "Mk.1 · 134%" (machines), "Mk.1" (tiered logistics) or "".
const captionParts = (d) => {
    const tier = tierLabel(d.instance);
    const overclock = isLogisticOrContainer(d) ? null : Math.round(d.overclock ?? 100) + "%";
    return { tier, overclock };
};

// `geometry`: NODE or COMPACT.
const renderCaption = (label, { tier, overclock }, geometry = NODE) => {
    if (!tier && !overclock) return false;
    const text = appendText(label, {
        cls: "node-caption",
        y: geometry.captionY,
        size: geometry.captionSize,
        anchor: "middle",
    });
    if (tier) text.append("tspan").attr("class", "node-tier").text(tier);
    if (tier && overclock) text.append("tspan").text(" · ");
    if (overclock) {
        text.append("tspan")
            .classed(constants.overclockedTextClass, true)
            .text(overclock);
    }
    return true;
};

// Main output of a machine: { icon, perMinute } or null.
const mainOutput = (d) => {
    if (isLogisticOrContainer(d)) return null;
    const item = d.data && d.data.recipe ? d.data.recipe.item : null;
    const itemId = item ? item.id : Object.keys(d.itemsPerMinute || {})[0];
    if (itemId === undefined) return null;
    const icon = item ? item.icon : (d.itemIconLookup || {})[itemId];
    return { icon, perMinute: (d.itemsPerMinute || {})[itemId] || 0 };
};

const renderRate = (label, output, geometry = NODE) => {
    if (!output) return false;
    const text = formatRate(output.perMinute) + "/min";
    const iconGap = 4;
    const width = geometry.rateIconSize + iconGap + estimateWidth(text, geometry.rateSize);
    const x = -width / 2;
    if (output.icon) {
        label
            .append("svg:image")
            .attr("class", "node-rate-icon")
            .attr("xlink:href", output.icon)
            .attr("x", x)
            .attr("y", geometry.rateY - geometry.rateIconSize / 2)
            .attr("width", geometry.rateIconSize)
            .attr("height", geometry.rateIconSize);
    }
    appendText(label, {
        cls: "node-rate",
        x: x + geometry.rateIconSize + iconGap,
        y: geometry.rateY,
        size: geometry.rateSize,
        text,
    });
    return true;
};

// The compact label (mid zoom); returns the bottom of its card.
const renderCompactLabel = (label, vm) => {
    let bottom = FAR_BOX_BOTTOM;
    if (renderCaption(label, vm.caption, COMPACT)) {
        bottom = COMPACT.captionY + COMPACT.captionSize / 2 + COMPACT.bottomPadding;
    }
    if (renderRate(label, vm.output, COMPACT)) {
        bottom = COMPACT.rateY + COMPACT.rateSize / 2 + COMPACT.bottomPadding;
    }
    return Math.max(bottom, FAR_BOX_BOTTOM);
};

// Gap between the card and the focus ring, per zoom level (graph units):
// about 6px on screen, clear of the selection outline.
const FOCUS_RING_GAP = { far: 22, mid: 12, full: 8 };

// Sizes the card, outline and focus ring of a node to `box` (zoom level
// `level`).
const setCardBox = (g, { x0, y0, x1, y1 }, level) => {
    g.select(".node-card")
        .attr("x", x0)
        .attr("y", y0)
        .attr("width", x1 - x0)
        .attr("height", y1 - y0);
    g.select(".node-outline")
        .attr("x", x0 - 4)
        .attr("y", y0 - 4)
        .attr("width", x1 - x0 + 8)
        .attr("height", y1 - y0 + 8);
    const gap = FOCUS_RING_GAP[level] || FOCUS_RING_GAP.full;
    g.select(".node-focus-ring")
        .attr("x", x0 - gap)
        .attr("y", y0 - gap)
        .attr("width", x1 - x0 + 2 * gap)
        .attr("height", y1 - y0 + 2 * gap);
};

// Current box of a node for the zoom level, from its d._boxes.
const pickBox = (engine, d) => d._boxes[engine.zoomLevel] || d._boxes.full;

// After a zoom level change: every card takes the box of the new level and
// is marked for re-placing its belts (graphActions.js positionGraph).
export const applyNodeBoxes = (engine) => {
    engine.graphNodesGroup.selectAll(".node-data-class").each(function (d) {
        if (!d._boxes) return;
        const box = pickBox(engine, d);
        if (box === d._box) return;
        d._box = box;
        d._layoutDirty = true;
        setCardBox(d3.select(this), box, engine.zoomLevel);
    });
};

// Rows of a node: [{ key, icon, text, status }]. Machines list their inputs
// as "actual/max" (received / needed); splitters, mergers and containers
// list what passes through as "/min". Miners have none (their rate line
// says it all).
const rowsOf = (d) => {
    if (!d.itemIconLookup) return [];
    if (!isLogisticOrContainer(d) && !isProducer(d)) return [];
    const producer = isProducer(d);
    return Object.keys(d.itemThroughPut || {}).map((key) => {
        const item = d.itemThroughPut[key] || { actual: 0, max: 0 };
        const status = producer ? nodeItemStatus(item) : "ok";
        const glyph = status === "ok" ? "" : statusGlyph(status) + " ";
        return {
            key,
            icon: d.itemIconLookup[key],
            text: glyph + (producer ? formatThroughput(item) : formatRate(item.actual) + "/min"),
            status,
        };
    });
};

// Appends the rows from `y` on; returns the y of the last row (or null).
const renderRows = (label, rows, y) => {
    if (!rows.length) return null;
    const iconGap = 4;
    const width = Math.max(
        ...rows.map((row) => NODE.rowIconSize + iconGap + estimateWidth(row.text, NODE.rowSize)),
    );
    const x = -Math.min(width, 2 * NODE.halfWidth - 8) / 2;
    rows.forEach((row, index) => {
        const rowY = y + index * NODE.rowStep;
        label
            .append("svg:image")
            .classed(constants.nodeLimitingThroughputText, true)
            .attr("xlink:href", row.icon)
            .attr("x", x)
            .attr("y", rowY - NODE.rowIconSize / 2)
            .attr("width", NODE.rowIconSize)
            .attr("height", NODE.rowIconSize);
        appendText(label, {
            cls: constants.nodeLimitingThroughputText + " node-row status-" + row.status,
            x: x + NODE.rowIconSize + iconGap,
            y: rowY,
            size: NODE.rowSize,
            text: row.text,
        });
    });
    return y + (rows.length - 1) * NODE.rowStep;
};

// --- missing items -------------------------------------------------------

// Per side: which adjacency to read, the node's own item list and the
// matching list of the nodes on that side (`theirs`), where the arrow and
// the icons go (outside the card, top corners), and the tooltip of an icon.
const MISSING_ITEM_SIZE = 22;
const MISSING_ITEM_Y = NODE.top + 2;
const MISSING_ITEM_SIDES = {
    in: {
        neighbours: "nodeIn",
        own: "allowedIn",
        theirs: "allowedOut",
        arrowX: -NODE.halfWidth - 4 - MISSING_ITEM_SIZE,
        iconX: (index) => -NODE.halfWidth - 4 - MISSING_ITEM_SIZE * (index + 2) - 2 * index,
        tooltip: (name) => `Needs ${name}: click to connect`,
    },
    out: {
        neighbours: "nodeOut",
        own: "allowedOut",
        theirs: "allowedIn",
        arrowX: NODE.halfWidth + 4,
        iconX: (index) => NODE.halfWidth + 4 + MISSING_ITEM_SIZE * (index + 1) + 2 * index,
        tooltip: (name) => `Produces ${name}: click to connect`,
    },
};

// Distinct items missing on one side of a node: items the node accepts
// (in) / produces (out) that no connected node provides / takes, as
// [{ id, icon, name }] (one per icon).
const missingItemsOf = (engine, d, sideName) => {
    const side = MISSING_ITEM_SIDES[sideName];
    const remainingIds = (d[side.own] || []).slice();
    (engine[side.neighbours][d.id] || [])
        .map((node) => node[side.theirs])
        .flat(1)
        .forEach((id) => {
            spliceUtil(remainingIds, id);
        });
    const itemAccessor = engine.tables().item;
    const shownIcons = new Set();
    const items = [];
    remainingIds
        .map((item) => rowById(itemAccessor, item))
        .forEach((remaining) => {
            if (!remaining || shownIcons.has(remaining.icon)) return;
            shownIcons.add(remaining.icon);
            items.push({ id: remaining.id, icon: remaining.icon, name: remaining.name });
        });
    return items;
};

// Arrow + one icon per missing item on one side of a node. Clicking an icon
// opens the missing-item menu (MissingItemMenu.vue) listing the nodes it can
// be linked to.
const renderMissingItems = (engine, element, items, sideName) => {
    if (items.length === 0) return;
    const side = MISSING_ITEM_SIDES[sideName];

    element
        .append("svg:image")
        .attr("xlink:href", constants.missingItemsArrowIcon)
        .classed(constants.nodeRequirementsSubIconClass, true)
        .classed("missing-item-arrow", true)
        .attr("x", side.arrowX)
        .attr("y", MISSING_ITEM_Y)
        .attr("height", MISSING_ITEM_SIZE)
        .attr("width", MISSING_ITEM_SIZE);

    items.forEach((remaining, index) => {
        element
            .append("svg:image")
            .classed(constants.nodeRequirementsSubIconClass, true)
            .classed("missing-item-icon", true)
            .style("cursor", "pointer")
            .on("mousedown", function (event) {
                event.stopImmediatePropagation();
            })
            .on("click", function (event, d) {
                event.stopImmediatePropagation();
                open_missing_item_menu(engine, d, remaining.id, sideName, event);
            })
            .attr("xlink:href", remaining.icon)
            .attr("x", side.iconX(index))
            .attr("y", MISSING_ITEM_Y)
            .attr("height", MISSING_ITEM_SIZE)
            .attr("width", MISSING_ITEM_SIZE)
            .append("title")
            .text(side.tooltip(remaining.name));
    });
};

// --- per node ------------------------------------------------------------

// What the labels of node `d` show, as plain data: two nodes with equal
// view models (JSON) look the same.
export const nodeViewModel = (engine, d) => ({
    arc: isLogisticOrContainer(d) ? null : arcOf(d),
    caption: captionParts(d),
    output: mainOutput(d),
    rows: rowsOf(d),
    missingIn: missingItemsOf(engine, d, "in"),
    missingOut: missingItemsOf(engine, d, "out"),
    fluid: d.transportType === "pipe",
    // nothing can leave it (a sink storage): no connect handle
    noOutputs: !!d.instance && effectiveOutputSlots(d) === 0,
    // items of its output ports already on a link (ports.js)
    usedPorts: outputPorts(d).length
        ? [...claimedPortItems(engine, d)].sort((a, b) => a - b)
        : null,
    aria: nodeAriaLabel(d, (id) => {
        const row = rowById(engine.tables().item, Number(id));
        return row ? row.name : "item";
    }),
});

// Last view model drawn into a node's <g> (element -> { datum, key }).
const drawn = new WeakMap();

// Redraws everything of one node that depends on its tier, overclock,
// links and rates. `g` is the d3 selection of the node's <g>. Skips the
// node when what it shows hasn't changed since the last call; returns
// whether it redrew.
export const renderNodeLabel = (engine, g, d) => {
    const element = g.node();
    if (!element) return false;
    const vm = nodeViewModel(engine, d);
    const key = JSON.stringify(vm);
    const last = drawn.get(element);
    if (last && last.datum === d && last.key === key && d._box) return false;
    drawn.set(element, { datum: d, key });

    if (vm.arc) renderEfficiencyArc(g, vm.arc);
    g.select("." + constants.graphNodeClass).classed(constants.fluidLogisticNodeClass, vm.fluid);

    // an underfed input row, for the card's border when the rows are
    // hidden (mid / far zoom)
    g.classed("node-rows-under", vm.rows.some((row) => row.status === "under"));
    g.classed("no-outputs", vm.noOutputs);
    renderPorts(g, vm.usedPorts);
    g.attr("aria-label", vm.aria);

    const label = g.select(".node-label");
    label.selectAll("*").remove();

    let bottom = NODE.plateRadius + 6;
    let y = NODE.captionY;
    if (renderCaption(label, vm.caption)) {
        bottom = NODE.captionY + NODE.captionSize / 2;
        y = NODE.rateY;
    }
    if (renderRate(label, vm.output)) {
        bottom = NODE.rateY + NODE.rateSize / 2;
        y = NODE.rowStartY;
    } else if (y === NODE.rateY) {
        y = NODE.rateY + 1;
    }
    const lastRow = renderRows(label, vm.rows, y);
    if (lastRow !== null) bottom = lastRow + NODE.rowSize / 2;

    const compact = g.select(".node-label-compact");
    compact.selectAll("*").remove();
    const compactBottom = renderCompactLabel(compact, vm);

    const side = { x0: -NODE.halfWidth, x1: NODE.halfWidth, y0: NODE.top };
    d._boxes = {
        far: { ...side, y1: FAR_BOX_BOTTOM },
        mid: { ...side, y1: compactBottom },
        full: { ...side, y1: bottom + NODE.bottomPadding },
    };
    const box = pickBox(engine, d);
    // a new card size moves the ends of its belts (graphActions.js
    // positionGraph)
    if (!d._box || d._box.y1 !== box.y1) d._layoutDirty = true;
    d._box = box;
    setCardBox(g, box, engine.zoomLevel);

    const missing = g.select("." + constants.nodeRequirementsIconClass);
    missing.selectAll("*").remove();
    renderMissingItems(engine, missing, vm.missingIn, "in");
    renderMissingItems(engine, missing, vm.missingOut, "out");
    return true;
};

// renderNodeLabel for every node of the graph.
export const renderNodeLabels = (engine) => {
    engine.graphNodesGroup.selectAll(".node-data-class").each(function (d) {
        renderNodeLabel(engine, d3.select(this), d);
    });
};

// The <g> of node `d`.
export const nodeElement = (engine, d) =>
    engine.graphNodesGroup.selectAll(".node-data-class").filter((n) => n === d);
