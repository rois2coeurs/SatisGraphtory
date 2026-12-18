import { shallowReactive } from "vue";
import * as d3 from "d3";
import { parse, stringify } from "flatted/esm";
import pako from "pako";
import Base64 from "Base64";

import { svgKeyDown, svgKeyUp } from "./keyboardEvents";
import {
    analyzeGraph,
    deselect_path_and_nodes,
    initSimulation,
    updateGraph,
    zoom_actions,
} from "./graphActions";
import { appendMarkerAttributes } from "./markerActions";
import { add_node, updateAllOverclockCalculations } from "./nodeActions";
import { saveHash } from "./util";
import constants from "./constants";
import {
    serializeGraphForShare,
    deserializeGraphFromShare,
} from "./shareSerialization";
import { installEditorControls } from "./editorControls";
import { startBoxSelection, syncSelectionClasses } from "./selection";

export const inflateGraphData = (data) =>
    parse(pako.inflate(Base64.atob(data), { to: "string" }));

export function createGraphEngine(parentAccessor) {
    const t = {
        state: shallowReactive({ snapToGrid: true }),
        props: { parentAccessor },
    };

    t.setState = (patch) => Object.assign(t.state, patch);
    t.selection = new Set();

    t.deselectAll = () => {
        deselect_path_and_nodes.call(t, t);
    };

    t.selectAll = () => {
        deselect_path_and_nodes.call(t, t);
        t.graphData.nodes.forEach((node) => t.selection.add(node));
        t.setState({
            selectedNode: t.selection.size === 1 ? t.graphData.nodes[0] : null,
            selectedCount: t.selection.size,
        });
        syncSelectionClasses(t);
    };

    installEditorControls(t);

    t.addNode = (nodeData) => {
        add_node(nodeData, t);
    };

    t.resetCamera = () => {
        t.inputSvg
            .transition()
            .duration(750)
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

        t.id = Math.max(...t.graphData.nodes.map((elem) => elem.id)) + 1;
        if (t.id === Number.NEGATIVE_INFINITY) {
            t.id = 0;
        }
        t.inputSvg = inputSvg;

        t.svgGroup = inputSvg
            .append("g")
            .attr("class", "objects")
            .attr("id", "svgGroup");

        const graphObjects = t.svgGroup;

        inputSvg.on("click", function () {
            if (t.suppressCanvasClick) return;
            deselect_path_and_nodes.call(this, t);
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
            .scaleExtent([0.1, 6]);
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
        t.scheduleHistoryCommit();
        if (t.onChange) t.onChange();
    };

    t.clearGraphDataRaw = () => {
        const parent = d3.select(d3.select("#mainRender").node().parentElement);
        d3.select("#mainRender").selectAll("*").remove();
        d3.select("#mainRender").remove();

        return parent.append("svg").attr("id", "mainRender");
    };

    t.clearGraphData = () => {
        deselect_path_and_nodes.call(t, t);
        const svg = t.clearGraphDataRaw();
        t.createGraph(svg);
    };

    t.loadGraphData = (data) => {
        // Decode before touching the SVG so a bad payload leaves the current
        // graph intact.
        const version = data.satisgraphtory && data.satisgraphtory.version;
        let nodes;
        let links;
        if (version >= 0.02) {
            const tables = t.props.parentAccessor.state.recipe;
            ({ nodes, links } = deserializeGraphFromShare(
                data.graphData,
                tables,
            ));
        } else {
            ({ nodes, links } = data.graphData);
        }
        const svg = t.clearGraphDataRaw();
        t.createGraph(svg, nodes, links);
    };

    // Uncompressed snapshot of the graph (flatted string). Cheap enough to
    // diff against the previous snapshot to detect changes for autosave.
    t.serializeSnapshot = () =>
        stringify({
            satisgraphtory: { version: 0.02 },
            graphData: serializeGraphForShare(t.graphData),
            playerData: {},
            secret: {},
        });

    t.compressSnapshot = (snapshot) =>
        Base64.btoa(pako.deflate(snapshot, { to: "string" }));

    t.compressGraphData = () => t.compressSnapshot(t.serializeSnapshot());

    // Replace the whole graph (e.g. when switching schematics).
    t.replaceGraphData = (data) => {
        deselect_path_and_nodes.call(t, t);
        t.deselectAll();
        t.loadGraphData(data);
        t.analyze();
        // Undo must not cross schematics: history belongs to the old graph.
        t.resetHistory();
    };

    t.uploadDataWithResponse = () => saveHash({ data: t.compressGraphData() });

    t.analyze = () => {
        analyzeGraph.call(t);
        t.updateGraphHelper();
    };

    t.optimize = () => {
        analyzeGraph.call(t, true);
        updateAllOverclockCalculations();
        t.updateGraphHelper();
    };

    t.mount = () => {
        try {
            t.loadGraphData(t.props.parentAccessor.state.coreGraphData);
        } catch (e) {
            console.error("Failed to load graph, starting empty", e);
            t.loadError = e;
            t.createGraph(t.clearGraphDataRaw());
        }
        t.analyze();
        t.resetHistory();
    };

    return t;
}
