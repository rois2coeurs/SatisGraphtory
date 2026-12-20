import * as d3 from "d3";
import constants from "./constants";

// All node/path selection logic lives here.
//
// Nodes: `engine.selection` (a Set of node objects) is the single source of truth;
// `engine.state.selectedNode` mirrors it when exactly one node is selected so the
// single-node side panels keep working, and `engine.state.selectedCount` mirrors
// its size. `engine.state.selectionVersion` changes on every change of the
// node selection (e.g. a box select of as many other nodes).
// Path: `engine.state.selectedPath` holds the one selected link (paths and nodes
// are never selected at the same time).

const updateSelectionState = (engine) => {
    const size = engine.selection.size;
    engine.setState({
        selectedNode: size === 1 ? engine.selection.values().next().value : null,
        selectedCount: size,
        selectionVersion: engine.state.selectionVersion + 1,
    });
    syncSelectionClasses(engine);
};

export const syncSelectionClasses = (engine) => {
    if (!engine.graphNodesGroup) return;
    engine.graphNodesGroup
        .selectAll(".node-data-class")
        .classed(constants.selectedNodeClass, (d) => engine.selection.has(d))
        .attr("aria-pressed", (d) => (engine.selection.has(d) ? "true" : "false"));
};

const hidePathHighlights = (engine) => {
    if (!engine.graphLinksGroup) return;
    engine.graphLinksGroup
        .selectAll("." + constants.lineStylingFullClass)
        .attr("display", "none");
};

export const clearPathSelection = (engine) => {
    hidePathHighlights(engine);
    engine.setState({ selectedPath: null });
};

export const clearNodeSelection = (engine) => {
    if (engine.graphNodesGroup) {
        engine.graphNodesGroup
            .selectAll("." + constants.selectedNodeClass)
            .classed(constants.selectedNodeClass, false)
            .classed(constants.graphNodeGrabbedClass, false)
            .attr("aria-pressed", "false");
    }
    engine.selection.clear();
    engine.setState({
        selectedNode: null,
        selectedCount: 0,
        selectionVersion: engine.state.selectionVersion + 1,
    });
};

export const deselectAll = (engine) => {
    clearPathSelection(engine);
    clearNodeSelection(engine);
};

export const setSelectedNodes = (engine, nodes) => {
    engine.selection.clear();
    nodes.forEach((node) => engine.selection.add(node));
    updateSelectionState(engine);
};

export const addSelectedNodes = (engine, nodes) => {
    nodes.forEach((node) => engine.selection.add(node));
    updateSelectionState(engine);
};

export const selectAllNodes = (engine) => {
    deselectAll(engine);
    setSelectedNodes(engine, engine.graphData.nodes);
};

// Plain click: select only this node; clicking the only selected node again
// deselects it.
export const selectNode = (engine, node) => {
    const wasOnlySelection = engine.selection.size === 1 && engine.selection.has(node);
    deselectAll(engine);
    if (!wasOnlySelection) setSelectedNodes(engine, [node]);
};

export const toggleNodeSelection = (engine, node) => {
    clearPathSelection(engine);
    if (engine.selection.has(node)) {
        engine.selection.delete(node);
    } else {
        engine.selection.add(node);
    }
    updateSelectionState(engine);
};

export const unselectNode = (engine, node) => {
    if (!engine.selection.has(node)) return;
    engine.selection.delete(node);
    updateSelectionState(engine);
};

export const getSelectedNodes = (engine) => [...engine.selection];

// Click on a path: select it (highlighting its full-styling elements, found
// under `pathGroupEl`); clicking the selected path again deselects it.
export const togglePathSelection = (engine, path, pathGroupEl) => {
    const wasSelected = engine.state.selectedPath === path;
    deselectAll(engine);
    if (wasSelected) return;
    engine.setState({ selectedPath: path });
    d3.select(pathGroupEl)
        .selectAll("." + constants.lineStylingFullClass)
        .attr("display", "inherit");
};

// Select link `path` (and nothing else), e.g. from the factory summary.
export const selectPath = (engine, path) => {
    deselectAll(engine);
    if (!engine.graphLinksGroup) return;
    const groupEl = engine.graphLinksGroup
        .selectAll("." + constants.lineParentObjectClass)
        .filter((d) => d === path)
        .node();
    if (!groupEl) return;
    engine.setState({ selectedPath: path });
    d3.select(groupEl)
        .selectAll("." + constants.lineStylingFullClass)
        .attr("display", "inherit");
};

// Shift-drag on empty canvas draws a rectangle; nodes whose centre falls
// inside it get selected (Shift+Ctrl adds to the existing selection).
export const startBoxSelection = (engine, event) => {
    const additive = event.ctrlKey || event.metaKey;
    const groupNode = engine.svgGroup.node();
    const origin = d3.pointer(event, groupNode);
    const startClient = [event.clientX, event.clientY];
    let moved = false;

    const rect = engine.svgGroup
        .append("rect")
        .attr("class", "selection-box")
        .attr("x", origin[0])
        .attr("y", origin[1])
        .attr("width", 0)
        .attr("height", 0);

    const bounds = (ev) => {
        const current = d3.pointer(ev, groupNode);
        return {
            x0: Math.min(origin[0], current[0]),
            y0: Math.min(origin[1], current[1]),
            x1: Math.max(origin[0], current[0]),
            y1: Math.max(origin[1], current[1]),
        };
    };

    d3.select(window)
        .on("mousemove.boxselect", (ev) => {
            ev.preventDefault();
            if (
                Math.abs(ev.clientX - startClient[0]) > 3 ||
                Math.abs(ev.clientY - startClient[1]) > 3
            ) {
                moved = true;
            }
            const b = bounds(ev);
            rect.attr("x", b.x0)
                .attr("y", b.y0)
                .attr("width", b.x1 - b.x0)
                .attr("height", b.y1 - b.y0);
        })
        .on("mouseup.boxselect", (ev) => {
            d3.select(window)
                .on("mousemove.boxselect", null)
                .on("mouseup.boxselect", null);
            rect.remove();
            if (!moved) return;

            const b = bounds(ev);
            const inside = engine.graphData.nodes.filter(
                (n) => n.x >= b.x0 && n.x <= b.x1 && n.y >= b.y0 && n.y <= b.y1,
            );
            clearPathSelection(engine);
            if (additive) {
                addSelectedNodes(engine, inside);
            } else {
                setSelectedNodes(engine, inside);
            }

            // swallow the click that follows this mouseup so the canvas
            // click handler doesn't immediately clear the new selection
            engine.suppressCanvasClick = true;
            setTimeout(() => {
                engine.suppressCanvasClick = false;
            }, 0);
        });
};
