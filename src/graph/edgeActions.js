import constants from "./constants";
import { togglePathSelection } from "./selection";
import * as d3 from "d3";
import {
    buildCondensation,
    connectedNodes,
    forEachInTopoOrder,
    linksBySource,
    resetDerivedItemFields,
} from "./algorithms";
import { spliceUtil } from "./util";
import { effectiveOutputSlots } from "./nodeActions";
import { tierLabel } from "./render/nodeView";
import { appendOutlinedText } from "./render/outlinedText";
import { isFluidItemId, transportTypeForItem } from "./fluidItems";
import { rowById } from "./tableIndex";
import { renderThroughputRows } from "./render/throughput";
import { linkItemStatus, statusColor } from "./render/status";
import { applyStorageConfig, storageSinkItemId } from "./storage";
import { isLogistic, isLogisticOrContainer, isMerger, isStorageNode } from "./nodeKinds";

export const recalculateStorageContainers = (engine) => {
    const nodes = connectedNodes(engine.graphData.nodes, engine.nodeIn, engine.nodeOut);
    nodes.forEach(resetDerivedItemFields);

    const condensation = buildCondensation(engine.nodeOut, nodes);
    const superNodeGraphLookupInflated = condensation.groups;
    const derivedGraphOutgoing = condensation.outgoing;

    const globalProvideMap = {};
    const outgoingLinks = linksBySource(engine.graphData.links);

    const visitGroup = (node) => {
        const thisNodeInflated = superNodeGraphLookupInflated[node];
        const outgoing = Array.from(derivedGraphOutgoing[node] || new Set());
        const outgoingInflated = outgoing.map(
            (item) => superNodeGraphLookupInflated[item],
        );

        const propagateNodeToEdges = (
            nodeGroupSource,
            nodeGroupTarget,
            origin,
            targets,
        ) => {
            nodeGroupSource.forEach((node) => {
                if (isLogisticOrContainer(node)) {
                    if (node.infiniteSource) {
                        // an infinite source / storage source provides
                        // exactly what it contains, so downstream
                        // splitters/mergers/storages learn their items
                        node.childProvides = (node.containedItems || [])
                            .filter(Boolean)
                            .map((item) => ({
                                item: { item },
                                source: origin,
                            }));
                    } else {
                        const combinedProvidesSource = new Set();
                        const deduped = [];
                        (globalProvideMap[origin] || []).forEach((provide) => {
                            if (!combinedProvidesSource.has(provide.source)) {
                                deduped.push(provide);
                                combinedProvidesSource.add(provide.source);
                            }
                        });
                        node.childProvides = deduped;
                        node.allowedIn = node.childProvides.map(
                            (elem) => elem.item.item.id,
                        );
                        node.allowedOut = node.childProvides.map(
                            (elem) => elem.item.item.id,
                        );
                        node.containedItemsMap = node.childProvides.map(
                            (elem) => {
                                return {
                                    item: elem.item.item,
                                    source: elem.source,
                                };
                            },
                        );
                        node.containedItems = node.childProvides.map(
                            (elem) => elem.item.item,
                        );
                    }
                }
            });

            targets.forEach((target) => {
                if (!globalProvideMap[target]) {
                    globalProvideMap[target] = [];
                }

                const targetNodeIds = new Set(
                    (superNodeGraphLookupInflated[target] || []).map(
                        (n) => n.id,
                    ),
                );

                const combinedProvidesForTarget = [];
                nodeGroupSource.forEach((node) => {
                    if (!isLogisticOrContainer(node)) {
                        const mainItemId = node.data.recipe.item.id;
                        const seenItemIds = new Set();
                        (outgoingLinks.get(node.id) || [])
                            .filter((l) => targetNodeIds.has(l.target.id))
                            .forEach((l) => {
                                const itemId = l.carriesItem || mainItemId;
                                if (seenItemIds.has(itemId)) return;
                                seenItemIds.add(itemId);

                                const itemEntity =
                                    itemId === mainItemId
                                        ? node.data.recipe.item
                                        : (
                                            (
                                                node.data.recipe
                                                    .byproducts || []
                                            ).find(
                                                (b) => b.item.id === itemId,
                                            ) || {}
                                        ).item;

                                if (itemEntity) {
                                    combinedProvidesForTarget.push({
                                        item: { item: itemEntity },
                                        source: origin,
                                    });
                                }
                            });
                    } else {
                        node.childProvides.forEach((provide) =>
                            combinedProvidesForTarget.push(provide),
                        );
                    }
                });

                const existingSources = new Set(
                    globalProvideMap[target].map((elem) => elem.source),
                );
                combinedProvidesForTarget.forEach((provide) => {
                    if (!existingSources.has(provide.source)) {
                        globalProvideMap[target].push(provide);
                        existingSources.add(provide.source);
                    }
                });
            });
        };

        propagateNodeToEdges(
            thisNodeInflated,
            outgoingInflated,
            node,
            outgoing,
        );
    };

    const reverseTraversalStack = forEachInTopoOrder(condensation, visitGroup);

    while (reverseTraversalStack.length) {
        const node = reverseTraversalStack.pop();

        const thisNodeInflated = superNodeGraphLookupInflated[node];

        const outgoing = Array.from(derivedGraphOutgoing[node] || new Set());
        const outgoingInflated = outgoing.map(
            (item) => superNodeGraphLookupInflated[item],
        );

        const propagateNodeToEdgesReversed = (
            nodeGroupSource,
            nodeGroupTarget,
            _origin,
            _targets,
        ) => {
            const allowed = new Set();
            nodeGroupTarget.forEach((nodeGroup) =>
                nodeGroup.forEach((node) => {
                    if (node.infiniteSource) {
                        return;
                    }
                    node.allowedIn.forEach((item) => allowed.add(item));
                }),
            );

            nodeGroupSource.forEach((node) => {
                if (!isLogisticOrContainer(node) || isStorageNode(node)) {
                    // NoOp - storage nodes get their items from their own
                    // configuration or their inputs, never from targets
                } else {
                    if (
                        node.allowedIn.length === 0 &&
                        node.allowedOut.length === 0
                    ) {
                        if (!node.infiniteSource) {
                            node.allowedIn = Array.from(allowed);
                        }
                        node.allowedOut = Array.from(allowed);
                    }
                }
            });
        };
        propagateNodeToEdgesReversed(
            thisNodeInflated,
            outgoingInflated,
            node,
            outgoing,
        );
    }
};

// Short name of a node for messages: "Smelter", "Splitter", "Storage"...
export const nodeLabel = (node) => {
    if (isStorageNode(node)) return "Storage";
    if (isLogistic(node) && node.instance) return node.instance.name;
    if (node.machine && node.machine.name) return node.machine.name;
    return node.instance ? node.instance.name : "node";
};

// Names of the items with ids `ids`, at most two ("Iron Rod, Screws, ...").
const itemNames = (engine, ids) => {
    const items = engine.tables().item;
    const names = ids.map((id) => {
        const row = rowById(items, id);
        return row ? row.name : "?";
    });
    return names.length > 2
        ? names.slice(0, 2).join(", ") + ", ..."
        : names.join(", ");
};

const refuse = (reason) => ({ ok: false, reason });

// Whether a link `source` -> `target` can be added, without changing
// anything. Returns { ok: true, item, carriesItem, transportType } (item:
// id of the item the link would carry, or null when not known yet), or
// { ok: false, reason } with a short message for the user.
export const canLink = (engine, source, target) => {
    if (source.id === target.id) {
        return refuse("Can't connect a node to itself");
    }
    const alreadyLinked = engine.graphData.links.some(
        (l) => l.source.id === source.id && l.target.id === target.id,
    );
    if (alreadyLinked) {
        return refuse(`${nodeLabel(source)} is already connected to ${nodeLabel(target)}`);
    }
    if (target.infiniteSource) {
        return refuse(isStorageNode(target)
            ? "Storage sources can't receive items"
            : "Infinite sources can't receive items");
    }

    const usedOut = (engine.nodeOut[source.id] || []).length;
    if (usedOut >= effectiveOutputSlots(source)) {
        return refuse(`No free output on ${nodeLabel(source)}`);
    }
    const usedIn = (engine.nodeIn[target.id] || []).length;
    if (usedIn >= target.instance.input_slots) {
        return refuse(`No free input on ${nodeLabel(target)}`);
    }

    const sourceOut = source.allowedOut || [];
    const sourceChecker =
        (source.allowedIn || []).length > 0 || sourceOut.length > 0;
    const targetChecker =
        (target.allowedIn || []).length > 0 ||
        (target.allowedOut || []).length > 0;

    // a sink storage restricted to one item only accepts that item
    const sinkItemId = storageSinkItemId(target);
    if (
        sinkItemId !== null &&
        sourceOut.length > 0 &&
        !sourceOut.includes(sinkItemId)
    ) {
        return refuse(`Storage only takes ${itemNames(engine, [sinkItemId])}`);
    }
    const targetAllowedIn =
        sinkItemId !== null ? [sinkItemId] : target.allowedIn || [];

    const itemsTable = engine.tables().item;

    let carriesItem = null;
    if (sourceOut.length > 1) {
        const claimedItems = new Set(
            engine.graphData.links
                .filter((l) => l.source.id === source.id)
                .map((l) => l.carriesItem)
                .filter((item) => item !== null && item !== undefined),
        );
        const unclaimedOutputs = sourceOut.filter(
            (itemId) => !claimedItems.has(itemId),
        );

        if (unclaimedOutputs.length > 0) {
            const targetWants = unclaimedOutputs.filter((itemId) =>
                targetAllowedIn.includes(itemId),
            );
            if (sinkItemId !== null && targetWants.length === 0) {
                // the only item the sink accepts is already claimed
                return refuse(
                    `${itemNames(engine, [sinkItemId])} of ${nodeLabel(source)} already goes elsewhere`,
                );
            }
            carriesItem =
                targetWants.length === 1
                    ? targetWants[0]
                    : unclaimedOutputs[0];
        }
    }

    // Prefer an already-known transport type on either endpoint - a
    // splitter/merger/container that's already carrying pipes (or belts)
    // has empty allowedIn/allowedOut until the first edge actually
    // connects it, so its item lists alone can't tell us what it carries.
    let transportType = source.transportType || target.transportType || null;
    if (!transportType) {
        if (carriesItem !== null) {
            transportType = transportTypeForItem(
                rowById(itemsTable, carriesItem),
            );
        } else {
            const hasOverlap = sourceOut.length && targetAllowedIn.length;
            const candidateItemIds = hasOverlap
                ? sourceOut.filter((itemId) => targetAllowedIn.includes(itemId))
                : [...sourceOut, ...targetAllowedIn];
            transportType = candidateItemIds.some((itemId) =>
                isFluidItemId(itemId, itemsTable),
            )
                ? "pipe"
                : "belt";
        }
    }

    // a splitter/merger/container already committed to one transport
    // family (belt or pipe) can't also carry the other
    const committedOther = (node) =>
        isLogisticOrContainer(node) &&
        node.transportType &&
        node.transportType !== transportType;
    if (committedOther(source) || committedOther(target)) {
        const from = source.transportType || transportType;
        const to = from === "pipe" ? "belt" : "pipe";
        return refuse(`Can't connect a ${from} to a ${to}`);
    }

    // Splitters/mergers/containers without items yet, and anything touching
    // a merger, connect without checking items; other nodes need at least
    // one item the source outputs and the target accepts.
    const connectsWithoutItems =
        (isLogisticOrContainer(source) && !sourceChecker) ||
        (isLogisticOrContainer(target) && !targetChecker) ||
        isMerger(source) ||
        isMerger(target);
    const sharedItems = (target.allowedIn || []).filter((value) =>
        sourceOut.includes(value),
    );
    if (!connectsWithoutItems && sharedItems.length === 0) {
        if (sourceOut.length === 0) {
            return refuse(`${nodeLabel(source)} has nothing to send`);
        }
        return refuse(`${nodeLabel(target)} doesn't use ${itemNames(engine, sourceOut)}`);
    }

    const item =
        carriesItem !== null
            ? carriesItem
            : sharedItems.length > 0
                ? sharedItems[0]
                : sourceOut.length === 1
                    ? sourceOut[0]
                    : null;
    return { ok: true, item, carriesItem, transportType };
};

// Nodes that could be linked to `node` for item `itemId`: on side "in",
// nodes that output the item and can feed `node`; on side "out", nodes that
// take it and can be fed by `node`. Returns [{ node, distance }] (distance
// in graph units), nearest first.
export const linkCandidates = (engine, node, itemId, side) =>
    engine.graphData.nodes
        .filter((other) => {
            if (other === node) return false;
            const list = side === "in" ? other.allowedOut : other.allowedIn;
            if (!(list || []).includes(itemId)) return false;
            return side === "in"
                ? canLink(engine, other, node).ok
                : canLink(engine, node, other).ok;
        })
        .map((other) => ({
            node: other,
            distance: Math.hypot(
                (other.x || 0) - (node.x || 0),
                (other.y || 0) - (node.y || 0),
            ),
        }))
        .sort((a, b) => a.distance - b.distance);

// Adds the link `source` -> `target` (replacing a reverse link) when
// canLink allows it. Returns the canLink result.
export const addPath = (engine, source, target) => {
    const check = canLink(engine, source, target);
    if (!check.ok) return check;
    const { carriesItem, transportType } = check;

    const upgrades = engine
        .tables()
        .path_type.filter(
            (path) => path.rank >= 0 && path.transport_type === transportType,
        )
        .sort((path1, path2) => path1.rank - path2.rank);

    const newEdge = {
        source: source,
        target: target,
        instance: upgrades[0],
        upgradeTypes: upgrades,
        carriesItem,
    };

    // The reverse link, if any, is replaced by the new one. Matches are
    // collected before removing anything: removePath splices
    // graphData.links, which must not happen while iterating it.
    engine.graphData.links
        .filter((d) => d.source.id === target.id && d.target.id === source.id)
        .forEach((d) => removePath(engine, d));

    engine.graphData.links.push(newEdge);
    if (isLogisticOrContainer(source) && !source.transportType) {
        source.transportType = transportType;
    }
    if (isLogisticOrContainer(target) && !target.transportType) {
        target.transportType = transportType;
    }
    engine.updateGraphHelper();
    return check;
};

// `element` is the clicked hitbox path.
export const pathMouseClick = (engine, d, element, event) => {
    event.stopImmediatePropagation();
    togglePathSelection(engine, d, element.parentElement);
};

export const removePath = (engine, d) => {
    if (engine.graphData.links.indexOf(d) === -1) {
        throw new Error("d not found in graph links: " + JSON.stringify(d));
    }
    const outgoing = d.source.id;
    const incoming = d.target.id;

    spliceUtil(engine.nodeOut[outgoing], d.target);
    spliceUtil(engine.nodeIn[incoming], d.source);
    spliceUtil(engine.graphData.links, d);


    [d.source, d.target].forEach((node) => {
        if (!isLogisticOrContainer(node)) {
            return;
        }
        const stillConnected =
            (engine.nodeIn[node.id] || []).length > 0 ||
            (engine.nodeOut[node.id] || []).length > 0;
        if (stillConnected) return;

        delete node.transportType;
        node.childProvides = [];
        node.allowedIn = [];
        if (!node.infiniteSource) {
            node.containedItems = [];
            node.containedItemsMap = [];
            node.allowedOut = [];
        }
        if (isStorageNode(node)) {
            // a storage keeps its configured item (and transport type)
            applyStorageConfig(
                node,
                engine.tables().item,
                engine,
            );
        }
    });
};

// Midpoint of the link path that owns `el` (a label element two levels
// below the link group).
const pathMidpoint = (el) => {
    const path = d3.select(el.parentElement.parentElement).select("path").node();
    return path.getPointAtLength(path.getTotalLength() / 2);
};

// Places the tier label and the throughput rows of each link at the
// middle of its path; d.point caches the midpoint for the "y" pass.
export const calculateLabelPositions = (link_label) => {
    // y offset of a throughput row: its index (tempIndex by data-key) * 20
    const rowY = (el, d, offset) =>
        d.point.y + d.tempIndex[d3.select(el).attr("data-key")] * 20 + offset;

    link_label
        .selectAll("." + constants.nodeVersionTextClass)
        .attr("x", function (d) {
            d.point = pathMidpoint(this);
            return d.point.x;
        })
        .attr("y", function (d) {
            return d.point.y;
        });

    link_label
        .selectAll("." + constants.lineLimitedThroughputClass)
        .attr("x", function (d) {
            d.point = pathMidpoint(this);
            return d.point.x - 44;
        })
        .attr("y", function (d) {
            return rowY(this, d, 15);
        });

    link_label
        .selectAll("." + constants.lineLimitedThroughputText)
        .attr("x", function (d) {
            d.point = pathMidpoint(this);
            return d.point.x - 20;
        })
        .attr("y", function (d) {
            return rowY(this, d, 24);
        });
};

// Link rows: coloured by status (render/status.js).
const linkThroughputStatus = (item) => {
    const status = linkItemStatus(item);
    return { color: statusColor(status), problem: status !== "ok" };
};

// Tier label ("Mk.1") of the links of `el`, replacing the previous one.
export const renderLinkTier = (el) => {
    el.selectAll("." + constants.nodeVersionTextClass).remove();
    appendOutlinedText(el, {
        className: constants.nodeVersionTextClass,
        anchor: "middle",
        fill: "white",
        attrs: { x: 0, y: 0, "font-size": 20 },
        text: (d) => tierLabel(d.instance),
    });
};

// Enter: tier label and throughput group of newly added links, then
// redraws the throughput rows of every link.
export const insertEdgeLabel = (engine, elem) => {
    // Perhaps not needed!
    const link_label = elem.append("g").attr("class", "textLabel");

    renderLinkTier(link_label);

    elem.append("g").attr("class", "resourceThroughput");

    updateLinkThroughputRows(engine);
};

// Update: the throughput rows of every link of the graph.
const updateLinkThroughputRows = (engine) => {
    const linksGroup = engine.graphLinksGroup;
    linksGroup.selectAll("." + constants.lineLimitedThroughputText).remove();
    linksGroup.selectAll("." + constants.lineLimitedThroughputClass).remove();

    linksGroup.selectAll(".resourceThroughput").each(function (d) {
        const edgeThis = d3.select(this);

        // row index per item key, read by calculateLabelPositions
        d.tempIndex = {};
        if (d.itemIconLookup) {
            Object.keys(d.itemThroughPut || {}).forEach((key, index) => {
                d.tempIndex[key] = index;
            });
        }

        renderThroughputRows(edgeThis, d, {
            status: linkThroughputStatus,
            problemPrefix: "link",
            imageClass: constants.lineLimitedThroughputClass,
            textClass: constants.lineLimitedThroughputText,
            imageAttrs: (key) => ({ "data-key": key, height: 20, width: 20 }),
            textAttrs: (key) => ({ "font-size": 20, "data-key": key }),
        });
    });
};
