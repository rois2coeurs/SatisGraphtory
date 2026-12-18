import * as d3 from "d3";
import constants from "./constants";

// Multi-node selection. `t.selection` is the source of truth (a Set of node
// objects); `t.state.selectedNode` mirrors it when exactly one node is
// selected so the single-node side panels keep working.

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

export const clearPathSelection = (t) => {
    d3.selectAll("." + constants.lineStylingFullClass).attr("display", "none");
    t.setState({ selectedPath: null });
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

export const getSelectedNodes = (t) => {
    if (t.selection.size) return [...t.selection];
    return t.state.selectedNode ? [t.state.selectedNode] : [];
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
