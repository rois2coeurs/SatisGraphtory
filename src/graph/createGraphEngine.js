import { shallowReactive } from "vue";
import * as d3 from "d3";

import { svgKeyDown, svgKeyUp } from "./keyboardEvents";
import {
    analyzeGraph,
    initSimulation,
    updateGraph,
    zoom_actions,
} from "./graphActions";
import { appendMarkerAttributes } from "./markerActions";
import {
    add_node,
    assignMissingIds,
    editEfficiencyArc,
    nextFreeId,
    updateAllOverclockCalculations,
} from "./nodeActions";
import { buildShareCode } from "./codec";
import constants from "./constants";
import { fromDocument, takeSnapshot, toCompact } from "./snapshot";
import { installEditorControls } from "./editorControls";
import {
    deselectAll,
    selectAllNodes,
    startBoxSelection,
    syncSelectionClasses,
} from "./selection";

const CHANGE_DELAY_MS = 250;

// `tables()` returns the game data tables (item, recipe, path_type, ...);
// `initialGraph` is the document (see snapshot.js fromDocument) loaded by
// mount().
export function createGraphEngine({ tables, initialGraph }) {
    // Every field of the engine is declared here; other modules read and
    // write them but never add new ones.
    const t = {
        // Reactive UI state read by the Vue components: snapToGrid,
        // showAllBelts, selectedNode / selectedPath / selectedCount
        // (selection.js), contextMenu, canUndo / canRedo (editorControls.js),
        // and the transient mouse/keyboard state (shiftHeld, sourceId,
        // mouseDragSource, mouseOverNode, wasFixed, wasMoved, pressedKey).
        state: shallowReactive({ snapToGrid: true }),
        // Game data tables (database store).
        tables,

        // --- model ---
        // { nodes, links } being edited (links hold node objects).
        graphData: null,
        // Next free node id.
        id: 0,
        // Adjacency: node id -> neighbour nodes (upstream / downstream).
        nodeIn: {},
        nodeOut: {},
        // node id -> strongly connected group, from the last analysis.
        singleToGroupNodeLookup: null,
        // Selected node objects (selection.js).
        selection: new Set(),
        // Copied subgraph (JSON of a compact graph) and how many times it
        // was pasted (editorControls.js).
        clipboard: null,
        pasteCount: 0,
        // Error of the last mount() when the initial graph couldn't be
        // loaded (the engine then starts empty), else null.
        loadError: null,

        // --- rendering (d3 selections / objects, set by createGraph) ---
        inputSvg: null,
        svgGroup: null,
        graphNodesGroup: null,
        graphLinksGroup: null,
        dragLine: null,
        zoom_handler: null,
        simulation: null,

        // --- transient interaction state ---
        // A node is being dragged (keeps the simulation warm).
        isDraggingNode: false,
        // Nodes moved along with the dragged node of a multi-selection
        // (mouseEvents.js), or null.
        groupDrag: null,
        // Swallow the canvas click that ends a box selection (selection.js).
        suppressCanvasClick: false,
    };

    t.setState = (patch) => Object.assign(t.state, patch);

    t.deselectAll = () => deselectAll(t);
    t.selectAll = () => selectAllNodes(t);

    // Events (engine.on(name, listener) returns an unsubscribe function):
    //  - "change"    (snapshot): the graph was edited. Debounced: anything
    //                that edits the graph calls markChanged(); listeners get
    //                one snapshot ({ compact, key }) once edits pause.
    //                Consumed by undo history and autosave.
    //  - "loadError" (error): mount() couldn't load the initial graph and
    //                started empty (also kept in engine.loadError for
    //                listeners attached after mount).
    const listeners = { change: new Set(), loadError: new Set() };

    t.on = (event, listener) => {
        listeners[event].add(listener);
        return () => listeners[event].delete(listener);
    };

    const emit = (event, payload) => {
        listeners[event].forEach((listener) => listener(payload));
    };

    let changeTimer = null;

    const emitChange = () => {
        clearTimeout(changeTimer);
        changeTimer = null;
        if (!t.graphData) return;
        emit("change", t.snapshot());
    };

    t.markChanged = () => {
        clearTimeout(changeTimer);
        changeTimer = setTimeout(emitChange, CHANGE_DELAY_MS);
    };

    // Deliver a pending notification now (e.g. before undo).
    t.flushChanges = () => {
        if (changeTimer) emitChange();
    };

    installEditorControls(t);

    t.addNode = (nodeData) => {
        add_node(nodeData, t);
    };

    t.resetCamera = () => {
        t.inputSvg
            .transition()
            .duration(constants.resetCameraDurationMs)
            .call(t.zoom_handler.transform, d3.zoomIdentity);
        t.updateGraphHelper();
    };

    t.jiggle = () => {
        t.graphData.nodes.forEach((node) => {
            node.x = 0;
            node.y = 0;
        });
        t.updateGraphHelper();
    };

    t.fixNodes = () => {
        t.graphData.nodes.forEach((node) => {
            node.fx = node.x;
            node.fy = node.y;
        });
        t.updateGraphHelper();
    };

    t.unfixNodes = () => {
        t.graphData.nodes.forEach((node) => {
            node.fx = null;
            node.fy = null;
            node.vx = 0;
            node.vy = 0;
        });
        t.updateGraphHelper();
    };

    t.createGraph = (inputSvg, nodes = [], links = []) => {
        t.graphData = { nodes, links };

        t.id = nextFreeId(nodes);
        assignMissingIds(nodes, t);
        t.inputSvg = inputSvg;

        t.svgGroup = inputSvg
            .append("g")
            .attr("class", "objects")
            .attr("id", "svgGroup");

        const graphObjects = t.svgGroup;

        inputSvg.on("click", function () {
            if (t.suppressCanvasClick) return;
            deselectAll(t);
        });

        // Shift-drag (or Shift+Ctrl-drag to add) on empty canvas: box select.
        // The zoom filter below ignores modified mousedowns so it won't pan.
        inputSvg.on("mousedown.boxselect", () => {
            const ev = d3.event;
            if (!ev.shiftKey || ev.button !== 0) return;
            if (ev.target.closest && ev.target.closest(".node-data-class")) {
                return;
            }
            ev.preventDefault();
            startBoxSelection(t);
        });

        d3.select(window)
            .on("keydown", function (d) {
                svgKeyDown.call(this, d, t);
            })
            .on("keyup", function (d) {
                svgKeyUp.call(this, d, t);
            });

        t.zoom_handler = d3
            .zoom()
            .on("zoom", () => zoom_actions(graphObjects))
            // d3's default filter drops every ctrl-modified event, which left
            // Ctrl+wheel to the browser's page zoom. Accept wheel events with
            // any modifier; keep modified mousedowns for selection/linking.
            .filter(() => {
                const ev = d3.event;
                if (ev.type === "wheel") return true;
                return !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.button;
            })
            .scaleExtent(constants.zoomExtent);
        t.zoom_handler(inputSvg);
        inputSvg.on("dblclick.zoom", null);

        const defs = graphObjects.append("defs");
        appendMarkerAttributes(
            defs
                .append("svg:marker")
                .attr("id", "default-path-arrow")
                .attr("refX", 35),
        );

        appendMarkerAttributes(
            defs
                .append("svg:marker")
                .attr("id", "highlight-path-arrow-orange")
                .attr("fill", "orange")
                .attr("refX", 24),
        );

        appendMarkerAttributes(
            defs
                .append("svg:marker")
                .attr("id", "pipe-path-arrow")
                .attr("fill", constants.pipeColor)
                .attr("refX", 35),
        );

        appendMarkerAttributes(
            defs
                .append("svg:marker")
                .attr("id", "dragged-end-arrow")
                .attr("refX", 7),
        );

        const filter = defs
            .append("filter")
            .attr("id", "drop-shadow")
            .attr("height", "130%")
            .attr("width", "130%")
            .attr("filterUnits", "userSpaceOnUse");

        filter
            .append("feGaussianBlur")
            .attr("in", "SourceAlpha")
            .attr("stdDeviation", 5)
            .attr("result", "blur");

        filter
            .append("feOffset")
            .attr("in", "blur")
            .attr("result", "offsetBlur");

        filter
            .append("feFlood")
            .attr("in", "offsetBlur")
            .attr("flood-color", "white")
            .attr("flood-opacity", "1")
            .attr("result", "offsetColor");

        filter
            .append("feComposite")
            .attr("in", "offsetColor")
            .attr("in2", "offsetBlur")
            .attr("operator", "in")
            .attr("result", "offsetBlur");

        const feMerge = filter.append("feMerge");
        feMerge.append("feMergeNode").attr("in", "offsetBlur");
        feMerge.append("feMergeNode").attr("in", "SourceGraphic");

        t.dragLine = graphObjects
            .append("g")
            .append("svg:path")
            .attr("class", "link dragline line-object hidden")
            .attr("d", "M0,0L0,0")
            .attr("stroke", () => d3.color("#000000"))
            .style("marker-end", "url(#dragged-end-arrow)");

        const graphLinksGroup = graphObjects
            .append("g")
            .attr("class", "links-g-group");

        const graphNodesGroup = graphObjects
            .append("g")
            .attr("class", "nodes-g-group");

        const simulation = initSimulation();

        t.graphNodesGroup = graphNodesGroup;
        t.graphLinksGroup = graphLinksGroup;
        t.simulation = simulation;
        t.updateGraphHelper();
    };

    t.updateGraphHelper = () => {
        updateGraph.call(t, t.simulation, t.graphNodesGroup, t.graphLinksGroup);
        syncSelectionClasses(t);
        t.markChanged();
    };

    t.clearGraphDataRaw = () => {
        const parent = d3.select(d3.select("#mainRender").node().parentElement);
        d3.select("#mainRender").selectAll("*").remove();
        d3.select("#mainRender").remove();

        return parent.append("svg").attr("id", "mainRender");
    };

    t.clearGraphData = () => {
        deselectAll(t);
        const svg = t.clearGraphDataRaw();
        t.createGraph(svg);
    };

    t.loadGraphData = (data) => {
        // Decode before touching the SVG so a bad payload leaves the current
        // graph intact.
        const { nodes, links } = fromDocument(
            data,
            t.tables(),
        );
        const svg = t.clearGraphDataRaw();
        t.createGraph(svg, nodes, links);
    };

    // { compact, key } of the current graph (see snapshot.js).
    t.snapshot = () => takeSnapshot(t.graphData);

    // Replace the whole graph (e.g. when switching schematics).
    t.replaceGraphData = (data) => {
        deselectAll(t);
        t.loadGraphData(data);
        t.analyze();
        // Undo must not cross schematics: history belongs to the old graph.
        t.resetHistory();
    };

    // Share code for the current graph (the part of a share link after '#').
    t.buildShareCode = () => buildShareCode(toCompact(t.graphData));

    // analyzeGraph only computes; repaint the arcs from its results.
    const repaintEfficiencyArcs = () =>
        editEfficiencyArc("efficiency", 59, 322);

    t.analyze = () => {
        analyzeGraph.call(t);
        repaintEfficiencyArcs();
        t.updateGraphHelper();
    };

    t.optimize = () => {
        analyzeGraph.call(t, true);
        repaintEfficiencyArcs();
        updateAllOverclockCalculations();
        t.updateGraphHelper();
    };

    t.mount = () => {
        try {
            t.loadGraphData(initialGraph);
        } catch (e) {
            console.error("Failed to load graph, starting empty", e);
            t.loadError = e;
            emit("loadError", e);
            t.createGraph(t.clearGraphDataRaw());
        }
        t.analyze();
        t.resetHistory();
    };

    return t;
}
