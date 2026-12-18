import constants from "./constants";
import { deselect_path_and_nodes } from "./graphActions";
import * as d3 from "d3";
import TinyQueue from "./TinyQueue";
import { strongly_connected_components_standalone } from "./algorithms";
import { spliceUtil } from "./util";
import { effectiveOutputSlots, updateNodeTierExternal } from "./nodeActions";
import { isFluidItemId } from "./fluidItems";
import {
    applyStorageConfig,
    isStorageNode,
    storageSinkItemId,
} from "./storage";

export const recalculateStorageContainers = function () {
    const nodeUnion = new Set(Object.keys(this.nodeIn));
    Object.keys(this.nodeOut).forEach((node) => nodeUnion.add(node));
    const nodeUnionArray = Array.from(nodeUnion);

    const nodeLookup = {};

    nodeUnionArray.forEach((value, index) => {
        nodeUnionArray[index] = this.graphData.nodes.filter(
            (elem) => elem.id.toString() === value,
        )[0];
        nodeLookup[nodeUnionArray[index].id] = nodeUnionArray[index];
        nodeUnionArray[index].childProvides = [];
        nodeUnionArray[index].hasSources = new Set();
        if (!nodeUnionArray[index].infiniteSource) {
            nodeUnionArray[index].containedItems = [];
        }

        if (
            nodeUnionArray[index].machine.name === "Container" ||
            nodeUnionArray[index].machine.name === "Logistic"
        ) {
            nodeUnionArray[index].allowedIn = [];
            if (!nodeUnionArray[index].infiniteSource) {
                nodeUnionArray[index].allowedOut = [];
            }
        }
    });

    const nodeOutWithSets = {};
    Object.keys(this.nodeOut).forEach((key) => {
        const value = this.nodeOut[key];
        nodeOutWithSets[key] = new Set(value.map((elem) => elem.id.toString()));
    });

    const componentsList =
        strongly_connected_components_standalone(nodeOutWithSets);
    const superNodeGraphLookup = {};
    const superNodeGraphLookupInflated = {};
    const lookupArray = {};
    componentsList.forEach((list, index) => {
        superNodeGraphLookup[index] = list;
        superNodeGraphLookupInflated[index] = list.map((id) => nodeLookup[id]);
        list.forEach((item) => {
            lookupArray[item] = index;
        });
    });
    const derivedGraphOutgoing = {};

    // Derive a graph from this new info
    Object.keys(this.nodeOut).forEach((node) => {
        const ids = this.nodeOut[node].map((item) => item.id);
        const thisNode = lookupArray[node];
        derivedGraphOutgoing[thisNode] =
            derivedGraphOutgoing[thisNode] || new Set();
        const derivedGraphAccessor = derivedGraphOutgoing[thisNode];
        ids.forEach((id) => {
            const thisId = lookupArray[id];
            if (thisId === thisNode) return;
            derivedGraphAccessor.add(thisId);
        });
    });
    const derivedGraphIncoming = {};
    const immutableDerivedGraphIncoming = {};

    // Derive a graph from this new info
    Object.keys(this.nodeOut).forEach((node) => {
        const ids = this.nodeOut[node].map((item) => item.id);
        const thisNode = lookupArray[node];
        derivedGraphIncoming[thisNode] =
            derivedGraphIncoming[thisNode] || new Set();
        immutableDerivedGraphIncoming[thisNode] =
            immutableDerivedGraphIncoming[thisNode] || new Set();
        ids.forEach((id) => {
            const thisId = lookupArray[id];
            if (thisId === thisNode) return;

            if (!derivedGraphIncoming[thisId]) {
                derivedGraphIncoming[thisId] = new Set();
                immutableDerivedGraphIncoming[thisId] = new Set();
            }

            const derivedGraphAccessor = derivedGraphIncoming[thisId];
            derivedGraphAccessor.add(thisNode);
            immutableDerivedGraphIncoming[thisId].add(thisNode);
        });
    });

    const myTinyQueue = new TinyQueue(
        Array.from(
            new Set([
                ...Object.keys(derivedGraphOutgoing),
                ...Object.keys(derivedGraphIncoming),
            ]),
        ),
        (a, b) => {
            return (
                (derivedGraphIncoming[a] || []).size -
                (derivedGraphIncoming[b] || []).size
            );
        },
    );

    const globalProvideMap = {};

    const reverseTraversalStack = [];

    while (myTinyQueue.size()) {
        const node = myTinyQueue.pop();

        reverseTraversalStack.push(node);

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
                if (
                    node.machine.name === "Container" ||
                    node.machine.name === "Logistic"
                ) {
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
                    if (
                        node.machine.name !== "Container" &&
                        node.machine.name !== "Logistic"
                    ) {
                        const mainItemId = node.data.recipe.item.id;
                        const seenItemIds = new Set();
                        this.graphData.links
                            .filter(
                                (l) =>
                                    l.source.id === node.id &&
                                    targetNodeIds.has(l.target.id),
                            )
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

        Object.keys(derivedGraphIncoming).forEach((key) => {
            const accessor = derivedGraphIncoming[key];
            accessor.delete(parseInt(node, 10));
        });

        myTinyQueue.reheapify();
    }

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
                if (
                    (node.machine.name !== "Container" &&
                        node.machine.name !== "Logistic") ||
                    isStorageNode(node)
                ) {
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

export const addPath = function (passedThis, source, target) {
    if (source.id === target.id) {
        return;
    }

    const sourceChecker =
        (source.allowedIn || []).length > 0 ||
        (source.allowedOut || []).length > 0;
    const targetChecker =
        (target.allowedIn || []).length > 0 ||
        (target.allowedOut || []).length > 0;
    const specialSource = ["Container", "Logistic"].includes(
        source.machine.name,
    );
    const specialTarget = ["Container", "Logistic"].includes(
        target.machine.name,
    );
    const mergerTarget =
        ["Logistic"].includes(source.machine.name) &&
        ["Merger"].includes(source.instance.name);
    const mergerSource =
        ["Logistic"].includes(target.machine.name) &&
        ["Merger"].includes(target.instance.name);
    const targetSlotsUsed =
        target.instance.input_slots ===
        (passedThis.nodeIn[target.id]
            ? passedThis.nodeIn[target.id].length
            : 0);
    const _sourceSlotsUsed =
        source.instance.output_slots ===
        (passedThis.nodeOut[source.id]
            ? passedThis.nodeOut[source.id].length
            : 0);

    console.error(
        sourceChecker,
        targetChecker,
        specialSource,
        specialTarget,
        targetSlotsUsed,
    );

    // a sink storage restricted to one item only accepts that item
    const sinkItemId = storageSinkItemId(target);
    if (
        sinkItemId !== null &&
        (source.allowedOut || []).length > 0 &&
        !(source.allowedOut || []).includes(sinkItemId)
    ) {
        return;
    }
    const targetAllowedIn =
        sinkItemId !== null ? [sinkItemId] : target.allowedIn || [];

    const allPathTypes = passedThis.props.parentAccessor.state.path_type.path_type;
    const itemsTable = passedThis.props.parentAccessor.state.recipe.item;

    const isLogisticOrContainer = (node) =>
        node.machine.name === "Container" || node.machine.name === "Logistic";

    let carriesItem = null;
    if ((source.allowedOut || []).length > 1) {
        const claimedItems = new Set(
            passedThis.graphData.links
                .filter((l) => l.source.id === source.id)
                .map((l) => l.carriesItem)
                .filter((item) => item !== null && item !== undefined),
        );
        const unclaimedOutputs = (source.allowedOut || []).filter(
            (itemId) => !claimedItems.has(itemId),
        );

        if (unclaimedOutputs.length > 0) {
            const targetWants = unclaimedOutputs.filter((itemId) =>
                targetAllowedIn.includes(itemId),
            );
            if (sinkItemId !== null && targetWants.length === 0) {
                // the only item the sink accepts is already claimed
                return;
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
            transportType = isFluidItemId(carriesItem, itemsTable)
                ? "pipe"
                : "belt";
        } else {
            const hasOverlap =
                (source.allowedOut || []).length && targetAllowedIn.length;
            const candidateItemIds = hasOverlap
                ? (source.allowedOut || []).filter((itemId) =>
                    targetAllowedIn.includes(itemId),
                )
                : [...(source.allowedOut || []), ...targetAllowedIn];
            transportType = candidateItemIds.some((itemId) =>
                isFluidItemId(itemId, itemsTable),
            )
                ? "pipe"
                : "belt";
        }
    }

    // a splitter/merger/container already committed to one transport
    // family (belt or pipe) can't also carry the other
    if (
        (isLogisticOrContainer(source) &&
            source.transportType &&
            source.transportType !== transportType) ||
        (isLogisticOrContainer(target) &&
            target.transportType &&
            target.transportType !== transportType)
    ) {
        return;
    }

    const upgrades = allPathTypes
        .filter((path) => path.rank >= 0 && path.transport_type === transportType)
        .sort((path1, path2) => path1.rank - path2.rank);

    const instance = upgrades[0];

    const newEdge = {
        source: source,
        target: target,
        instance,
        upgradeTypes: upgrades,
        carriesItem,
    };

    const commitTransportType = () => {
        if (isLogisticOrContainer(source) && !source.transportType) {
            source.transportType = transportType;
        }
        if (isLogisticOrContainer(target) && !target.transportType) {
            target.transportType = transportType;
        }
    };

    // Returns the links that make the new edge redundant (same direction,
    // or any link when it is a self loop) and removes the reverse edge.
    // Matches are collected before removing anything: removePath splices
    // graphData.links, which must not happen while iterating it.
    const replaceReverseEdge = () => {
        const links = passedThis.graphData.links;
        const reverse = links.filter(
            (d) =>
                d.source.id === newEdge.target.id &&
                d.target.id === newEdge.source.id,
        );
        const existing = links.filter(
            (d) =>
                (d.source.id === newEdge.source.id &&
                    d.target.id === newEdge.target.id) ||
                newEdge.source.id === newEdge.target.id,
        );
        reverse.forEach((d) => removePath(d, passedThis));
        return existing;
    };

    if (
        (specialSource && !sourceChecker) ||
        (specialTarget && !targetChecker) ||
        mergerTarget ||
        mergerSource
    ) {
        // special handling if the source is a container
        if (target.infiniteSource) {
            return;
        }
        // check if there are open slots
        const outgoing = source.id;
        const incoming = target.id;

        const usedOut = passedThis.nodeOut[outgoing]
            ? passedThis.nodeOut[outgoing].length
            : 0;
        const usedIn = passedThis.nodeIn[incoming]
            ? passedThis.nodeIn[incoming].length
            : 0;

        // return early if we can't do anything with this node,
        if (
            usedOut >= effectiveOutputSlots(source) ||
            usedIn >= target.instance.input_slots
        ) {
            passedThis.updateGraphHelper();
            return;
        }

        const filterResult = replaceReverseEdge();

        if (filterResult.length === 0) {
            passedThis.graphData.links.push(newEdge);
            commitTransportType();
        }
        passedThis.updateGraphHelper();
    } else {
        //checked

        if (target.infiniteSource) {
            return;
        }

        // Check if there are items you can shove in
        const sharedItems = target.allowedIn.filter((value) =>
            source.allowedOut.includes(value),
        );

        // check if there are open slots
        const outgoing = source.id;
        const incoming = target.id;

        const usedOut = passedThis.nodeOut[outgoing]
            ? passedThis.nodeOut[outgoing].length
            : 0;
        const usedIn = passedThis.nodeIn[incoming]
            ? passedThis.nodeIn[incoming].length
            : 0;

        // return early if we can't do anything with this node.
        if (
            usedOut >= effectiveOutputSlots(source) ||
            usedIn >= target.instance.input_slots ||
            sharedItems.length <= 0
        ) {
            passedThis.updateGraphHelper();
            return;
        }

        const filterResult = replaceReverseEdge();

        if (filterResult.length === 0) {
            passedThis.graphData.links.push(newEdge);
            commitTransportType();
        }
        passedThis.updateGraphHelper();
    }
};

export const pathMouseClick = function (d, t) {
    d3.event.stopImmediatePropagation();
    const parentElement = d3.select(this.parentElement);
    // const styledLine = parentElement.select('.' + constants.lineStylingPathClass);
    // const styledMarker = parentElement.select('.' + constants.lineStylingArrowClass);

    if (t.state && t.state.selectedPath && t.state.selectedPath === d) {
        // set the new selected one to this one
        deselect_path_and_nodes.call(this, t);
    } else {
        deselect_path_and_nodes.call(this, t);
        d3.selectAll("." + constants.lineStylingFullClass).attr(
            "display",
            "none",
        );
        t.setState({ selectedPath: d });
        const both = parentElement.selectAll(
            "." + constants.lineStylingFullClass,
        );
        both.attr("display", "inherit");
    }
};

export const removePath = function (d, t) {
    if (t.graphData.links.indexOf(d) === -1) {
        throw new Error("d not found in graph links: " + JSON.stringify(d));
    }
    const outgoing = d.source.id;
    const incoming = d.target.id;

    spliceUtil(t.nodeOut[outgoing], d.target);
    spliceUtil(t.nodeIn[incoming], d.source);
    spliceUtil(t.graphData.links, d);


    [d.source, d.target].forEach((node) => {
        if (
            node.machine.name !== "Container" &&
            node.machine.name !== "Logistic"
        ) {
            return;
        }
        const stillConnected =
            (t.nodeIn[node.id] || []).length > 0 ||
            (t.nodeOut[node.id] || []).length > 0;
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
                t.props.parentAccessor.state.recipe.item,
                t,
            );
        }
    });
};

export const calculatePathTooltipPosition = function (link_label, d3) {
    link_label
        .attr("x", function (d) {
            const node = d3
                .select(link_label.node().parentElement)
                .selectAll("path")
                .node();
            const pathLength = node.getTotalLength();
            d.point = node.getPointAtLength(pathLength / 2);
            return d.point.x - d3.select(this).attr("width") / 2;
        })
        .attr("y", function (d) {
            return d.point.y - d3.select(this).attr("height") / 2;
        });
};

export const calculateLabelPositions = function (link_label) {
    const text = link_label.selectAll("." + constants.nodeVersionTextClass);
    text.attr("x", function (d) {
        const node = d3
            .select(d3.select(this).node().parentElement.parentElement)
            .select("path")
            .node();
        const pathLength = node.getTotalLength();
        d.point = node.getPointAtLength(pathLength / 2);
        return d.point.x;
    }).attr("y", function (d) {
        return d.point.y;
    });

    const image = link_label.selectAll(
        "." + constants.lineLimitedThroughputClass,
    );
    image
        .attr("x", function (d) {
            const node = d3
                .select(d3.select(this).node().parentElement.parentElement)
                .select("path")
                .node();
            const pathLength = node.getTotalLength();
            d.point = node.getPointAtLength(pathLength / 2);
            return d.point.x - 44;
        })
        .attr("y", function (d) {
            return (
                d.point.y +
                d.tempIndex[d3.select(this).attr("data-key")] * 20 +
                15
            );
        });

    const secondarytext = link_label.selectAll(
        "." + constants.lineLimitedThroughputText,
    );
    secondarytext
        .attr("x", function (d) {
            const node = d3
                .select(d3.select(this).node().parentElement.parentElement)
                .select("path")
                .node();
            const pathLength = node.getTotalLength();
            d.point = node.getPointAtLength(pathLength / 2);
            return d.point.x - 20;
        })
        .attr("y", function (d) {
            return (
                d.point.y +
                d.tempIndex[d3.select(this).attr("data-key")] * 20 +
                24
            );
        });
};

export const insertEdgeLabel = function (elem) {
    // Perhaps not needed!
    const link_label = elem.append("g").attr("class", "textLabel");

    updateNodeTierExternal(link_label, 0, 0);

    elem.append("g").attr("class", "resourceThroughput");

    d3.selectAll("." + constants.lineLimitedThroughputText).remove();
    d3.selectAll("." + constants.lineLimitedThroughputClass).remove();

    d3.selectAll(".resourceThroughput").each(function (d) {
        const edgeThis = d3.select(this);

        let index = 0;
        d.tempIndex = {};
        Object.keys(d.itemThroughPut || {}).forEach((key) => {
            const item = d.itemThroughPut[key];

            if (!d.itemIconLookup) return;

            // d.tempIndex
            d.tempIndex[key] = index++;

            let definedColor = "LightCoral";
            let linkClass = "link-has-problems";

            if (d.forceOverwritable) {
                definedColor = "LightBlue";
            }

            if (Math.round(item.actual * 1000) <= Math.round(item.max * 1000)) {
                definedColor = "white";
                linkClass = "";
            }

            const icon = d.itemIconLookup[key];

            edgeThis.classed("link-has-problems", false);
            edgeThis.classed("link-has-no-problems", true);
            if (linkClass.length) {
                edgeThis.classed("link-has-problems", true);
                edgeThis.classed("link-has-no-problems", false);
            }

            edgeThis
                .append("svg:image")
                .classed(constants.lineLimitedThroughputClass, true)
                .attr("xlink:href", () => icon)
                .attr("data-key", key)
                .attr("height", 20)
                .attr("width", 20);

            edgeThis
                .append("text")
                .attr("fill", "black")
                .attr("class", "overclockFont")
                .classed(constants.lineLimitedThroughputText, true)
                .style("text-anchor", "start")
                .style("dominant-baseline", "central")
                .attr("stroke", "black")
                .attr("stroke-width", 4)
                .attr("font-size", 20)
                .attr("data-key", key)
                .text(() => (
                    Math.round(item.actual * 100) / 100 +
                    "/" +
                    Math.round(item.max * 100) / 100
                ));

            edgeThis
                .append("text")
                .attr("fill", definedColor)
                .attr("class", "overclockFont")
                .classed(constants.lineLimitedThroughputText, true)
                .style("text-anchor", "start")
                .style("dominant-baseline", "central")
                .attr("font-size", 20)
                .attr("data-key", key)
                .text(() => (
                    Math.round(item.actual * 100) / 100 +
                    "/" +
                    Math.round(item.max * 100) / 100
                ));
        });
    });
};
