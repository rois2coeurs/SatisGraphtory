import constants from "./constants";
import * as d3 from "d3";
import {
    addEfficiencyArc,
    addNodeImage,
    effectiveOutputSlots,
    insertComponents,
    insertNodeOverclock,
    insertNodeTier,
    node_clicked,
    node_mouse_down,
    node_mouse_out,
    node_mouse_over,
    node_mouse_up,
    open_context_menu,
    adjustOverclock,
} from "./nodeActions";
import { drag_drag, drag_end, drag_start } from "./mouseEvents";
import { clearNodeSelection } from "./selection";
import {
    calculateLabelPositions,
    insertEdgeLabel,
    pathMouseClick,
    recalculateStorageContainers,
} from "./edgeActions";
import { solveRates } from "./rateSolver";
import { rebuildAdjacency } from "./algorithms";
import { useExperimentalFeature } from "./util";
import { isLogisticOrContainer } from "./nodeKinds";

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

// Renders the graph (enter/update/exit joins) and restarts the simulation.
export const updateGraph = (engine) => {
    const { simulation, graphNodesGroup, graphLinksGroup } = engine;
    let nodes = engine.graphData.nodes;
    let links = engine.graphData.links;

    rebuildAdjacency(engine);

    nodes.forEach((node) => {
        const input_slots = node.instance.input_slots;
        const output_slots = effectiveOutputSlots(node);
        node.open_in_slots = input_slots - (engine.nodeIn[node.id] || []).length;
        node.open_out_slot = output_slots - (engine.nodeOut[node.id] || []).length;
    });

    recalculateStorageContainers(engine);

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
            drag_end(engine, d);
            engine.isDraggingNode = false;
            // let the simulation cool down and stop instead of ticking forever
            if (!event.active) simulation.alphaTarget(0);
        });

    let graphNodesData = graphNodesGroup
        .selectAll("." + "node-data-class")
        .data(nodes, (d) => d.id);

    let graphNodesEnter = graphNodesData
        .enter()
        .append("g")
        .classed("node-data-class", true)
        .attr("id", (d) => d.id || null)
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
        .on("mousedown", function (event, d) {
            node_mouse_down(engine, d, this, event);
        })
        .on("mouseup", () => {
            node_mouse_up(engine);
        })
        .call(drag);

    graphNodesData.exit().remove();

    graphNodesEnter
        .append("circle")
        .classed(constants.graphNodeClass, true)
        .attr("cursor", "pointer")
        .attr("r", () => 50);

    addEfficiencyArc(engine, graphNodesEnter);
    addNodeImage(graphNodesEnter);
    insertNodeOverclock(graphNodesEnter);
    insertNodeTier(graphNodesEnter);
    insertComponents(engine, graphNodesEnter);

    // merge
    graphNodesData = graphNodesEnter.merge(graphNodesData);

    // tint splitters/mergers/containers that have committed to carrying
    // fluid, so it's visually obvious they're pipe-only
    graphNodesData
        .select("." + constants.graphNodeClass)
        .classed(
            constants.fluidLogisticNodeClass,
            (d) => d.transportType === "pipe",
        );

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

    // apply styling to each selected line
    linkFullObject
        .append("path")
        .classed(constants.lineStylingPathClass, true)
        .classed(constants.lineStylingFullClass, true)
        .attr("display", "none")
        .attr("stroke", "orange")
        .attr("stroke-width", 10);
    linkFullObject
        .append("path")
        .classed(constants.lineStylingArrowClass, true)
        .classed(constants.lineStylingFullClass, true)
        .attr("display", "none")
        .attr("stroke", null)
        .attr("marker-end", "url(#highlight-path-arrow-orange)")
        .attr("stroke-width", 3);

    linkFullObject
        .append("path")
        .classed(constants.lineObjectClass, true)
        .attr("stroke", (d) =>
            d3.color(
                d.instance.transport_type === "pipe"
                    ? constants.pipeColor
                    : constants.beltColor,
            ),
        )
        .attr("marker-end", (d) =>
            d.instance.transport_type === "pipe"
                ? "url(#pipe-path-arrow)"
                : "url(#default-path-arrow)",
        );

    insertEdgeLabel(engine, linkFullObject);

    // apply styling to each selected line
    linkFullObject
        .append("path")
        .classed(constants.lineHitboxObjectClass, true)
        .on("click", function (event, d) {
            pathMouseClick(engine, d, this, event);
        })
        .on("contextmenu", function (event, d) {
            event.preventDefault();
            event.stopImmediatePropagation();
            open_context_menu(engine, d, event, true);
        });

    // merge
    graphLinksData = graphLinksEnter.merge(graphLinksData);

    simulation
        .nodes(nodes)
        .on("tick", () => {
            handleTick(graphNodesData, graphLinksData, simulation);
        });

    simulation.force("link").links(links);
    // Reheat, but target alpha 0 so the simulation decays and stops (d3 stops
    // below alphaMin). A non-zero alphaTarget kept it ticking at 60fps forever,
    // rewriting every node/link attribute each frame even when idle (#5).
    simulation
        .alpha(Math.max(simulation.alpha(), constants.simulationAlpha))
        .alphaTarget(engine.isDraggingNode ? constants.simulationAlpha : 0)
        .restart();
};

export const zoom_actions = (graphObjects, event) => {
    graphObjects.attr("transform", event.transform);
};

export const handleTick = (graphNodesData, graphLinksData, simulation) => {
    //update circle positions each tick of the simulation
    const k = 100 * simulation.alpha();
    graphNodesData
        .attr("transform", function (d) {
            return "translate(" + d.x + "," + d.y + ")";
        });

    //update link positions
    graphLinksData.selectAll("path").attr("d", function (d) {
        return (
            "M " +
            d.source.x +
            " " +
            d.source.y +
            " L " +
            d.target.x +
            " " +
            d.target.y
        );
    });

    calculateLabelPositions(graphLinksData);

    graphLinksData
        .selectAll("." + constants.lineObjectClass)
        .each(function (d) {
            d.source.vx += k;
            d.target.vx -= k;
        });
};
