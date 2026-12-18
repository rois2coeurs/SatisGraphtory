import { addPath } from "./edgeActions";
import * as d3 from "d3";
import constants from "./constants";

// V2 functions
export const drag_start = function (d, simulation, graphSvg) {
    if (graphSvg.state && graphSvg.state.shiftHeld) {
        //ignore drag...it's probably not important.
        graphSvg.setState({ mouseDragSource: d });
    } else {
        if (!d3.event.active) simulation.alphaTarget(0.3).restart();
        graphSvg.setState({ wasFixed: d.fx !== null && d.fy != null });

        // dragging one node of a multi-selection moves the whole group
        const selection = graphSvg.selection;
        graphSvg.groupDrag = null;
        if (selection && selection.size > 1 && selection.has(d)) {
            graphSvg.groupDrag = {
                originX: d3.event.x,
                originY: d3.event.y,
                items: [...selection]
                    .filter((n) => n !== d)
                    .map((n) => ({
                        node: n,
                        x: n.fx ?? n.x,
                        y: n.fy ?? n.y,
                    })),
            };
        }
    }
};

//make sure you can't drag the circle outside the box
export const drag_drag = (d, graphSvg) => {
    if (graphSvg.state && graphSvg.state.shiftHeld) {
        //ignore drag...it's probably not important.
        graphSvg.dragLine
            .classed("hidden", false)
            .attr(
                "d",
                "M" +
                    d.x +
                    "," +
                    d.y +
                    "L" +
                    d3.mouse(graphSvg.svgGroup.node())[0] +
                    "," +
                    d3.mouse(graphSvg.svgGroup.node())[1],
            );
    } else {
        d.fx = d3.event.x;
        d.fy = d3.event.y;
        const group = graphSvg.groupDrag;
        if (group) {
            const dx = d3.event.x - group.originX;
            const dy = d3.event.y - group.originY;
            group.items.forEach((item) => {
                item.node.fx = item.x + dx;
                item.node.fy = item.y + dy;
            });
        }
        graphSvg.setState({ wasMoved: true });
    }
};

const round_up = function (x, factor) {
    return Math.round(x / factor) * factor;
};

export const drag_end = (d, graphSvg, _simulation) => {
    if (graphSvg.state && graphSvg.state.shiftHeld) {
        if (graphSvg.state.mouseOverNode) {
            const source = graphSvg.state.mouseDragSource;
            const target = graphSvg.state.mouseOverNode;
            addPath.call(
                this,
                graphSvg,
                source,
                target,
            );
        }
        graphSvg.dragLine.classed("hidden", true).attr("d", "M0,0L0,0");
    } else {
        if (graphSvg.state && graphSvg.state.wasMoved) {
            const moved = [d];
            if (graphSvg.groupDrag) {
                graphSvg.groupDrag.items.forEach((item) => moved.push(item.node));
            }
            moved.forEach((n) => {
                if (graphSvg.state.snapToGrid && n.fx != null) {
                    n.fx = round_up(n.fx, 100);
                    n.fy = round_up(n.fy, 100);
                }
                n.x = n.fx;
                n.y = n.fy;
            });
            if (graphSvg.scheduleHistoryCommit) graphSvg.scheduleHistoryCommit();
        } else if (graphSvg.state && !graphSvg.state.wasFixed) {
            d.fx = null;
            d.fy = null;
        }
    }
    d3.select("." + constants.graphNodeGrabbedClass).classed(
        constants.graphNodeGrabbedClass,
        false,
    );
    graphSvg.groupDrag = null;
    graphSvg.setState({ shiftHeld: false, wasMoved: false, wasFixed: false });
};
