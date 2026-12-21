import { shallowReactive } from "vue";
import * as d3 from "d3";

import { svgKeyDown, svgKeyUp } from "./keyboardEvents";
import {
    analyzeGraph,
    initSimulation,
    positionGraph,
    refreshGraph,
    updateGraph,
    zoom_actions,
} from "./graphActions";
import { appendMarkerAttributes } from "./markerActions";
import {
    add_node,
    applyOverclock,
    assignMissingIds,
    close_context_menu,
    setHover,
    delete_node,
    duplicate_node,
    nextFreeId,
    overclockLabelElement,
    updateAllOverclockCalculations,
} from "./nodeActions";
import { nodeElement, renderNodeLabel } from "./render/nodeView";
import { setStorageConfig } from "./storage";
import { applyZoomLevel } from "./render/semanticZoom";
import { addPath, linkCandidates, removePath } from "./edgeActions";
import { renderLinkLabel, renderLinkLabels } from "./render/linkView";
import { setInfiniteSource, setInfiniteSourceConfig } from "./infiniteSource";
import { buildShareCode } from "./codec";
import constants from "./constants";
import { findFreeSpot } from "./placement";
import { fromDocument, takeSnapshot, toCompact } from "./snapshot";
import { installEditorControls } from "./editorControls";
import { markConnectCandidates, setConnectMode, setConnectSource } from "./connectMode";
import { focusNode } from "./nodeFocus";
import { rebuildAdjacency } from "./algorithms";
import {
    deselectAll,
    selectAllNodes,
    selectNode,
    selectPath,
    startBoxSelection,
    syncSelectionClasses,
} from "./selection";

const CHANGE_DELAY_MS = 250;
// Rates are re-solved this long after the last model edit (live analysis).
// Shorter than CHANGE_DELAY_MS so the "change" snapshot (undo history,
// autosave) is taken after the analysis.
const ANALYZE_DELAY_MS = 80;

// `tables()` returns the game data tables (item, recipe, path_type, ...);
// `initialGraph` is the document (see snapshot.js fromDocument) loaded by
// mount().
export function createGraphEngine({ tables, initialGraph }) {
    // Every field of the engine is declared here; other modules read and
    // write them but never add new ones.
    const engine = {
        // Reactive UI state read by the Vue components: snapToGrid,
        // showAllBelts, selectedNode / selectedPath / selectedCount /
        // selectionVersion (selection.js), contextMenu, missingItemMenu,
        // hover (nodeActions.js),
        // canUndo / canRedo (editorControls.js),
        // connectMode / connectSource (connectMode.js).
        // `revision` counts model changes (every markChanged(), so every
        // redraw, set* method and mouse edit) and analyses: read it in a
        // computed / watch to re-evaluate when a node or its rates change
        // (nodes themselves aren't reactive).
        state: shallowReactive({
            snapToGrid: true,
            revision: 0,
            selectionVersion: 0,
            connectMode: false,
            connectSource: null,
        }),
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

        // --- rendering ---
        // The <svg> element the graph is drawn in (given to mount()).
        svgElement: null,
        // d3 selections / objects, set by createGraph.
        inputSvg: null,
        svgGroup: null,
        graphNodesGroup: null,
        graphLinksGroup: null,
        dragLine: null,
        // Label near the cursor saying why a Shift-drag drop would be
        // refused (mouseEvents.js); outside the zoomed group.
        dragLabel: null,
        zoom_handler: null,
        simulation: null,
        // node id -> links touching it, for moving only what moved
        // (graphActions.js positionGraph).
        linksByNodeId: null,
        // Semantic zoom level, "far" | "mid" | "full" (render/semanticZoom.js).
        zoomLevel: null,
        // Node holding the canvas' tab stop (nodeFocus.js), or null.
        tabStopNode: null,

        // --- transient interaction state (not reactive) ---
        // Mouse/keyboard state of the current gesture (nodeActions.js,
        // mouseEvents.js, keyboardEvents.js).
        interaction: {
            // The press on a node started a link drag (Shift held, or the
            // press was on its connect handle): dragging draws a link.
            linkDrag: false,
            // Id of the node the link drag started from.
            sourceId: null,
            // Item of the output port the link drag started from
            // (ports.js), or null: canLink then guesses the item.
            linkItem: null,
            // Node the link drag started from / node under the mouse.
            mouseDragSource: null,
            mouseOverNode: null,
            // Node highlighted as the link drag's drop target, and the
            // canLink result for it (mouseEvents.js).
            linkTarget: null,
            linkCheck: null,
            // The dragged node was pinned before the drag / has moved.
            wasFixed: false,
            wasMoved: false,
            // keyCode of the key held down (ignore key repeat).
            pressedKey: null,
            // A long-press opened the node's menu during this drag: the
            // rest of the gesture does nothing (touchGestures.js).
            longPressed: false,
        },
        // A node is being dragged (keeps the simulation warm).
        isDraggingNode: false,
        // Nodes moved along with the dragged node of a multi-selection
        // (mouseEvents.js), or null.
        groupDrag: null,
        // Swallow the canvas click that ends a box selection (selection.js).
        suppressCanvasClick: false,
    };

    engine.setState = (patch) => Object.assign(engine.state, patch);

    engine.deselectAll = () => deselectAll(engine);
    engine.selectAll = () => selectAllNodes(engine);
    // Plain-click selection of one node (toggles off if it is the only one).
    engine.selectNode = (node) => selectNode(engine, node);
    // Select one belt or pipe (and nothing else).
    engine.selectLink = (link) => selectPath(engine, link);
    engine.closeContextMenu = () => close_context_menu(engine);
    // Give node `node` the keyboard focus, panning to it (nodeFocus.js).
    engine.focusNode = (node) => {
        if (node && engine.graphData && engine.graphData.nodes.includes(node)) focusNode(engine, node);
    };
    // Connect mode (connectMode.js): tap a source node, then a target.
    engine.setConnectMode = (on) => setConnectMode(engine, on);
    engine.toggleConnectMode = () => setConnectMode(engine, !engine.state.connectMode);
    engine.closeMissingItemMenu = () => engine.setState({ missingItemMenu: null });

    // Nodes `node` could be linked to for item `itemId` (see linkCandidates).
    engine.linkCandidates = (node, itemId, side) =>
        linkCandidates(engine, node, itemId, side);

    // Link `source` -> `target`; tells the user why when refused. Returns
    // whether the link was added.
    engine.connect = (source, target) => {
        const result = addPath(engine, source, target);
        if (!result.ok) engine.notify(result.reason, { color: "warning" });
        return result.ok;
    };

    // Events (engine.on(name, listener) returns an unsubscribe function):
    //  - "change"    (snapshot): the graph was edited. Debounced: anything
    //                that edits the graph calls markChanged(); listeners get
    //                one snapshot ({ compact, key }) once edits pause.
    //                Consumed by undo history and autosave.
    //  - "loadError" (error): mount() couldn't load the initial graph and
    //                started empty, or (error.partial) loaded it without
    //                the nodes listed in error.problems (also kept in
    //                engine.loadError for listeners attached after mount).
    //  - "notify"    ({ text, color, key }): a short message for the user
    //                (toast). Messages with the same key replace each other
    //                without re-opening the toast (e.g. "Overclock 135%"
    //                while the wheel turns).
    const listeners = { change: new Set(), loadError: new Set(), notify: new Set() };

    engine.on = (event, listener) => {
        listeners[event].add(listener);
        return () => listeners[event].delete(listener);
    };

    const emit = (event, payload) => {
        listeners[event].forEach((listener) => listener(payload));
    };

    engine.notify = (text, { color = "info", key } = {}) => {
        emit("notify", { text, color, key });
    };

    let changeTimer = null;
    let analyzeTimer = null;

    const emitChange = () => {
        clearTimeout(changeTimer);
        changeTimer = null;
        if (!engine.graphData) return;
        // the snapshot comes after the rates of the edit it records
        runPendingAnalysis();
        emit("change", engine.snapshot());
    };

    // Re-solves the rates and redraws what depends on them. Not an edit:
    // bumps state.revision (panels re-read the rates) without scheduling a
    // "change", so it never creates a history entry or a change loop.
    const analyzeNow = () => {
        clearTimeout(analyzeTimer);
        analyzeTimer = null;
        if (!engine.graphData || !engine.graphNodesGroup) return;
        rebuildAdjacency(engine);
        analyzeGraph(engine);
        // analyzeGraph only computes; redraw the labels that changed (no
        // join, no simulation reheat: the analysis adds and removes nothing).
        refreshGraph(engine);
        syncSelectionClasses(engine);
        engine.state.revision += 1;
    };

    const runPendingAnalysis = () => {
        if (analyzeTimer) analyzeNow();
    };

    // Call after any edit of the graph model: bumps state.revision now and
    // schedules the debounced analysis and "change" event. Pass
    // { analyze: false } for edits that can't change any rate (moving
    // nodes).
    engine.markChanged = ({ analyze = true } = {}) => {
        engine.state.revision += 1;
        if (analyze) {
            clearTimeout(analyzeTimer);
            analyzeTimer = setTimeout(analyzeNow, ANALYZE_DELAY_MS);
        }
        clearTimeout(changeTimer);
        changeTimer = setTimeout(emitChange, CHANGE_DELAY_MS);
    };

    // Deliver a pending notification now (e.g. before undo).
    engine.flushChanges = () => {
        if (changeTimer) emitChange();
        else runPendingAnalysis();
    };

    installEditorControls(engine);

    engine.addNode = (nodeData) => {
        add_node(engine, nodeData);
    };

    // Canvas coordinates of a point given in client (window) pixels.
    engine.clientToCanvas = ([clientX, clientY]) => {
        const rect = engine.svgElement.getBoundingClientRect();
        return d3.zoomTransform(engine.inputSvg.node())
            .invert([clientX - rect.left, clientY - rect.top]);
    };

    // Adds a node on the free spot nearest to `clientPoint` ([x, y] in
    // client pixels, e.g. where a palette entry was dropped): one undo step.
    engine.addNodeAt = (nodeData, clientPoint) => {
        const at = engine.clientToCanvas(clientPoint);
        engine.batch(() => {
            add_node(engine, nodeData);
            const others = engine.graphData.nodes.filter((node) => node !== nodeData);
            const [x, y] = findFreeSpot(others, at, {
                step: constants.gridSize,
                spacing: constants.placementSpacing,
                snap: engine.state.snapToGrid,
            });
            nodeData.x = nodeData.fx = x;
            nodeData.y = nodeData.fy = y;
            engine.updateGraphHelper();
        });
    };

    engine.resetCamera = () => {
        engine.inputSvg
            .transition()
            .duration(constants.resetCameraDurationMs)
            .call(engine.zoom_handler.transform, d3.zoomIdentity);
        engine.updateGraphHelper();
    };

    // Size of the canvas in screen pixels.
    const viewSize = () => {
        const el = engine.svgElement;
        return el ? { width: el.clientWidth, height: el.clientHeight } : { width: 0, height: 0 };
    };

    // Move the camera to `transform` (a d3.zoomIdentity-based transform),
    // animated over `duration` ms (0: at once).
    const setCamera = (transform, duration) => {
        if (!engine.inputSvg || !engine.zoom_handler) return;
        const target = duration
            ? engine.inputSvg.transition().duration(duration)
            : engine.inputSvg.interrupt();
        target.call(engine.zoom_handler.transform, transform);
    };

    // Zoom and pan so every node is in view, `padding` screen px from the
    // edges. The zoom stays within constants.zoomExtent and never exceeds
    // constants.maxFitZoom (a lone node isn't blown up). An empty graph
    // gets the default camera.
    engine.fitToGraph = (padding = constants.fitPadding, { duration = 0 } = {}) => {
        const { width, height } = viewSize();
        const nodes = engine.graphData ? engine.graphData.nodes : [];
        if (!width || !height) return;
        if (!nodes.length) {
            setCamera(d3.zoomIdentity, duration);
            return;
        }
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        nodes.forEach((node) => {
            const x = node.fx ?? node.x ?? 0;
            const y = node.fy ?? node.y ?? 0;
            x0 = Math.min(x0, x);
            y0 = Math.min(y0, y);
            x1 = Math.max(x1, x);
            y1 = Math.max(y1, y);
        });
        const margin = constants.nodeExtent;
        x0 -= margin;
        y0 -= margin;
        x1 += margin;
        y1 += margin;
        const [minZoom, maxZoom] = constants.zoomExtent;
        const fit = Math.min(
            (width - 2 * padding) / (x1 - x0),
            (height - 2 * padding) / (y1 - y0),
        );
        const k = Math.max(minZoom, Math.min(maxZoom, constants.maxFitZoom, fit));
        const transform = d3.zoomIdentity
            .translate(width / 2 - (k * (x0 + x1)) / 2, height / 2 - (k * (y0 + y1)) / 2)
            .scale(k);
        setCamera(transform, duration);
    };

    // Pan so graph point (x, y) is in the middle of the view, keeping the
    // zoom. Returns false when the view has no size yet.
    const centerOnPoint = (x, y, duration) => {
        const { width, height } = viewSize();
        if (!width || !height) return false;
        const k = d3.zoomTransform(engine.inputSvg.node()).k;
        setCamera(
            d3.zoomIdentity.translate(width / 2 - k * x, height / 2 - k * y).scale(k),
            duration,
        );
        return true;
    };
    const nodePosition = (node) => [node.fx ?? node.x ?? 0, node.fy ?? node.y ?? 0];

    // Pan so node `nodeId` is in the middle of the view, keeping the zoom.
    // Returns false when there is no such node.
    engine.centerOn = (nodeId, { duration = constants.fitDurationMs } = {}) => {
        const node = engine.graphData && engine.graphData.nodes.find((n) => n.id === nodeId);
        if (!node) return false;
        return centerOnPoint(...nodePosition(node), duration);
    };

    // Same for the midpoint of `link` (a belt or pipe of graphData.links).
    engine.centerOnLink = (link, { duration = constants.fitDurationMs } = {}) => {
        if (!link || !engine.graphData || !engine.graphData.links.includes(link)) return false;
        const [x0, y0] = nodePosition(link.source);
        const [x1, y1] = nodePosition(link.target);
        return centerOnPoint((x0 + x1) / 2, (y0 + y1) / 2, duration);
    };

    // Zoom factor of one zoom-in step (buttons and +/- keys).
    engine.zoomStep = constants.zoomStep;

    // Zoom by `factor` around the centre of the view, animated.
    engine.zoomBy = (factor) => {
        if (!engine.inputSvg || !engine.zoom_handler) return;
        engine.inputSvg
            .transition()
            .duration(constants.zoomStepDurationMs)
            .call(engine.zoom_handler.scaleBy, factor);
    };

    engine.jiggle = () => {
        engine.graphData.nodes.forEach((node) => {
            node.x = 0;
            node.y = 0;
        });
        engine.updateGraphHelper();
    };

    engine.fixNodes = () => {
        engine.graphData.nodes.forEach((node) => {
            node.fx = node.x;
            node.fy = node.y;
        });
        engine.updateGraphHelper();
    };

    engine.unfixNodes = () => {
        engine.graphData.nodes.forEach((node) => {
            node.fx = null;
            node.fy = null;
            node.vx = 0;
            node.vy = 0;
        });
        engine.updateGraphHelper();
    };

    engine.createGraph = (inputSvg, nodes = [], links = []) => {
        engine.graphData = { nodes, links };

        engine.id = nextFreeId(nodes);
        assignMissingIds(engine, nodes);
        engine.inputSvg = inputSvg;

        engine.svgGroup = inputSvg
            .append("g")
            .attr("class", "objects")
            .attr("id", "svgGroup")
            .classed("connect-mode", !!engine.state.connectMode);

        const graphObjects = engine.svgGroup;

        // the tooltip hides on any press (drags, box selection) and while
        // the view moves
        inputSvg.on("mousedown.hover", () => setHover(engine, null), true);

        inputSvg.on("click", function () {
            if (engine.suppressCanvasClick) return;
            if (engine.state.connectSource) setConnectSource(engine, null);
            deselectAll(engine);
        });

        // Shift-drag (or Shift+Ctrl-drag to add) on empty canvas: box select.
        // The zoom filter below ignores modified mousedowns so it won't pan.
        inputSvg.on("mousedown.boxselect", (ev) => {
            if (!ev.shiftKey || ev.button !== 0) return;
            if (ev.target.closest && ev.target.closest(".node-data-class")) {
                return;
            }
            ev.preventDefault();
            startBoxSelection(engine, ev);
        });

        d3.select(window)
            .on("keydown", (event) => svgKeyDown(engine, event))
            .on("keyup", () => svgKeyUp(engine));

        engine.zoom_handler = d3
            .zoom()
            .on("zoom", (event) => {
                zoom_actions(graphObjects, event);
                // cards change size with the level: re-place the belts
                if (applyZoomLevel(engine, event.transform.k) && engine.graphData) {
                    positionGraph(engine);
                }
                setHover(engine, null);
            })
            // d3's default filter drops every ctrl-modified event, which left
            // Ctrl+wheel to the browser's page zoom. Accept wheel events with
            // any modifier; keep modified mousedowns for selection/linking.
            .filter((ev) => {
                if (ev.type === "wheel") return true;
                return !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.button;
            })
            // d3 v6+ zooms 10x faster on Ctrl+wheel (meant for trackpad
            // pinch); keep the d3 v5 speed for plain and Ctrl+wheel alike.
            .wheelDelta((ev) =>
                -ev.deltaY * (ev.deltaMode === 1 ? 0.05 : ev.deltaMode ? 1 : 0.002))
            .scaleExtent(constants.zoomExtent);
        engine.zoom_handler(inputSvg);
        inputSvg.on("dblclick.zoom", null);

        const defs = graphObjects.append("defs");
        // arrowheads of belts, pipes and the selected link: tip at the end
        // of the line (which stops at the target's card), fixed size,
        // coloured by canvas.css
        ["default-path-arrow", "pipe-path-arrow", "selected-path-arrow"].forEach((id) => {
            appendMarkerAttributes(
                defs
                    .append("svg:marker")
                    .attr("id", id)
                    .attr("class", "link-arrow")
                    .attr("markerUnits", "userSpaceOnUse")
                    .attr("refX", 10),
                12,
            );
        });

        appendMarkerAttributes(
            defs
                .append("svg:marker")
                .attr("id", "dragged-end-arrow")
                .attr("refX", 7),
        );
        [["valid", constants.linkValidColor], ["invalid", constants.linkInvalidColor]]
            .forEach(([name, color]) => {
                appendMarkerAttributes(
                    defs
                        .append("svg:marker")
                        .attr("id", "dragged-end-arrow-" + name)
                        .attr("fill", color)
                        .attr("refX", 7),
                );
            });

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

        engine.dragLine = graphObjects
            .append("g")
            .append("svg:path")
            .attr("class", "link dragline line-object hidden")
            .attr("d", "M0,0L0,0")
            .attr("stroke", constants.linkDragColor)
            .style("pointer-events", "none")
            .style("marker-end", "url(#dragged-end-arrow)");

        const graphLinksGroup = graphObjects
            .append("g")
            .attr("class", "links-g-group");

        const graphNodesGroup = graphObjects
            .append("g")
            .attr("class", "nodes-g-group");

        // drawn last, in screen coordinates (not zoomed)
        engine.dragLabel = inputSvg
            .append("g")
            .attr("class", "drag-label")
            .attr("display", "none")
            .style("pointer-events", "none");
        engine.dragLabel
            .append("rect")
            .attr("rx", 4)
            .attr("fill", constants.linkInvalidColor);
        engine.dragLabel
            .append("text")
            .attr("fill", "white")
            .attr("font-family", "Roboto, sans-serif")
            .attr("font-size", 13)
            .style("dominant-baseline", "central");

        const simulation = initSimulation(engine);

        engine.graphNodesGroup = graphNodesGroup;
        engine.graphLinksGroup = graphLinksGroup;
        engine.simulation = simulation;
        // level class of the new root <g>, for the current zoom
        engine.zoomLevel = null;
        applyZoomLevel(engine, d3.zoomTransform(inputSvg.node()).k);
        engine.updateGraphHelper();
    };

    // Inside engine.batch() the redraw is deferred to the end of the batch.
    let batchDepth = 0;
    let batchNeedsRedraw = false;

    engine.updateGraphHelper = () => {
        if (batchDepth) {
            batchNeedsRedraw = true;
            return;
        }
        updateGraph(engine);
        syncSelectionClasses(engine);
        if (engine.state.connectSource) markConnectCandidates(engine);
        engine.markChanged();
    };

    // Runs `fn()` (several edits through the public methods) as one undo
    // step, redrawing once at the end. Earlier pending edits get their own
    // history entry first. Returns what `fn` returns.
    engine.batch = (fn) => {
        if (!batchDepth) engine.flushChanges();
        batchDepth += 1;
        try {
            return fn();
        } finally {
            batchDepth -= 1;
            if (!batchDepth) {
                if (batchNeedsRedraw) {
                    batchNeedsRedraw = false;
                    engine.updateGraphHelper();
                }
                engine.flushChanges();
            }
        }
    };

    // Empties the svg element (createGraph then redraws into it and
    // re-registers its listeners and zoom).
    engine.clearGraphDataRaw = () => {
        const svg = d3.select(engine.svgElement);
        svg.interrupt();
        svg.selectAll("*").remove();
        return svg;
    };

    engine.clearGraphData = () => {
        deselectAll(engine);
        const svg = engine.clearGraphDataRaw();
        engine.createGraph(svg);
        engine.fitToGraph();
    };

    // Loads a document; returns the list of nodes/links skipped because the
    // rows they reference are missing (see snapshot.js fromDocument).
    engine.loadGraphData = (data) => {
        // Decode before touching the SVG so a bad payload leaves the current
        // graph intact.
        const { nodes, links, problems } = fromDocument(
            data,
            engine.tables(),
        );
        if (problems.length) console.warn("Skipped while loading graph:", problems);
        const svg = engine.clearGraphDataRaw();
        engine.createGraph(svg, nodes, links);
        return problems;
    };

    // { compact, key } of the current graph (see snapshot.js).
    engine.snapshot = () => takeSnapshot(engine.graphData, engine.tables());

    // Replace the whole graph (e.g. when switching schematics). Returns the
    // skipped nodes/links, like loadGraphData.
    engine.replaceGraphData = (data) => {
        deselectAll(engine);
        const problems = engine.loadGraphData(data);
        engine.analyze();
        engine.fitToGraph();
        // Undo must not cross schematics: history belongs to the old graph.
        engine.resetHistory();
        return problems;
    };

    // Share code for the current graph (the part of a share link after '#').
    engine.buildShareCode = () =>
        buildShareCode(toCompact(engine.graphData, engine.tables()));

    // Re-solve the rates now (load, undo/redo; edits schedule it
    // themselves through markChanged).
    engine.analyze = analyzeNow;

    // Set every machine's overclock to the lowest one its inputs can feed.
    // Returns how many machines changed overclock (0: nothing was edited).
    engine.optimize = () => {
        const before = new Map(
            engine.graphData.nodes.map((node) => [node, node.overclock]),
        );
        rebuildAdjacency(engine);
        analyzeGraph(engine, true);
        updateAllOverclockCalculations(engine);
        // redraw from a plain analysis of the new overclocks, like any edit
        analyzeNow();
        const changed = engine.graphData.nodes.filter(
            (node) => before.has(node) &&
                Math.abs((node.overclock ?? 100) - (before.get(node) ?? 100)) > 1e-9,
        ).length;
        if (changed) engine.markChanged({ analyze: false });
        return changed;
    };

    // --- model edits from the UI; each one redraws what it changed ---

    // Switch a node or link to `instance` (one of its upgradeTypes).
    engine.setNodeTier = (nodeOrLink, instance) => {
        nodeOrLink.instance = instance;
        if (nodeOrLink.source) {
            renderLinkLabel(
                engine,
                engine.graphLinksGroup.select(
                    "#path-parent" + nodeOrLink.source.id + "-" + nodeOrLink.target.id + " .link-label",
                ),
                nodeOrLink,
            );
        } else {
            renderNodeLabel(engine, nodeElement(engine, nodeOrLink), nodeOrLink);
        }
        engine.updateGraphHelper();
    };

    // Set a machine's overclock (percent) and refresh its label.
    engine.setOverclock = (node, overclock) => {
        applyOverclock(node, overclock, overclockLabelElement(engine, node));
        engine.markChanged();
    };

    // Remove a node and its links.
    engine.deleteNode = (node) => {
        delete_node(engine, node);
        engine.updateGraphHelper();
    };

    // Remove a link (belt or pipe).
    engine.deleteLink = (link) => {
        if (engine.graphData.links.indexOf(link) === -1) return;
        if (engine.state.selectedPath === link) engine.setState({ selectedPath: null });
        removePath(engine, link);
        engine.updateGraphHelper();
    };

    // Copy a node next to the original; returns the copy.
    engine.duplicateNode = (node) => duplicate_node(engine, node);

    // Turn a Container's infinite-source mode on / off (infiniteSource.js).
    engine.setInfiniteSource = (node, enabled) => {
        setInfiniteSource(node, enabled, engine.tables().item);
        engine.updateGraphHelper();
    };

    // Change an infinite source's { itemIds, quantity, time }.
    engine.setInfiniteSourceConfig = (node, patch) => {
        setInfiniteSourceConfig(node, patch, engine.tables().item);
        engine.updateGraphHelper();
    };

    // Show every link's throughput rows, or only those of links with a
    // problem.
    engine.setShowAllBelts = (value) => {
        engine.setState({ showAllBelts: value });
        renderLinkLabels(engine);
    };

    // Change a storage node's mode / item / rate (see storage.js).
    engine.setStorageConfig = (node, patch) => {
        setStorageConfig(engine, node, patch);
    };

    // Draws the initial graph into `svgElement`.
    engine.mount = (svgElement) => {
        engine.svgElement = svgElement;
        try {
            const problems = engine.loadGraphData(initialGraph);
            if (problems.length) {
                const e = new Error(`Skipped ${problems.length} part(s) of the graph`);
                e.partial = true;
                e.problems = problems;
                engine.loadError = e;
                emit("loadError", e);
            }
        } catch (e) {
            console.error("Failed to load graph, starting empty", e);
            engine.loadError = e;
            emit("loadError", e);
            engine.createGraph(engine.clearGraphDataRaw());
        }
        engine.analyze();
        engine.fitToGraph();
        engine.resetHistory();
    };

    return engine;
}
