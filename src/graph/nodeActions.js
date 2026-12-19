import constants from "./constants";
import { addPath, removePath } from "./edgeActions";
import * as d3 from "d3";
import { spliceUtil } from "./util";
import { selectNode, toggleNodeSelection, unselectNode } from "./selection";

import { isStorageSink } from "./storage";
import { isLogisticOrContainer } from "./nodeKinds";
import { rowById } from "./tableIndex";
import { appendOutlinedText } from "./render/outlinedText";
import { compareThroughput, renderThroughputRows } from "./render/throughput";

const hasId = (node) => Number.isFinite(node.id);

// First id not used by any node (0 for an empty graph). Nodes without a
// numeric id are ignored here and get one from assignMissingIds.
export const nextFreeId = (nodes) =>
    nodes.reduce((next, node) => (hasId(node) ? Math.max(next, node.id + 1) : next), 0);

// Gives every node lacking a numeric id a fresh one, starting at engine.id.
export const assignMissingIds = (engine, nodes) => {
    nodes.forEach((node) => {
        if (!hasId(node)) node.id = engine.id++;
    });
};

// a sink storage is a dead end: it has no outputs
export const effectiveOutputSlots = (node) =>
    isStorageSink(node)
        ? 0
        : Math.max(node.instance.output_slots, (node.allowedOut || []).length);

export const add_node = (engine, d) => {
    // Pan/zoom currently drawn: zoom_actions sets svgGroup's transform to
    // "translate(x,y) scale(k)" (no transform yet on a fresh graph).
    const transform = engine.svgGroup.node().transform.baseVal.consolidate();
    const { a: k = 1, e: tx = 0, f: ty = 0 } = transform ? transform.matrix : {};

    const bodyEl = engine.svgElement.parentElement;
    const width = bodyEl.clientWidth;
    const height = bodyEl.clientHeight;

    // Canvas coordinates of the middle of the view.
    const viewCenter = [(0.5 * width - tx) / k, (0.5 * height - ty) / k];

    if (!hasId(d)) d.id = engine.id++;
    d.x = d.x || 0;
    d.y = d.y || 0;

    d.fx = viewCenter[0];
    d.fy = viewCenter[1];

    d.overclock = d.overclock || 100;
    engine.graphData.nodes.push(d);
    engine.updateGraphHelper();
};

export const delete_node = (engine, node) => {
    unselectNode(engine, node);

    const toSplice = engine.graphData.links.filter(function (l) {
        return l.source.id === node.id || l.target.id === node.id;
    });

    toSplice.map(function (l) {
        removePath(engine, l);
    });
    spliceUtil(engine.graphData.nodes, node);
};

export const duplicate_node = (engine, original) => {
    const clone = {
        id: engine.id++,
        x: (original.x || 0) + constants.duplicateOffset,
        y: (original.y || 0) + constants.duplicateOffset,
        fx: (original.fx ?? original.x ?? 0) + constants.duplicateOffset,
        fy: (original.fy ?? original.y ?? 0) + constants.duplicateOffset,
        data: original.data,
        machine: original.machine,
        instance: original.instance,
        upgradeTypes: original.upgradeTypes,
        allowedIn: (original.allowedIn || []).slice(),
        allowedOut: (original.allowedOut || []).slice(),
        overclock: original.overclock,
    };

    if (original.infiniteSource) {
        clone.infiniteSource = true;
        clone.quantityPerInfinite = original.quantityPerInfinite;
        clone.timePerInfinite = original.timePerInfinite;
        clone.allowedInClobbered = (original.allowedInClobbered || []).slice();
    }

    if (original.storage) {
        clone.storage = { ...original.storage };
        clone.containedItems = clone.storage.itemId != null
            ? (original.containedItems || []).slice()
            : [];
        if (clone.storage.itemId != null && original.transportType) {
            clone.transportType = original.transportType;
        }
    }

    engine.graphData.nodes.push(clone);
    engine.updateGraphHelper();
    return clone;
};

// The tier `step` places (+1 up, -1 down) from the current one of a node
// or link, or null when there is none.
export const adjacentTier = (node, step) => {
    if (!node.upgradeTypes) return null;
    const index = node.upgradeTypes.indexOf(node.instance) + step;
    if (index < 0 || index >= node.upgradeTypes.length) return null;
    return node.upgradeTypes[index];
};

export const can_upgrade_tier = (node) =>
    !!node.upgradeTypes &&
    node.upgradeTypes.indexOf(node.instance) + 1 < node.upgradeTypes.length;

export const can_downgrade_tier = (node) =>
    !!node.upgradeTypes && node.upgradeTypes.indexOf(node.instance) > 0;

export const upgrade_node_tier = (node) => {
    if (!can_upgrade_tier(node)) return false;
    const index = node.upgradeTypes.indexOf(node.instance);
    node.instance = node.upgradeTypes[index + 1];
    return true;
};

export const downgrade_node_tier = (node) => {
    if (!can_downgrade_tier(node)) return false;
    const index = node.upgradeTypes.indexOf(node.instance) - 1;
    node.instance = node.upgradeTypes[index];
    return true;
};

export const node_clicked = (engine, d, event) => {
    const ev = event;
    if (ev && (ev.ctrlKey || ev.metaKey || ev.shiftKey)) {
        toggleNodeSelection(engine, d);
    } else {
        selectNode(engine, d);
    }
};

export const open_context_menu = (engine, node, event) => {
    engine.setState({
        contextMenu: {
            node,
            x: event.clientX,
            y: event.clientY,
        },
    });
};

export const close_context_menu = (engine) => {
    engine.setState({ contextMenu: null });
};

// `element` is the node's <g> element.
export const node_mouse_over = (engine, d, element) => {
    engine.interaction.mouseOverNode = d;
    d3.select(element).classed(constants.graphNodeHoverClass, true);
};

export const node_mouse_out = (engine, element) => {
    engine.interaction.mouseOverNode = null;
    d3.select(element).classed(constants.graphNodeHoverClass, false);
};

export const node_mouse_down = (engine, d, element, event) => {
    if (event.shiftKey) {
        engine.interaction.shiftHeld = true;
        engine.interaction.sourceId = d.id;
    } else {
        d3.select(element).classed(constants.graphNodeGrabbedClass, true);
    }
};

export const node_mouse_up = (engine) => {
    // Only triggered if it's not a drag
    engine.interaction.shiftHeld = false;
};

const overClockCalculation = (d, percentage_metric, offset, endOffsetRaw) => {
    const endOffset = endOffsetRaw + offset;
    const percentage = d[percentage_metric] * 100 || 0;
    const arc = d3.arc().innerRadius(50).outerRadius(50);

    const m = (endOffset - offset) / 100;
    const b = offset;

    const start = (b / 180) * Math.PI;
    const end = ((m * percentage + b) / 180) * Math.PI;
    return arc({ startAngle: start, endAngle: end });
};

// Efficiency arc around machine nodes: d.efficiency (0..1) drawn from
// `offset` degrees over `endOffset` degrees.
const EFFICIENCY_ARC = { metric: "efficiency", offset: 59, endOffset: 322 };

export const addEfficiencyArc = (engine, parent) => {
    parent
        .append("path")
        .filter(function (d) {
            return !isLogisticOrContainer(d);
        })
        .attr("class", constants.overclockedArcClass)
        .attr("fill", "none")
        .attr("stroke-width", 8);

    repaintEfficiencyArcs(engine);
};

// Red (0%) -> yellow (50%) -> green (100%) hex colour of a percentage.
const perc2color = (perc) => {
    let r;
    let g;
    const b = 0;
    if (perc < 50) {
        r = 255;
        g = Math.round(5.1 * perc);
    } else {
        g = 255;
        r = Math.round(510 - 5.1 * perc);
    }
    const h = r * 0x10000 + g * 0x100 + b * 0x1;
    return "#" + ("000000" + h.toString(16)).slice(-6);
};

// Redraws the efficiency arcs of every node from the last analysis.
export const repaintEfficiencyArcs = (engine) => {
    const { metric: percentage_metric, offset, endOffset } = EFFICIENCY_ARC;
    engine.graphNodesGroup
        .selectAll("." + constants.overclockedArcClass)
        .attr("d", function (d) {
            return overClockCalculation(
                d,
                percentage_metric,
                offset,
                endOffset,
            );
        })
        .attr("stroke", function (d) {
            return perc2color(100 * (d[percentage_metric] || 0));
        });
};

export const addNodeImage = (parent) => {
    parent
        .append("svg:image")
        .attr("class", function (d) {
            if (d.machine && d.machine.icon) {
                return "machine-icon";
            }
            return "dev-icon";
        })
        .attr("xlink:href", function (d) {
            if (d.instance && d.instance.icon) {
                return d.instance.icon;
            }
            if (d.machine && d.machine.icon) {
                return d.machine.icon;
            }
            return constants.fallbackMachineIcon;
        })
        .attr("x", () => -50)
        .attr("y", () => -50)
        .attr("height", 100)
        .attr("width", 100);
};

// Refreshes the overclock label of every node.
export const updateAllOverclockCalculations = (engine) => {
    updateOverclock(
        engine.graphNodesGroup.selectAll("." + constants.overclockedTextClass),
    );
};

// The tier label group of a node, or the label group of a link.
export const tierLabelElement = (engine, nodeOrLink) =>
    nodeOrLink.source
        ? engine.graphLinksGroup.select(
            "#path-parent" + nodeOrLink.source.id + "-" + nodeOrLink.target.id,
        )
        : engine.graphNodesGroup.select("#node-level-accessor-" + nodeOrLink.id);

// The overclock label of a node.
export const overclockLabelElement = (engine, node) =>
    engine.graphNodesGroup.select("#node-overclock-accessor-" + node.id);

// Mouse wheel on node `d` (its <g> element `element`): +-1 overclock,
// wrapping within constants.minOverclock..maxOverclock.
export const adjustOverclock = (d, element, event) => {
    event.stopImmediatePropagation();
    let roughEstimate = -1;

    if (event.deltaY < 0) {
        roughEstimate = 1;
    }

    d.overclock = d.overclock + roughEstimate;
    // wrap around within minOverclock..maxOverclock
    const overclockSteps = constants.maxOverclock - constants.minOverclock + 1;
    if (d.overclock < constants.minOverclock) {
        d.overclock = overclockSteps + d.overclock;
    } else if (d.overclock > constants.maxOverclock) {
        d.overclock = d.overclock - overclockSteps;
    }
    updateOverclock(
        d3.select(element).select("." + constants.overclockedTextClass),
    );
};

// Sets the overclock of `d` and refreshes its label `textElement`.
export const applyOverclock = (d, overclock, textElement) => {
    d.overclock = overclock;
    updateOverclock(textElement);
};

export const updateOverclock = function (textElement) {
    textElement.text(function (d) {
        return Math.round(d.overclock);
    });
};

export const updateNodeTier = function (textElement) {
    textElement.text(function (d) {
        let name = d.instance.machine_version.representation;
        // process.env.NODE_ENV is statically replaced by Vite
        // eslint-disable-next-line no-undef
        if (process.env.NODE_ENV && process.env.NODE_ENV !== "production") {
            name += d.id ? "(" + d.id + ")" : "";
        }
        return name;
    });
};

// Per side: which adjacency to read, the node's own item list and the
// matching list of the nodes on that side (`theirs`), where the arrow and
// the icons go, and how a click on a missing item connects a node.
const MISSING_ITEM_SIDES = {
    in: {
        neighbours: "nodeIn",
        own: "allowedIn",
        theirs: "allowedOut",
        freeSlots: "open_out_slot",
        arrow: { x: -56 - 25, y: 3 },
        iconX: (index) => -58 - 28 - 28 - 28 * index,
        iconY: 3,
        connect: (engine, node, other) => addPath(engine, other, node),
    },
    out: {
        neighbours: "nodeOut",
        own: "allowedOut",
        theirs: "allowedIn",
        freeSlots: "open_in_slots",
        arrow: { x: 58, y: -28 },
        iconX: (index) => 85 + 28 * index,
        iconY: -28,
        connect: (engine, node, other) => addPath(engine, node, other),
    },
};

// Arrow + one icon per distinct missing item on one side of a node: items
// the node accepts (in) / produces (out) that no connected node provides /
// takes. Clicking an icon links the node to the first node that can.
const renderMissingItems = (engine, element, d, sideName) => {
    const side = MISSING_ITEM_SIDES[sideName];
    const remainingIds = d[side.own].slice();
    (engine[side.neighbours][d.id] || [])
        .map((node) => node[side.theirs])
        .flat(1)
        .forEach((id) => {
            spliceUtil(remainingIds, id);
        });
    if (remainingIds.length === 0) return;

    element
        .append("svg:image")
        .attr("xlink:href", () => constants.missingItemsArrowIcon)
        .classed(constants.nodeRequirementsSubIconClass, true)
        .attr("x", () => side.arrow.x)
        .attr("y", () => side.arrow.y)
        .attr("height", 25)
        .attr("width", 25);

    const itemAccessor = engine.tables().item;
    const shownIcons = new Set();
    let index = 0;
    remainingIds
        .map((item) => rowById(itemAccessor, item))
        .forEach((remaining) => {
            if (shownIcons.has(remaining.icon)) {
                return;
            }
            shownIcons.add(remaining.icon);
            element
                .append("svg:image")
                .classed(constants.nodeRequirementsSubIconClass, true)
                .on("mousedown", function (event) {
                    event.stopImmediatePropagation();
                })
                .on("click", function (event, d) {
                    const other = engine.graphData.nodes.find(
                        (node) =>
                            node.id !== d.id &&
                            node[side.freeSlots] > 0 &&
                            node[side.theirs].includes(remaining.id),
                    );
                    const thisNode = engine.graphData.nodes.find(
                        (node) => node.id === d.id,
                    );
                    if (other) {
                        side.connect(engine, thisNode, other);
                    }
                    event.stopImmediatePropagation();
                })
                .attr("xlink:href", () => remaining.icon)
                .attr("x", () => side.iconX(index++))
                .attr("y", () => side.iconY)
                .attr("height", 25)
                .attr("width", 25);
        });
};

export const updateComponents = (engine, elementsToUpdate) => {
    elementsToUpdate.each(function (d) {
        const element = d3.select(this);
        element
            .selectAll("." + constants.nodeRequirementsSubIconClass)
            .remove();
        renderMissingItems(engine, element, d, "in");
        renderMissingItems(engine, element, d, "out");
    });
};

// Items/min label above a node: its main product, or the sum of everything
// it outputs when it has no recipe product (containers, splitters...).
const producedPerMinuteLabel = (d) => {
    let combinedSum = 0;
    const mainItem = d.data && d.data.recipe && d.data.recipe.item;
    if (mainItem) {
        combinedSum = (d.itemsPerMinute || {})[mainItem.id] || 0;
    } else {
        Object.keys(d.itemsPerMinute || {}).forEach((item) => {
            combinedSum += d.itemsPerMinute[item];
        });
    }
    return (Math.round(combinedSum * 100) / 100 || 0) + "/m";
};

// Node rows: white when balanced, gold below max, light coral above.
const nodeThroughputStatus = (item) => {
    const cmp = compareThroughput(item);
    if (cmp === 0) return { color: "white", problem: false };
    return { color: cmp < 0 ? "gold" : "LightCoral", problem: true };
};

// Enter: label groups and the static recipe icons of newly added nodes,
// then refreshes the labels of every node (updateNodeLabels).
export const insertComponents = (engine, parentElement) => {
    parentElement
        .append("g")
        .classed(constants.nodeRequirementsIconClass, true)
        .each(function (d) {
            if (isLogisticOrContainer(d)) return; // icons set by updateNodeLabels
            const group = d3.select(this);
            group
                .append("svg:image")
                .classed(constants.nodeProducesClass, true)
                .attr("xlink:href", (d) => d.data.recipe.item.icon)
                .attr("x", () => -55)
                .attr("y", () => 18)
                .attr("height", 40)
                .attr("width", 40);

            (d.data.recipe.byproducts || []).forEach((byproduct, index) => {
                group
                    .append("svg:image")
                    .classed(constants.nodeProducesClass, true)
                    .classed(constants.nodeByproductIconClass, true)
                    .attr("xlink:href", byproduct.item.icon)
                    .attr("x", () => -18 + 26 * index)
                    .attr("y", () => 42)
                    .attr("height", 24)
                    .attr("width", 24);
            });
        });
    parentElement.append("g").classed(constants.nodeSurplusIconClass, true);
    parentElement
        .append("g")
        .classed(constants.nodeLimitingThroughputClass, true);

    updateNodeLabels(engine);
};

// Update: the labels of every node of the graph that depend on its links
// and the last analysis (contained items of splitters/mergers/containers,
// items/min, throughput rows, missing-item icons).
const updateNodeLabels = (engine) => {
    const nodesGroup = engine.graphNodesGroup;

    nodesGroup
        .selectAll("." + constants.nodeRequirementsIconClass)
        .filter((d) => isLogisticOrContainer(d))
        .each(function (d) {
            const nodeThis = d3.select(this);
            nodeThis.selectAll("." + constants.nodeProducesClass).remove();
            const outputtedItems = new Set();
            let i = 0;
            (d.containedItems || []).forEach((containedItem, index) => {
                if (outputtedItems.has(containedItem.icon)) {
                    return;
                }
                outputtedItems.add(containedItem.icon);
                nodeThis
                    .append("svg:image")
                    .classed(constants.nodeProducesClass, true)
                    .attr("xlink:href", (d) => d.containedItems[index].icon)
                    .attr("x", () => -55)
                    .attr("y", () => 18 + 30 * i++)
                    .attr("height", 40)
                    .attr("width", 40);
            });
        });

    nodesGroup
        .selectAll("." + constants.nodeSurplusIconClass)
        .each(function (d) {
            const nodeThis = d3.select(this);
            nodeThis.selectAll("." + constants.nodeProducesPerMinText).remove();

            appendOutlinedText(nodeThis, {
                className: constants.nodeProducesPerMinText,
                anchor: "end",
                fill: "white",
                attrs: { x: -5, y: -37, "font-size": 30 },
                text: producedPerMinuteLabel(d),
            });
        });

    nodesGroup
        .selectAll("." + constants.nodeLimitingThroughputClass)
        .each(function (d) {
            const nodeThis = d3.select(this);
            nodeThis
                .selectAll("." + constants.nodeLimitingThroughputText)
                .remove();

            renderThroughputRows(nodeThis, d, {
                status: nodeThroughputStatus,
                problemPrefix: "node",
                imageClass: constants.nodeLimitingThroughputText,
                textClass: constants.nodeLimitingThroughputText,
                imageAttrs: (key, index) => ({
                    x: -49 + 35,
                    y: 59 + index * 20,
                    height: 20,
                    width: 20,
                }),
                textAttrs: (key, index) => ({
                    x: -25 + 35,
                    y: 68 + index * 20,
                    "font-size": 20,
                }),
            });
        });

    updateComponents(
        engine,
        nodesGroup.selectAll("." + constants.nodeRequirementsIconClass),
    );
};

export const updateNodeTierExternal = function (el, x = 35, y = 35) {
    el.selectAll("." + constants.nodeVersionTextClass).remove();

    const { outline, fill } = appendOutlinedText(el, {
        className: constants.nodeVersionTextClass,
        anchor: "middle",
        fill: "white",
        attrs: { x, y, "font-size": 30 },
    });
    updateNodeTier(outline);
    updateNodeTier(fill);
};

export const insertNodeTier = (gEl) => {
    const el = gEl.append("g").attr("id", function (d) {
        return "node-level-accessor-" + d.id;
    });
    updateNodeTierExternal(el);
};

export const insertNodeOverclock = (gEl) => {
    const el = gEl
        .filter(function (d) {
            return !isLogisticOrContainer(d);
        })
        .append("g")
        .attr("text-anchor", "middle")
        .attr("dy", 0);

    el.append("circle")
        .attr("r", 17)
        .attr("fill", "#FFFFFF")
        .attr("cx", 32)
        .attr("cy", -38)
        .attr("stroke", "black")
        .attr("stroke-width", 1);

    const tspan = el
        .append("text")
        .attr("fill", "black")
        .attr("class", "overclockFont")
        .classed(constants.overclockedTextClass, true)
        .attr("x", 32)
        .attr("dy", -32)
        .attr("font-size", 20)
        .attr("id", function (d) {
            return "node-overclock-accessor-" + d.id;
        });

    updateOverclock(tspan);
};
