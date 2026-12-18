import * as d3 from "d3";
import constants from "./constants";

// All node/path selection logic lives here.
//
// Nodes: `t.selection` (a Set of node objects) is the single source of truth;
// `t.state.selectedNode` mirrors it when exactly one node is selected so the
// single-node side panels keep working, and `t.state.selectedCount` mirrors
// its size.
// Path: `t.state.selectedPath` holds the one selected link (paths and nodes
// are never selected at the same time).

const updateSelectionState = (t) => {
    const size = t.selection.size;
    t.setState({
        selectedNode: size === 1 ? t.selection.values().next().value : null,
        selectedCount: size,
    });
    syncSelectionClasses(t);
};

export const syncSelectionClasses = (t) => {
    if (!t.graphNodesGroup) return;
    t.graphNodesGroup
        .selectAll(".node-data-class")
        .classed(constants.selectedNodeClass, (d) => t.selection.has(d));
};

const hidePathHighlights = () => {
    d3.selectAll("." + constants.lineStylingFullClass).attr("display", "none");
};

export const clearPathSelection = (t) => {
    hidePathHighlights();
    t.setState({ selectedPath: null });
};

export const clearNodeSelection = (t) => {
    d3.selectAll("." + constants.selectedNodeClass)
        .classed(constants.selectedNodeClass, false)
        .classed(constants.graphNodeGrabbedClass, false);
    t.selection.clear();
    t.setState({ selectedNode: null, selectedCount: 0 });
};

export const deselectAll = (t) => {
    clearPathSelection(t);
    clearNodeSelection(t);
};

export const setSelectedNodes = (t, nodes) => {
    t.selection.clear();
    nodes.forEach((node) => t.selection.add(node));
    updateSelectionState(t);
};

export const addSelectedNodes = (t, nodes) => {
    nodes.forEach((node) => t.selection.add(node));
    updateSelectionState(t);
};

export const selectAllNodes = (t) => {
    deselectAll(t);
    setSelectedNodes(t, t.graphData.nodes);
};

// Plain click: select only this node; clicking the only selected node again
// deselects it.
export const selectNode = (t, node) => {
    const wasOnlySelection = t.selection.size === 1 && t.selection.has(node);
    deselectAll(t);
    if (!wasOnlySelection) setSelectedNodes(t, [node]);
};

export const toggleNodeSelection = (t, node) => {
    clearPathSelection(t);
    if (t.selection.has(node)) {
        t.selection.delete(node);
    } else {
        t.selection.add(node);
    }
    updateSelectionState(t);
};

export const unselectNode = (t, node) => {
    if (!t.selection.has(node)) return;
    t.selection.delete(node);
    updateSelectionState(t);
};

export const getSelectedNodes = (t) => [...t.selection];

// Click on a path: select it (highlighting its full-styling elements, found
// under `pathGroupEl`); clicking the selected path again deselects it.
export const togglePathSelection = (t, path, pathGroupEl) => {
    const wasSelected = t.state.selectedPath === path;
    deselectAll(t);
    if (wasSelected) return;
    t.setState({ selectedPath: path });
    d3.select(pathGroupEl)
        .selectAll("." + constants.lineStylingFullClass)
        .attr("display", "inherit");
};

// Shift-drag on empty canvas draws a rectangle; nodes whose centre falls
// inside it get selected (Shift+Ctrl adds to the existing selection).
export const startBoxSelection = (t) => {
    const additive = d3.event.ctrlKey || d3.event.metaKey;
    const groupNode = t.svgGroup.node();
    const origin = d3.mouse(groupNode);
    const startClient = [d3.event.clientX, d3.event.clientY];
    let moved = false;

    const rect = t.svgGroup
        .append("rect")
        .attr("class", "selection-box")
        .attr("x", origin[0])
        .attr("y", origin[1])
        .attr("width", 0)
        .attr("height", 0);

    const bounds = () => {
        const current = d3.mouse(groupNode);
        return {
            x0: Math.min(origin[0], current[0]),
            y0: Math.min(origin[1], current[1]),
            x1: Math.max(origin[0], current[0]),
            y1: Math.max(origin[1], current[1]),
        };
    };

    d3.select(window)
        .on("mousemove.boxselect", () => {
            d3.event.preventDefault();
            if (
                Math.abs(d3.event.clientX - startClient[0]) > 3 ||
                Math.abs(d3.event.clientY - startClient[1]) > 3
            ) {
                moved = true;
            }
            const b = bounds();
            rect.attr("x", b.x0)
                .attr("y", b.y0)
                .attr("width", b.x1 - b.x0)
                .attr("height", b.y1 - b.y0);
        })
        .on("mouseup.boxselect", () => {
            d3.select(window)
                .on("mousemove.boxselect", null)
                .on("mouseup.boxselect", null);
            rect.remove();
            if (!moved) return;

            const b = bounds();
            const inside = t.graphData.nodes.filter(
                (n) => n.x >= b.x0 && n.x <= b.x1 && n.y >= b.y0 && n.y <= b.y1,
            );
            clearPathSelection(t);
            if (additive) {
                addSelectedNodes(t, inside);
            } else {
                setSelectedNodes(t, inside);
            }

            // swallow the click that follows this mouseup so the canvas
            // click handler doesn't immediately clear the new selection
            t.suppressCanvasClick = true;
            setTimeout(() => {
                t.suppressCanvasClick = false;
            }, 0);
        });
};
