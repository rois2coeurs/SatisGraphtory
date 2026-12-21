import constants from "./constants";
import { removePath } from "./edgeActions";
import * as d3 from "d3";
import { spliceUtil } from "./util";
import { selectNode, toggleNodeSelection, unselectNode } from "./selection";

import { isStorageSink } from "./storage";
import { findFreeSpot } from "./placement";
import { connectTap } from "./connectMode";

const hasId = (node) => Number.isFinite(node.id);

// First id not used by any node (0 for an empty graph). Nodes without a
// numeric id are ignored here and get one from assignMissingIds.
export const nextFreeId = (nodes) =>
    nodes.reduce((next, node) => (hasId(node) ? Math.max(next, node.id + 1) : next), 0);

// Gives every node lacking a numeric id a fresh one, starting at engine.id.
export const assignMissingIds = (engine, nodes) => {
    nodes.forEach((node) => {
        if (!hasId(node)) node.id = engine.id++;
    });
};

// a sink storage is a dead end: it has no outputs
export const effectiveOutputSlots = (node) =>
    isStorageSink(node)
        ? 0
        : Math.max(node.instance.output_slots, (node.allowedOut || []).length);

export const add_node = (engine, d) => {
    // Pan/zoom currently drawn: zoom_actions sets svgGroup's transform to
    // "translate(x,y) scale(k)" (no transform yet on a fresh graph).
    const transform = engine.svgGroup.node().transform.baseVal.consolidate();
    const { a: k = 1, e: tx = 0, f: ty = 0 } = transform ? transform.matrix : {};

    const bodyEl = engine.svgElement.parentElement;
    const width = bodyEl.clientWidth;
    const height = bodyEl.clientHeight;

    // Canvas coordinates of the middle of the view.
    const viewCenter = [(0.5 * width - tx) / k, (0.5 * height - ty) / k];

    if (!hasId(d)) d.id = engine.id++;

    // nearest free spot to the middle of the view (never on another node)
    const [x, y] = findFreeSpot(engine.graphData.nodes, viewCenter, {
        step: constants.gridSize,
        spacing: constants.placementSpacing,
        snap: engine.state.snapToGrid,
    });
    d.x = d.fx = x;
    d.y = d.fy = y;

    d.overclock = d.overclock || 100;
    engine.graphData.nodes.push(d);
    engine.updateGraphHelper();
};

export const delete_node = (engine, node) => {
    unselectNode(engine, node);

    const toSplice = engine.graphData.links.filter(function (l) {
        return l.source.id === node.id || l.target.id === node.id;
    });

    toSplice.map(function (l) {
        removePath(engine, l);
    });
    spliceUtil(engine.graphData.nodes, node);
};

export const duplicate_node = (engine, original) => {
    const clone = {
        id: engine.id++,
        x: (original.x || 0) + constants.duplicateOffset,
        y: (original.y || 0) + constants.duplicateOffset,
        fx: (original.fx ?? original.x ?? 0) + constants.duplicateOffset,
        fy: (original.fy ?? original.y ?? 0) + constants.duplicateOffset,
        data: original.data,
        machine: original.machine,
        instance: original.instance,
        upgradeTypes: original.upgradeTypes,
        allowedIn: (original.allowedIn || []).slice(),
        allowedOut: (original.allowedOut || []).slice(),
        overclock: original.overclock,
    };

    if (original.infiniteSource) {
        clone.infiniteSource = true;
        clone.quantityPerInfinite = original.quantityPerInfinite;
        clone.timePerInfinite = original.timePerInfinite;
        clone.allowedInClobbered = (original.allowedInClobbered || []).slice();
    }

    if (original.storage) {
        clone.storage = { ...original.storage };
        clone.containedItems = clone.storage.itemId != null
            ? (original.containedItems || []).slice()
            : [];
        if (clone.storage.itemId != null && original.transportType) {
            clone.transportType = original.transportType;
        }
    }

    engine.graphData.nodes.push(clone);
    engine.updateGraphHelper();
    return clone;
};

// The tier `step` places (+1 up, -1 down) from the current one of a node
// or link, or null when there is none.
export const adjacentTier = (node, step) => {
    if (!node.upgradeTypes) return null;
    const index = node.upgradeTypes.indexOf(node.instance) + step;
    if (index < 0 || index >= node.upgradeTypes.length) return null;
    return node.upgradeTypes[index];
};

export const can_upgrade_tier = (node) =>
    !!node.upgradeTypes &&
    node.upgradeTypes.indexOf(node.instance) + 1 < node.upgradeTypes.length;

export const can_downgrade_tier = (node) =>
    !!node.upgradeTypes && node.upgradeTypes.indexOf(node.instance) > 0;

export const node_clicked = (engine, d, event) => {
    if (engine.state.connectMode) {
        connectTap(engine, d);
        return;
    }
    const ev = event;
    if (ev && (ev.ctrlKey || ev.metaKey || ev.shiftKey)) {
        toggleNodeSelection(engine, d);
    } else {
        selectNode(engine, d);
    }
};

// Context menu of a node, or of a link (belt / pipe) when `link` is true.
// `keyboard`: opened from the keyboard, so the menu takes the focus and
// gives it back to the node when it closes (NodeContextMenu.vue).
export const open_context_menu = (engine, target, event, link = false, { keyboard = false } = {}) => {
    engine.setState({
        missingItemMenu: null,
        contextMenu: {
            node: link ? null : target,
            link: link ? target : null,
            x: event.clientX,
            y: event.clientY,
            keyboard,
        },
    });
};

export const close_context_menu = (engine) => {
    engine.setState({ contextMenu: null });
};

// What the pointer is over, for the canvas tooltip (CanvasTooltip.vue):
// engine.state.hover = { kind: "node" | "link", target, x, y, left } (x,
// y: client coordinates of the tooltip's top-left corner; left: the x of
// its top-right corner when it doesn't fit on the right), or null. Not set while a
// node or a link is being dragged.
export const setHover = (engine, hover) => {
    const current = engine.state.hover;
    if (!hover && !current) return;
    if (hover && (engine.interaction.linkDrag || engine.isDraggingNode)) hover = null;
    if (hover && current && current.target === hover.target) return;
    engine.setState({ hover });
};

// The hover (see setHover) of node `d` (its <g> element `element`): the
// tooltip goes right of the card, clear of the connect handle when shown.
export const nodeHover = (d, element) => {
    const card = d3.select(element).select(".node-card").node() || element;
    const rect = card.getBoundingClientRect();
    const handle = d3.select(element).select(".connect-handle").node();
    const handleRight = handle ? handle.getBoundingClientRect().right : 0;
    const right = Math.max(rect.right, handleRight);
    return { kind: "node", target: d, x: right + 8, y: rect.top, left: rect.left - 8 };
};

// `element` is the node's <g> element.
export const node_mouse_over = (engine, d, element) => {
    engine.interaction.mouseOverNode = d;
    // shows the connect handle, before nodeHover measures it
    d3.select(element).classed(constants.graphNodeHoverClass, true);
    setHover(engine, nodeHover(d, element));
};

export const node_mouse_out = (engine, element) => {
    engine.interaction.mouseOverNode = null;
    d3.select(element).classed(constants.graphNodeHoverClass, false);
    setHover(engine, null);
};

// A press on a node's connect handle (nodeView.js), or on any node in
// connect mode, starts a link drag, like Shift. A press on an output port
// sets engine.interaction.linkItem, the item the link will carry. Pointer events come before
// the mouse / touch events d3.drag listens to, so this works for the mouse,
// pens and touch alike.
export const node_pointer_down = (engine, d, event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const target = event.target;
    const handle = target && target.closest ? target.closest(".connect-handle") : null;
    engine.interaction.linkItem = null;
    if (!handle && !engine.state.connectMode) return;
    engine.interaction.linkDrag = true;
    engine.interaction.sourceId = d.id;
    // an output port (ports.js): the link carries its item
    const item = handle ? handle.getAttribute("data-item") : null;
    if (item !== null && item !== "") engine.interaction.linkItem = Number(item);
};

export const node_mouse_down = (engine, d, element, event) => {
    if (event.shiftKey) {
        engine.interaction.linkDrag = true;
        engine.interaction.sourceId = d.id;
    } else if (!engine.interaction.linkDrag) {
        d3.select(element).classed(constants.graphNodeGrabbedClass, true);
    }
};

export const node_mouse_up = (engine) => {
    // Only triggered if it's not a drag
    engine.interaction.linkDrag = false;
};

// Refreshes the overclock label of every node.
export const updateAllOverclockCalculations = (engine) => {
    updateOverclock(
        engine.graphNodesGroup.selectAll("." + constants.overclockedTextClass),
    );
};

// The overclock labels of a node (full and compact caption).
export const overclockLabelElement = (engine, node) =>
    engine.graphNodesGroup
        .selectAll(".node-data-class")
        .filter((d) => d === node)
        .selectAll("." + constants.overclockedTextClass);

// Alt+wheel on node `d` (its <g> element `element`): overclock +-`step`
// percent, clamped to constants.minOverclock..maxOverclock. Returns the new
// overclock.
export const adjustOverclock = (d, element, step) => {
    const next = Math.round((d.overclock ?? 100) + step);
    d.overclock = Math.min(constants.maxOverclock, Math.max(constants.minOverclock, next));
    updateOverclock(
        d3.select(element).selectAll("." + constants.overclockedTextClass),
    );
    return d.overclock;
};

// Sets the overclock of `d` and refreshes its label `textElement`.
export const applyOverclock = (d, overclock, textElement) => {
    d.overclock = overclock;
    updateOverclock(textElement);
};

// Overclock part of a node's caption ("134%").
export const updateOverclock = function (textElement) {
    textElement.text(function (d) {
        return Math.round(d.overclock) + "%";
    });
};

// Opens the menu of nodes `node` can be linked to for item `itemId`
// (side "in": it needs the item, "out": it produces it).
export const open_missing_item_menu = (engine, node, itemId, side, event) => {
    engine.setState({
        contextMenu: null,
        missingItemMenu: {
            node,
            itemId,
            side,
            x: event.clientX,
            y: event.clientY,
        },
    });
};

