import { addPath } from "./edgeActions";
import * as d3 from "d3";
import constants from "./constants";

export const drag_start = (engine, d, simulation) => {
    if (engine.interaction.shiftHeld) {
        //ignore drag...it's probably not important.
        engine.interaction.mouseDragSource = d;
    } else {
        if (!d3.event.active) simulation.alphaTarget(constants.simulationAlpha).restart();
        engine.interaction.wasFixed = d.fx !== null && d.fy != null;

        // dragging one node of a multi-selection moves the whole group
        const selection = engine.selection;
        engine.groupDrag = null;
        if (selection && selection.size > 1 && selection.has(d)) {
            engine.groupDrag = {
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
export const drag_drag = (engine, d) => {
    if (engine.interaction.shiftHeld) {
        //ignore drag...it's probably not important.
        engine.dragLine
            .classed("hidden", false)
            .attr(
                "d",
                "M" +
                    d.x +
                    "," +
                    d.y +
                    "L" +
                    d3.mouse(engine.svgGroup.node())[0] +
                    "," +
                    d3.mouse(engine.svgGroup.node())[1],
            );
    } else {
        d.fx = d3.event.x;
        d.fy = d3.event.y;
        const group = engine.groupDrag;
        if (group) {
            const dx = d3.event.x - group.originX;
            const dy = d3.event.y - group.originY;
            group.items.forEach((item) => {
                item.node.fx = item.x + dx;
                item.node.fy = item.y + dy;
            });
        }
        engine.interaction.wasMoved = true;
    }
};

const round_up = function (x, factor) {
    return Math.round(x / factor) * factor;
};

export const drag_end = (engine, d) => {
    if (engine.interaction.shiftHeld) {
        if (engine.interaction.mouseOverNode) {
            const source = engine.interaction.mouseDragSource;
            const target = engine.interaction.mouseOverNode;
            addPath(engine, source, target);
        }
        engine.dragLine.classed("hidden", true).attr("d", "M0,0L0,0");
    } else {
        if (engine.interaction.wasMoved) {
            const moved = [d];
            if (engine.groupDrag) {
                engine.groupDrag.items.forEach((item) => moved.push(item.node));
            }
            moved.forEach((n) => {
                if (engine.state.snapToGrid && n.fx != null) {
                    n.fx = round_up(n.fx, constants.gridSize);
                    n.fy = round_up(n.fy, constants.gridSize);
                }
                n.x = n.fx;
                n.y = n.fy;
            });
            engine.markChanged();
        } else if (!engine.interaction.wasFixed) {
            d.fx = null;
            d.fy = null;
            engine.markChanged();
        }
    }
    engine.graphNodesGroup.select("." + constants.graphNodeGrabbedClass).classed(
        constants.graphNodeGrabbedClass,
        false,
    );
    engine.groupDrag = null;
    Object.assign(engine.interaction, {
        shiftHeld: false,
        wasMoved: false,
        wasFixed: false,
    });
};
