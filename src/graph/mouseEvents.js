import { addPath, canLink } from "./edgeActions";
import * as d3 from "d3";
import constants from "./constants";
import { nodeBox } from "./render/nodeView";
import { portPosition } from "./ports";

export const drag_start = (engine, d, simulation, event) => {
    if (engine.interaction.linkDrag) {
        engine.interaction.mouseDragSource = d;
    } else {
        if (!event.active) simulation.alphaTarget(constants.simulationAlpha).restart();
        engine.interaction.wasFixed = d.fx !== null && d.fy != null;

        // dragging one node of a multi-selection moves the whole group
        const selection = engine.selection;
        engine.groupDrag = null;
        if (selection && selection.size > 1 && selection.has(d)) {
            engine.groupDrag = {
                originX: event.x,
                originY: event.y,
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

// The <g> of a node.
const nodeElement = (engine, node) =>
    engine.graphNodesGroup
        .selectAll(".node-data-class")
        .filter((d) => d === node);

// Outlines `node`'s card (or nothing, for null) as the link drop target in
// `color`, dashed when the drop would be refused, removing the outline of
// the previous target.
const highlightLinkTarget = (engine, node, color, refused = false) => {
    const previous = engine.interaction.linkTarget;
    if (previous && previous !== node) {
        nodeElement(engine, previous).select(".link-target-ring").remove();
    }
    engine.interaction.linkTarget = node;
    if (!node) return;
    const element = nodeElement(engine, node);
    let ring = element.select(".link-target-ring");
    if (ring.empty()) {
        const { x0, y0, x1, y1 } = nodeBox(node);
        const pad = 7;
        ring = element
            .insert("rect", ":first-child")
            .attr("class", "link-target-ring")
            .attr("x", x0 - pad)
            .attr("y", y0 - pad)
            .attr("width", x1 - x0 + 2 * pad)
            .attr("height", y1 - y0 + 2 * pad)
            .attr("rx", 18)
            .attr("fill", "none")
            .attr("stroke-width", 4)
            .attr("vector-effect", "non-scaling-stroke")
            .style("pointer-events", "none");
    }
    ring.attr("stroke", color).attr("stroke-dasharray", refused ? "8 5" : null);
};

// Shows `reason` next to the cursor (`screen`: [x, y] in svg pixels), or
// hides the label for null.
const showDragLabel = (engine, reason, screen) => {
    const label = engine.dragLabel;
    if (!label) return;
    if (!reason) {
        label.attr("display", "none");
        return;
    }
    label.attr("display", null).attr(
        "transform",
        "translate(" + (screen[0] + 16) + "," + (screen[1] + 22) + ")",
    );
    const text = label.select("text");
    if (text.text() !== reason) {
        text.text(reason).attr("x", 8).attr("y", 12);
        const box = text.node().getBBox();
        label
            .select("rect")
            .attr("width", box.width + 16)
            .attr("height", 24);
    }
};

// The mouse event or the touch (both have clientX / clientY) behind d3
// drag event `event`.
const pointerOf = (event) => {
    const source = event.sourceEvent || event;
    const touches = source.changedTouches;
    if (touches && touches.length) {
        return [...touches].find((t) => t.identifier === event.identifier) || touches[0];
    }
    return source;
};

// The node under `pointer` (from pointerOf), or null. Read from the DOM
// rather than from mouseover, which touch doesn't fire.
const nodeUnderPointer = (pointer) => {
    const element = document.elementFromPoint(pointer.clientX, pointer.clientY);
    const g = element && element.closest && element.closest(".node-data-class");
    return g ? d3.select(g).datum() : null;
};

// Colours the drag line and the hovered node by whether dropping there
// would link (canLink), and says why not.
const updateLinkFeedback = (engine, hovered, pointer) => {
    const source = engine.interaction.mouseDragSource;
    const check =
        source && hovered && hovered !== source
            ? canLink(engine, source, hovered, { item: engine.interaction.linkItem })
            : null;
    engine.interaction.linkCheck = check;
    const state = check ? (check.ok ? "valid" : "invalid") : null;
    const color = state
        ? check.ok ? constants.linkValidColor : constants.linkInvalidColor
        : constants.linkDragColor;
    highlightLinkTarget(engine, check ? hovered : null, color, state === "invalid");
    engine.dragLine
        .attr("stroke", color)
        .style(
            "marker-end",
            "url(#dragged-end-arrow" + (state ? "-" + state : "") + ")",
        );
    showDragLabel(
        engine,
        check && !check.ok ? check.reason : null,
        d3.pointer(pointer, engine.svgElement),
    );
};

// Ends the link feedback (target outline, colours, label).
const clearLinkFeedback = (engine) => {
    highlightLinkTarget(engine, null);
    engine.interaction.linkCheck = null;
    engine.dragLine
        .attr("stroke", constants.linkDragColor)
        .style("marker-end", "url(#dragged-end-arrow)");
    showDragLabel(engine, null);
};

//make sure you can't drag the circle outside the box
export const drag_drag = (engine, d, event) => {
    // a long-press opened the node's menu: the finger moving on does nothing
    if (engine.interaction.longPressed) return;
    if (engine.interaction.linkDrag) {
        // a link drag (Shift, or from the connect handle): the line follows
        // the pointer, the node stays put
        const pointer = pointerOf(event);
        const mouse = d3.pointer(pointer, engine.svgGroup.node());
        updateLinkFeedback(engine, nodeUnderPointer(pointer), pointer);
        // from the output port it was drawn from, else the node's centre
        const port =
            engine.interaction.linkItem !== null
                ? portPosition(d, engine.interaction.linkItem)
                : null;
        const startX = d.x + (port ? port.x : 0);
        const startY = d.y + (port ? port.y : 0);
        engine.dragLine
            .classed("hidden", false)
            .attr(
                "d",
                "M" +
                    startX +
                    "," +
                    startY +
                    "L" +
                    mouse[0] +
                    "," +
                    mouse[1],
            );
    } else {
        d.fx = event.x;
        d.fy = event.y;
        const group = engine.groupDrag;
        if (group) {
            const dx = event.x - group.originX;
            const dy = event.y - group.originY;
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

export const drag_end = (engine, d, event) => {
    if (engine.interaction.linkDrag) {
        const target = event && !engine.interaction.longPressed
            ? nodeUnderPointer(pointerOf(event))
            : null;
        if (target) {
            const source = engine.interaction.mouseDragSource;
            // a drop back on the source just cancels the link
            if (target !== source) {
                const result = addPath(engine, source, target, {
                    item: engine.interaction.linkItem,
                });
                if (!result.ok) engine.notify(result.reason, { color: "warning" });
            }
        }
        clearLinkFeedback(engine);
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
            // moving a node changes no rate
            engine.markChanged({ analyze: false });
        } else if (!engine.interaction.wasFixed) {
            d.fx = null;
            d.fy = null;
            engine.markChanged({ analyze: false });
        }
    }
    engine.graphNodesGroup.select("." + constants.graphNodeGrabbedClass).classed(
        constants.graphNodeGrabbedClass,
        false,
    );
    engine.groupDrag = null;
    Object.assign(engine.interaction, {
        linkDrag: false,
        linkItem: null,
        longPressed: false,
        wasMoved: false,
        wasFixed: false,
    });
};
