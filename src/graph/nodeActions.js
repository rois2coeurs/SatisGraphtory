import constants from "./constants";
import { addPath, removePath } from "./edgeActions";
import * as d3 from "d3";
import { deselect_path_and_nodes } from "./graphActions";
import { spliceUtil } from "./util";
import { syncSelectionClasses, toggleNodeSelection, unselectNode } from "./selection";

import { parseSvg } from "d3-interpolate/src/transform/parse";
import { isStorageSink } from "./storage";
import { isLogisticOrContainer } from "./nodeKinds";
import { rowById } from "./tableIndex";

const hasId = (node) => Number.isFinite(node.id);

// First id not used by any node (0 for an empty graph). Nodes without a
// numeric id are ignored here and get one from assignMissingIds.
export const nextFreeId = (nodes) =>
    nodes.reduce((next, node) => (hasId(node) ? Math.max(next, node.id + 1) : next), 0);

// Gives every node lacking a numeric id a fresh one, starting at t.id.
export const assignMissingIds = (nodes, t) => {
    nodes.forEach((node) => {
        if (!hasId(node)) node.id = t.id++;
    });
};

// a sink storage is a dead end: it has no outputs
export const effectiveOutputSlots = (node) =>
    isStorageSink(node)
        ? 0
        : Math.max(node.instance.output_slots, (node.allowedOut || []).length);

export const add_node = (d, t) => {
    const zoomData = parseSvg(d3.select("#svgGroup").attr("transform"));

    var viewCenter = [];

    const bodyEl = document.getElementById("svgParent");
    const width = bodyEl.clientWidth;
    const height = bodyEl.clientHeight;

    viewCenter[0] =
        0.5 * (width / zoomData.scaleX) - zoomData.translateX / zoomData.scaleX;
    viewCenter[1] =
        0.5 * (height / zoomData.scaleY) -
        zoomData.translateY / zoomData.scaleY;

    if (!hasId(d)) d.id = t.id++;
    d.x = d.x || 0;
    d.y = d.y || 0;

    d.fx = viewCenter[0];
    d.fy = viewCenter[1];

    d.overclock = d.overclock || 100;
    t.graphData.nodes.push(d);
    t.updateGraphHelper();
};

export const delete_node = function (node, t) {
    if (t.state.selectedNode === node) {
        remove_select_from_nodes(t);
    }
    unselectNode(t, node);

    const toSplice = t.graphData.links.filter(function (l) {
        return l.source.id === node.id || l.target.id === node.id;
    });

    toSplice.map(function (l) {
        removePath(l, t);
    });
    spliceUtil(t.graphData.nodes, node);
};

export const duplicate_node = (original, t) => {
    const clone = {
        id: t.id++,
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

    t.graphData.nodes.push(clone);
    t.updateGraphHelper();
    return clone;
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

export const select_node = function (node, t) {
    // clicking the only selected node again deselects it
    const wasOnlySelection = t.selection.size === 1 && t.selection.has(node);
    deselect_path_and_nodes(t);
    if (!wasOnlySelection) {
        t.selection.add(node);
        t.setState({ selectedNode: node, selectedCount: 1 });
        syncSelectionClasses(t);
    }
};

export const node_clicked = function (d, t) {
    const ev = d3.event;
    if (ev && (ev.ctrlKey || ev.metaKey || ev.shiftKey)) {
        toggleNodeSelection(t, d);
    } else {
        select_node(d, t);
    }
};

export const open_context_menu = function (node, t) {
    t.setState({
        contextMenu: {
            node,
            x: d3.event.clientX,
            y: d3.event.clientY,
        },
    });
};

export const close_context_menu = function (t) {
    t.setState({ contextMenu: null });
};

export const remove_select_from_nodes = function (graphSvg) {
    d3.selectAll("." + constants.selectedNodeClass)
        .classed(constants.selectedNodeClass, false)
        .classed(constants.graphNodeGrabbedClass, false);
    if (graphSvg.selection) graphSvg.selection.clear();
    graphSvg.setState({ selectedNode: null, selectedCount: 0 });
};

export const node_mouse_over = function (d, graphSvg) {
    graphSvg.setState({ mouseOverNode: d3.select(this).datum() });
    d3.select(this).classed(constants.graphNodeHoverClass, true);
};

export const node_mouse_out = function (d, graphSvg) {
    graphSvg.setState({ mouseOverNode: null });
    d3.select(this).classed(constants.graphNodeHoverClass, false);
};

export const node_mouse_down = function (d, graphSvg) {
    if (d3.event.shiftKey) {
        graphSvg.setState({
            shiftHeld: true,
            sourceId: d3.select(this).datum().id,
        });
    } else {
        d3.select(this).classed(constants.graphNodeGrabbedClass, true);
    }
};

export const node_mouse_up = function (d, graphSvg) {
    // Only triggered if it's not a drag
    graphSvg.setState({ shiftHeld: false });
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

export const addEfficiencyArc = (
    parent,
    percentage_metric,
    offset,
    endOffset,
) => {
    parent
        .append("path")
        .filter(function (d) {
            return !isLogisticOrContainer(d);
        })
        .attr("class", constants.overclockedArcClass)
        .attr("fill", "none")
        .attr("stroke-width", 8);

    editEfficiencyArc(percentage_metric, offset, endOffset);
};

export const editEfficiencyArc = (percentage_metric, offset, endOffset) => {
    d3.selectAll("." + constants.overclockedArcClass)
        .attr("d", function (d) {
            return overClockCalculation(
                d,
                percentage_metric,
                offset,
                endOffset,
            );
        })
        .attr("stroke", function (d) {
            function perc2color(perc) {
                var r,
                    g,
                    b = 0;
                if (perc < 50) {
                    r = 255;
                    g = Math.round(5.1 * perc);
                } else {
                    g = 255;
                    r = Math.round(510 - 5.1 * perc);
                }
                var h = r * 0x10000 + g * 0x100 + b * 0x1;
                return "#" + ("000000" + h.toString(16)).slice(-6);
            }

            const p = 100 * (d[percentage_metric] || 0);
            return perc2color(p);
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
            return "https://raw.githubusercontent.com/rhocode/rhocode.github.io/master/img/satoolsfactory_icons/Smelter.png";
        })
        .attr("x", () => -50)
        .attr("y", () => -50)
        .attr("height", 100)
        .attr("width", 100);
};

export const updateAllOverclockCalculations = () => {
    updateOverclock(d3.selectAll("." + constants.overclockedTextClass));
};

export const wheelZoomCalculation = function (
    d,
    overclockOverride = null,
    selectedElem = null,
) {
    if (overclockOverride === null) {
        d3.event.stopImmediatePropagation();
        let roughEstimate = -1;

        if (d3.event.deltaY < 0) {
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
            d3.select(this).select("." + constants.overclockedTextClass),
        );
    } else {
        d.overclock = overclockOverride;
        updateOverclock(selectedElem);
    }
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

export const updateComponents = function (elementsToUpdate) {
    const t = this;
    const itemAccessor = t.props.parentAccessor.state.recipe.item;
    elementsToUpdate.each(function (d) {
        const allowedInRemaining = d.allowedIn.slice();
        const provided = t.nodeIn[d.id] || [];
        const actualIn = provided.map((node) => node.allowedOut).flat(1);

        actualIn.forEach((id) => {
            spliceUtil(allowedInRemaining, id);
        });

        const element = d3.select(this);

        element
            .selectAll("." + constants.nodeRequirementsSubIconClass)
            .remove();

        if (allowedInRemaining.length > 0) {
            element
                .append("svg:image")
                .attr(
                    "xlink:href",
                    () =>
                        "https://raw.githubusercontent.com/rhocode/rhocode.github.io/master/img/satoolsfactory_icons/arrow.png",
                )
                .classed(constants.nodeRequirementsSubIconClass, true)
                .attr("x", () => -56 - 25)
                .attr("y", () => 3)
                .attr("height", 25)
                .attr("width", 25);
            const fetchRemainingIn = allowedInRemaining.map(
                (item) => rowById(itemAccessor, item),
            );

            const outputtedItems = new Set();

            let index = 0;
            fetchRemainingIn.forEach((remaining) => {
                if (outputtedItems.has(remaining.icon)) {
                    return;
                }
                outputtedItems.add(remaining.icon);
                element
                    .append("svg:image")
                    .classed(constants.nodeRequirementsSubIconClass, true)
                    .on("mousedown", function (_d) {
                        d3.event.stopImmediatePropagation();
                    })
                    .on("click", function (d) {
                        const findSuitableSource = t.graphData.nodes.filter(
                            (node) =>
                                node.id !== d.id &&
                                node.open_out_slot > 0 &&
                                node.allowedOut.includes(remaining.id),
                        );
                        const thisNode = t.graphData.nodes.filter(
                            (node) => node.id === d.id,
                        );
                        if (findSuitableSource.length > 0) {
                            addPath(t, findSuitableSource[0], thisNode[0]);
                        }
                        d3.event.stopImmediatePropagation();
                    })
                    .attr("xlink:href", () => remaining.icon)
                    .attr("x", () => -58 - 28 - 28 - 28 * index++)
                    .attr("y", () => 3)
                    .attr("height", 25)
                    .attr("width", 25);
            });
        }
        const allowedOutRemaining = d.allowedOut.slice();
        const provides = t.nodeOut[d.id] || [];
        const actualOut = provides.map((node) => node.allowedIn).flat(1);
        actualOut.forEach((id) => {
            spliceUtil(allowedOutRemaining, id);
        });

        if (allowedOutRemaining.length > 0) {
            element
                .append("svg:image")
                .attr(
                    "xlink:href",
                    () =>
                        "https://raw.githubusercontent.com/rhocode/rhocode.github.io/master/img/satoolsfactory_icons/arrow.png",
                )
                .classed(constants.nodeRequirementsSubIconClass, true)
                .attr("x", () => 58)
                .attr("y", () => -28)
                .attr("height", 25)
                .attr("width", 25);
            const fetchRemainingOut = allowedOutRemaining.map(
                (item) => rowById(itemAccessor, item),
            );

            const outputtedItemsIn = new Set();

            let index = 0;
            fetchRemainingOut.forEach((remaining) => {
                if (outputtedItemsIn.has(remaining.icon)) {
                    return;
                }
                outputtedItemsIn.add(remaining.icon);
                element
                    .append("svg:image")
                    .classed(constants.nodeRequirementsSubIconClass, true)
                    .on("mousedown", function (_d) {
                        d3.event.stopImmediatePropagation();
                    })
                    .on("click", function (d) {
                        const findSuitableTarget = t.graphData.nodes.filter(
                            (node) =>
                                node.id !== d.id &&
                                node.open_in_slots > 0 &&
                                node.allowedIn.includes(remaining.id),
                        );
                        const thisNode = t.graphData.nodes.filter(
                            (node) => node.id === d.id,
                        );
                        if (findSuitableTarget.length > 0) {
                            addPath(t, thisNode[0], findSuitableTarget[0]);
                        }
                        d3.event.stopImmediatePropagation();
                    })
                    .attr("xlink:href", () => remaining.icon)
                    .attr("x", () => 85 + 28 * index++)
                    .attr("y", () => -28)
                    .attr("height", 25)
                    .attr("width", 25);
            });
        }
    });
};

export const forceUpdateComponentLabel = function () {
    updateComponents.call(
        this,
        d3.selectAll("." + constants.nodeRequirementsIconClass),
    );
};

export const insertComponents = function (parentElement) {
    const el1 = parentElement
        .append("g")
        .classed(constants.nodeRequirementsIconClass, true);

    el1.each(function (d) {
        if (isLogisticOrContainer(d)) {
            // save this for later...
        } else {
            d3.select(this)
                .append("svg:image")
                .classed(constants.nodeProducesClass, true)
                .attr("xlink:href", (d) => d.data.recipe.item.icon)
                .attr("x", () => -55)
                .attr("y", () => 18)
                .attr("height", 40)
                .attr("width", 40);

            (d.data.recipe.byproducts || []).forEach((byproduct, index) => {
                d3.select(this)
                    .append("svg:image")
                    .classed(constants.nodeProducesClass, true)
                    .classed(constants.nodeByproductIconClass, true)
                    .attr("xlink:href", byproduct.item.icon)
                    .attr("x", () => -18 + 26 * index)
                    .attr("y", () => 42)
                    .attr("height", 24)
                    .attr("width", 24);
            });
        }
    });

    d3.selectAll("." + constants.nodeRequirementsIconClass).each(function (d) {
        if (isLogisticOrContainer(d)) {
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
        }
    });

    parentElement.append("g").classed(constants.nodeSurplusIconClass, true);

    d3.selectAll("." + constants.nodeSurplusIconClass).each(function (d) {
        const nodeThis = d3.select(this);
        nodeThis.selectAll("." + constants.nodeProducesPerMinText).remove();

        nodeThis
            .append("text")
            .attr("fill", "white")
            .attr("class", "overclockFont")
            .classed(constants.nodeProducesPerMinText, true)
            .style("text-anchor", "end")
            .style("dominant-baseline", "central")
            .attr("stroke", "black")
            .attr("stroke-width", 4)
            .attr("x", -5)
            .attr("y", -37)
            .attr("font-size", 30)
            .text(function (_d) {
                let combinedSum = 0;
                const mainItem =
                    d.data && d.data.recipe && d.data.recipe.item;
                if (mainItem) {
                    combinedSum = (d.itemsPerMinute || {})[mainItem.id] || 0;
                } else {
                    Object.keys(d.itemsPerMinute || {}).forEach((item) => {
                        combinedSum += d.itemsPerMinute[item];
                    });
                }

                return (Math.round(combinedSum * 100) / 100 || 0) + "/m";
            });

        nodeThis
            .append("text")
            .attr("fill", "white")
            .attr("class", "overclockFont")
            .classed(constants.nodeProducesPerMinText, true)
            .style("text-anchor", "end")
            .style("dominant-baseline", "central")
            .attr("x", -5)
            .attr("y", -37)
            .attr("font-size", 30)
            .text(function (_d) {
                let combinedSum = 0;
                const mainItem =
                    d.data && d.data.recipe && d.data.recipe.item;
                if (mainItem) {
                    combinedSum = (d.itemsPerMinute || {})[mainItem.id] || 0;
                } else {
                    Object.keys(d.itemsPerMinute || {}).forEach((item) => {
                        combinedSum += d.itemsPerMinute[item];
                    });
                }

                return (Math.round(combinedSum * 100) / 100 || 0) + "/m";
            });
    });

    parentElement
        .append("g")
        .classed(constants.nodeLimitingThroughputClass, true);

    d3.selectAll("." + constants.nodeLimitingThroughputClass).each(
        function (d) {
            const nodeThis = d3.select(this);
            nodeThis
                .selectAll("." + constants.nodeLimitingThroughputText)
                .remove();

            Object.keys(d.itemThroughPut || {}).forEach((key, index) => {
                const item = d.itemThroughPut[key] || { actual: 0, max: 0 };
                if (!d.itemIconLookup) return;

                let definedColor = "LightCoral";
                let nodeClass = "node-has-problems";

                if (
                    Math.round(item.actual * 1000) ===
                    Math.round(item.max * 1000)
                ) {
                    definedColor = "white";
                    nodeClass = "";
                } else if (
                    Math.round(item.actual * 1000) < Math.round(item.max * 1000)
                ) {
                    definedColor = "gold";
                }

                const icon = d.itemIconLookup[key];

                nodeThis.classed("node-has-problems", false);
                nodeThis.classed("node-has-no-problems", true);
                if (nodeClass.length) {
                    nodeThis.classed("node-has-problems", true);
                    nodeThis.classed("node-has-no-problems", false);
                }

                nodeThis
                    .append("svg:image")
                    .classed(constants.nodeLimitingThroughputText, true)
                    .attr("xlink:href", () => icon)
                    .attr("x", -49 + 35)
                    .attr("y", 59 + index * 20)
                    .attr("height", 20)
                    .attr("width", 20);

                nodeThis
                    .append("text")
                    .attr("fill", "black")
                    .attr("class", "overclockFont")
                    .classed(constants.nodeLimitingThroughputText, true)
                    .style("text-anchor", "start")
                    .style("dominant-baseline", "central")
                    .attr("stroke", "black")
                    .attr("stroke-width", 4)
                    .attr("x", -25 + 35)
                    .attr("y", 68 + index * 20)
                    .attr("font-size", 20)
                    .text(() => (
                        Math.round(item.actual * 100) / 100 +
                        "/" +
                        Math.round(item.max * 100) / 100
                    ));

                nodeThis
                    .append("text")
                    .attr("fill", definedColor)
                    .attr("class", "overclockFont")
                    .classed(constants.nodeLimitingThroughputText, true)
                    .style("text-anchor", "start")
                    .style("dominant-baseline", "central")
                    .attr("x", -25 + 35)
                    .attr("y", 68 + index * 20)
                    .attr("font-size", 20)
                    .text(() => (
                        Math.round(item.actual * 100) / 100 +
                        "/" +
                        Math.round(item.max * 100) / 100
                    ));
            });
        },
    );

    forceUpdateComponentLabel.call(this);
};

export const updateNodeTierExternal = function (el, x = 35, y = 35) {
    el.selectAll("." + constants.nodeVersionTextClass).remove();

    const backgroundText = el
        .append("text")
        .attr("fill", "white")
        .attr("class", "overclockFont")
        .classed(constants.nodeVersionTextClass, true)
        .style("text-anchor", "middle")
        .style("dominant-baseline", "central")
        .attr("stroke", "black")
        .attr("stroke-width", 4)
        .attr("x", x)
        .attr("y", y)
        .attr("font-size", 30);

    updateNodeTier(backgroundText);

    const tspan = el
        .append("text")
        .attr("fill", "white")
        .attr("class", "overclockFont")
        .classed(constants.nodeVersionTextClass, true)
        .style("text-anchor", "middle")
        .style("dominant-baseline", "central")
        .attr("x", x)
        .attr("y", y)
        .attr("font-size", 30);

    updateNodeTier(tspan);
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
