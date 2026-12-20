import constants from "./constants";
import * as d3 from "d3";
import {
    effectiveOutputSlots,
    node_clicked,
    node_mouse_down,
    node_pointer_down,
    node_mouse_out,
    node_mouse_over,
    node_mouse_up,
    open_context_menu,
    adjustOverclock,
} from "./nodeActions";
import { drag_drag, drag_end, drag_start } from "./mouseEvents";
import { attachLongPress } from "./touchGestures";
import { nodeBlurred, nodeFocused, nodeKeyDown, syncTabStop } from "./nodeFocus";
import { clearNodeSelection } from "./selection";
import {
    recalculateStorageContainers,
} from "./edgeActions";
import { solveRates } from "./rateSolver";
import { rebuildAdjacency } from "./algorithms";
import { useExperimentalFeature } from "./util";
import { isLogisticOrContainer } from "./nodeKinds";
import { buildNodes, renderNodeLabels } from "./render/nodeView";
import { buildLinks, positionLink, renderLinkLabels } from "./render/linkView";

// Recomputes the rates of the whole graph (see rateSolver.js). The caller
// repaints (efficiency arcs, labels) afterwards.
export const analyzeGraph = (engine, optimize = false) => {
    const { groupOf } = solveRates(
        {
            nodes: engine.graphData.nodes,
            links: engine.graphData.links,
            nodeIn: engine.nodeIn,
            nodeOut: engine.nodeOut,
        },
        { optimize },
    );
    engine.singleToGroupNodeLookup = groupOf;

    const itemLookup = {};
    engine.tables().item.forEach((item) => {
        itemLookup[item.id] = item.icon;
    });
    engine.graphData.nodes.forEach((node) => {
        node.itemIconLookup = itemLookup;
    });
    engine.graphData.links.forEach((link) => {
        link.itemIconLookup = itemLookup;
    });
};
export const initSimulation = (engine) => {
    const bodyEl = engine.svgElement.parentElement;
    const width = bodyEl.clientWidth;
    const height = bodyEl.clientHeight;
    return (
        d3
            .forceSimulation()
            .force(
                "link",
                d3
                    .forceLink()
                    .id(function (d) {
                        return d.id;
                    })
                    .distance(60),
            )
            .force("charge", d3.forceManyBody().strength(20))
            .force(
                "collision",
                d3.forceCollide().radius(function (_d) {
                    return 120;
                }),
            )
            .force(
                "xAxis",
                d3
                    .forceX()
                    .strength(0.1)
                    .x(function (d) {
                        return d.initialX || width / 2;
                    }),
            )
            .force(
                "yAxis",
                d3
                    .forceY()
                    .strength(0.5)
                    .y(function (d) {
                        return d.initialY || height / 2;
                    }),
            )
    );
};

// Derived model fields the drawing reads: adjacency, open slots, the items
// of splitters / mergers / storages.
const refreshModel = (engine) => {
    rebuildAdjacency(engine);

    engine.graphData.nodes.forEach((node) => {
        const input_slots = node.instance.input_slots;
        const output_slots = effectiveOutputSlots(node);
        node.open_in_slots = input_slots - (engine.nodeIn[node.id] || []).length;
        node.open_out_slot = output_slots - (engine.nodeOut[node.id] || []).length;
    });

    recalculateStorageContainers(engine);
};

// Node / link datum -> its element (.node-data-class / .link-data-class).
const nodeElements = new WeakMap();
const linkElements = new WeakMap();

// The <g> of node `node` (or undefined before it is drawn).
export const elementOfNode = (node) => nodeElements.get(node);

// engine.linksByNodeId: node id -> links touching it, rebuilt by every join.
const indexLinks = (engine, links) => {
    const linksByNodeId = new Map();
    engine.linksByNodeId = linksByNodeId;
    const add = (id, link) => {
        if (!linksByNodeId.has(id)) linksByNodeId.set(id, []);
        linksByNodeId.get(id).push(link);
    };
    links.forEach((link) => {
        add(link.source.id, link);
        add(link.target.id, link);
    });
};

// Moves what moved since the last call: the <g> of every node whose position
// changed (or whose card changed size: d._layoutDirty), and every link
// touching such a node or one of its neighbours (a link's label avoids the
// cards of both ends' neighbours), or whose label changed. Cheap when
// nothing moved, so it runs on every simulation tick and after every redraw.
export const positionGraph = (engine) => {
    const moved = [];
    engine.graphData.nodes.forEach((node) => {
        // what a simulation tick does to a pinned node, for redraws while
        // the simulation is stopped
        if (node.fx != null) node.x = node.fx;
        if (node.fy != null) node.y = node.fy;
        if (node.x === node._px && node.y === node._py && !node._layoutDirty) return;
        node._px = node.x;
        node._py = node.y;
        node._layoutDirty = false;
        moved.push(node);
        const element = nodeElements.get(node);
        if (element) element.setAttribute("transform", "translate(" + node.x + "," + node.y + ")");
    });

    const dirty = new Set();
    const linksByNodeId = engine.linksByNodeId || new Map();
    moved.forEach((node) => {
        [node, ...(engine.nodeIn[node.id] || []), ...(engine.nodeOut[node.id] || [])].forEach((n) => {
            (linksByNodeId.get(n.id) || []).forEach((link) => dirty.add(link));
        });
    });
    engine.graphData.links.forEach((link) => {
        if (link._layoutDirty) dirty.add(link);
    });
    dirty.forEach((link) => {
        link._layoutDirty = false;
        const element = linkElements.get(link);
        if (element) positionLink(engine, element, link);
    });
};

// The simulation only has work while some node is free (not pinned) or a
// node is being dragged.
const needsSimulation = (engine) =>
    engine.isDraggingNode ||
    engine.graphData.nodes.some((node) => node.fx == null || node.fy == null);

// Restarts the simulation when it has work (see needsSimulation), else
// stops it and places everything at once.
export const settleSimulation = (engine) => {
    const { simulation } = engine;
    if (needsSimulation(engine)) {
        // Reheat, but target alpha 0 so the simulation decays and stops
        // (d3 stops below alphaMin). A non-zero alphaTarget kept it ticking
        // at 60fps forever, rewriting every node/link attribute each frame
        // even when idle (#5).
        simulation
            .alpha(Math.max(simulation.alpha(), constants.simulationAlpha))
            .alphaTarget(engine.isDraggingNode ? constants.simulationAlpha : 0)
            .restart();
    } else {
        simulation.stop();
    }
    positionGraph(engine);
};

// Redraws the labels from the last analysis (only those whose content
// changed) and moves what that resized. No join and no refreshModel: the
// nodes and links are unchanged since the last updateGraph, which derived
// the model fields from them (recalculateStorageContainers is idempotent and
// costs as much as the solver on big graphs).
export const refreshGraph = (engine) => {
    renderNodeLabels(engine);
    renderLinkLabels(engine);
    positionGraph(engine);
};

// Renders the graph (enter/update/exit joins; only changed labels are
// redrawn) and restarts the simulation when it has work.
export const updateGraph = (engine) => {
    const { simulation, graphNodesGroup, graphLinksGroup } = engine;
    let nodes = engine.graphData.nodes;
    let links = engine.graphData.links;

    refreshModel(engine);

    const drag = d3
        .drag()
        .clickDistance(10)
        .on("start", (event, d) => {
            engine.isDraggingNode = true;
            drag_start(engine, d, simulation, event);
        })
        .on("drag", (event, d) => {
            drag_drag(engine, d, event);
        })
        .on("end", function (event, d) {
            drag_end(engine, d, event);
            engine.isDraggingNode = false;
            // let the simulation cool down and stop instead of ticking
            // forever; at once when every node is pinned
            if (!event.active) simulation.alphaTarget(0);
            if (!needsSimulation(engine)) {
                simulation.stop();
                positionGraph(engine);
            }
        });

    let graphNodesData = graphNodesGroup
        .selectAll("." + "node-data-class")
        .data(nodes, (d) => d.id);

    let graphNodesEnter = graphNodesData
        .enter()
        .append("g")
        .classed("node-data-class", true)
        .attr("id", (d) => d.id || null)
        // keyboard access (nodeFocus.js); the label is set by renderNodeLabel
        .attr("tabindex", "-1")
        .attr("role", "button")
        .on("keydown", function (event, d) {
            nodeKeyDown(engine, d, this, event);
        })
        .on("focus", function (_event, d) {
            nodeFocused(engine, d, this);
        })
        .on("blur", function (_event, d) {
            nodeBlurred(engine, d);
        })
        .on("contextmenu", function (event, d) {
            event.preventDefault();
            event.stopImmediatePropagation();
            open_context_menu(engine, d, event);
        })
        .on("wheel.zoom", function (event, d) {
            // The wheel zooms the canvas, over nodes too (the event bubbles
            // to the zoom handler). Alt+wheel over a machine changes its
            // overclock instead: 1% steps, 10% with Shift. One wheel burst
            // is one undo step: markChanged() is debounced.
            if (!event.altKey || event.ctrlKey || event.metaKey) return;
            if (isLogisticOrContainer(d)) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            // some browsers turn Shift+wheel into a horizontal scroll
            const delta = event.deltaY || event.deltaX;
            if (!delta) return;
            const step = (delta < 0 ? 1 : -1) * (event.shiftKey ? 10 : 1);
            const overclock = adjustOverclock(d, this, step);
            engine.markChanged();
            engine.notify(`Overclock ${overclock}%`, { key: `overclock-${d.id}` });
        })
        .on("click", function (event, d) {
            event.stopImmediatePropagation();
            node_clicked(engine, d, event);
        })
        .on("dblclick", function (event, d) {
            event.stopImmediatePropagation();
            clearNodeSelection(engine);

            if (useExperimentalFeature("nodePhysics")) {
                //double click
                d.fx = null;
                d.fy = null;
                simulation.alpha(Math.max(simulation.alpha(), constants.simulationAlpha)).restart();
            }
        })
        .on("mouseover", function (_event, d) {
            node_mouse_over(engine, d, this);
        })
        .on("mouseout", function () {
            node_mouse_out(engine, this);
        })
        .on("pointerdown", function (event, d) {
            node_pointer_down(engine, d, event);
        })
        .on("mousedown", function (event, d) {
            node_mouse_down(engine, d, this, event);
        })
        .on("mouseup", () => {
            node_mouse_up(engine);
        })
        .call(drag)
        // touch: a long-press opens the node menu
        .call(attachLongPress, (d, point) => {
            engine.interaction.longPressed = true;
            open_context_menu(engine, d, point);
        });

    graphNodesData.exit().remove();

    buildNodes(engine, graphNodesEnter);

    // merge
    graphNodesData = graphNodesEnter.merge(graphNodesData);
    graphNodesData.each(function (d) {
        nodeElements.set(d, this);
    });
    // new nodes are placed by positionGraph
    graphNodesEnter.each((d) => {
        d._layoutDirty = true;
    });
    renderNodeLabels(engine);
    syncTabStop(engine);

    // links
    let graphLinksData = graphLinksGroup
        .selectAll("." + "link-data-class")
        .data(links, function (d) {
            return d.source.id + "-" + d.target.id;
        });
    let graphLinksEnter = graphLinksData
        .enter()
        .append("g")
        .classed("link-data-class", true);

    graphLinksData.exit().remove();

    const linkFullObject = graphLinksEnter
        .append("g")
        .attr("id", function (d) {
            return "path-parent" + d.source.id + "-" + d.target.id;
        })
        .classed(constants.lineParentObjectClass, true);

    buildLinks(engine, linkFullObject);
    // touch: a long-press on a belt opens its menu
    linkFullObject
        .select("." + constants.lineHitboxObjectClass)
        .call(attachLongPress, (d, point) => open_context_menu(engine, d, point, true));

    // merge
    graphLinksData = graphLinksEnter.merge(graphLinksData);
    graphLinksData.each(function (d) {
        linkElements.set(d, this);
    });
    // re-place every link: its ends' neighbours (whose cards its label
    // avoids) may have changed
    links.forEach((d) => {
        d._layoutDirty = true;
    });
    indexLinks(engine, links);
    renderLinkLabels(engine);

    simulation
        .nodes(nodes)
        .on("tick", () => {
            handleTick(engine, simulation);
        });

    simulation.force("link").links(links);
    settleSimulation(engine);
};

export const zoom_actions = (graphObjects, event) => {
    graphObjects.attr("transform", event.transform);
};

export const handleTick = (engine, simulation) => {
    // move what moved: nodes, and lines from card edge to card edge with
    // their labels
    positionGraph(engine);

    // push linked free nodes apart horizontally (source left of target)
    const k = 100 * simulation.alpha();
    engine.graphData.links.forEach((d) => {
        d.source.vx += k;
        d.target.vx -= k;
    });
};
