// Keyboard access to the canvas. Every node <g> is a button
// (role="button", aria-label from render/describe.js nodeAriaLabel) with a
// roving tab stop: one node has tabindex="0" (engine.tabStopNode), the others
// "-1", so Tab enters the canvas at that node and leaves it after the last.
//
//   Tab / Shift+Tab    next / previous node in reading order (rows top to
//                      bottom, each left to right); past the ends, focus
//                      leaves the canvas as usual
//   arrow keys         the nearest node in that direction, preferring the
//                      nodes linked to the focused one
//   Enter / Space      select it (the inspector shows it); with Ctrl or
//                      Shift, add / remove it; in connect mode, tap it
//                      (connectMode.js)
//   Menu, Shift+F10    its context menu
//
// The focused node shows a dashed focus ring (canvas.css), distinct from
// the solid selection outline, and its tooltip.
import { connectTap } from "./connectMode";
import { elementOfNode } from "./graphActions";
import { shortcutsBlocked } from "./keyboardEvents";
import { nodeHover, open_context_menu, setHover } from "./nodeActions";
import { selectNode, toggleNodeSelection } from "./selection";

// Nodes whose centres are less than this apart vertically share a row.
export const ROW_TOLERANCE = 60;

const positionOf = (node) => [node.fx ?? node.x ?? 0, node.fy ?? node.y ?? 0];

// `nodes` in reading order: rows from top to bottom, each left to right.
export const readingOrder = (nodes) => {
    const sorted = nodes
        .map((node) => ({ node, at: positionOf(node) }))
        .sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0]);
    const rows = [];
    let row = null;
    sorted.forEach((entry) => {
        if (!row || entry.at[1] - row.y > ROW_TOLERANCE) {
            row = { y: entry.at[1], entries: [] };
            rows.push(row);
        }
        row.entries.push(entry);
    });
    return rows.flatMap((r) => r.entries.sort((a, b) => a.at[0] - b.at[0]).map((e) => e.node));
};

export const DIRECTIONS = {
    ArrowRight: [1, 0],
    ArrowLeft: [-1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

// The node of `candidates` nearest to `from` in direction [ux, uy]: within
// about 63° of it, distance along it counting once and distance across it
// twice. Null when there is none.
export const nearestInDirection = (from, candidates, [ux, uy]) => {
    const [x0, y0] = positionOf(from);
    let best = null;
    let bestScore = Infinity;
    candidates.forEach((node) => {
        if (node === from) return;
        const [x, y] = positionOf(node);
        const along = (x - x0) * ux + (y - y0) * uy;
        const across = Math.abs((x - x0) * uy - (y - y0) * ux);
        if (along <= 0 || across > 2 * along) return;
        const score = along + 2 * across;
        if (score < bestScore) {
            best = node;
            bestScore = score;
        }
    });
    return best;
};

// The node an arrow key moves to from `node`: the nearest linked node in
// that direction, else the nearest node at all.
export const nodeInDirection = (engine, node, key) => {
    const direction = DIRECTIONS[key];
    const linked = [...(engine.nodeIn[node.id] || []), ...(engine.nodeOut[node.id] || [])];
    return (
        nearestInDirection(node, linked, direction) ||
        nearestInDirection(node, engine.graphData.nodes, direction)
    );
};

// Moves the tab stop to `node` (or nowhere, for null).
const setTabStop = (engine, node) => {
    const previous = engine.tabStopNode;
    engine.tabStopNode = node;
    if (previous && previous !== node) {
        const element = elementOfNode(previous);
        if (element) element.setAttribute("tabindex", "-1");
    }
    if (node) {
        const element = elementOfNode(node);
        if (element) element.setAttribute("tabindex", "0");
    }
};

// Pans to `node` when its card isn't fully in view.
const reveal = (engine, node, element) => {
    const card = element.querySelector(".node-card") || element;
    const r = card.getBoundingClientRect();
    const view = engine.svgElement.getBoundingClientRect();
    const margin = 16;
    if (
        r.left < view.left + margin ||
        r.right > view.right - margin ||
        r.top < view.top + margin ||
        r.bottom > view.bottom - margin
    ) {
        engine.centerOn(node.id);
    }
};

// Gives `node` the keyboard focus (and the tab stop), panning to it.
export const focusNode = (engine, node) => {
    setTabStop(engine, node);
    const element = elementOfNode(node);
    if (!element) return;
    element.focus({ preventScroll: true });
    reveal(engine, node, element);
};

const nearestTo = (nodes, [x, y]) => {
    let best = null;
    let bestDistance = Infinity;
    nodes.forEach((node) => {
        const [nx, ny] = positionOf(node);
        const distance = Math.hypot(nx - x, ny - y);
        if (distance < bestDistance) {
            best = node;
            bestDistance = distance;
        }
    });
    return best;
};

// After a join: keeps the tab stop on a node of the graph (the first in
// reading order when its node is gone). When the focused node was removed
// (e.g. Delete), the focus moves to the nearest remaining node instead of
// falling back to the page.
export const syncTabStop = (engine) => {
    const nodes = engine.graphData.nodes;
    const stop = engine.tabStopNode;
    if (stop && nodes.includes(stop)) {
        setTabStop(engine, stop);
        return;
    }
    const lostFocus = !!stop && document.activeElement === document.body;
    if (lostFocus && nodes.length) {
        focusNode(engine, nearestTo(nodes, positionOf(stop)));
        return;
    }
    engine.tabStopNode = null;
    setTabStop(engine, readingOrder(nodes)[0] || null);
};

// Opens the context menu of `node` next to its card.
const openMenuAt = (engine, node, element) => {
    const card = (element.querySelector(".node-card") || element).getBoundingClientRect();
    open_context_menu(
        engine,
        node,
        { clientX: card.left + card.width / 2, clientY: card.bottom },
        false,
        { keyboard: true },
    );
};

// Enter / Space on a node.
const activate = (engine, node, event) => {
    if (engine.state.connectMode) {
        connectTap(engine, node);
    } else if (event.ctrlKey || event.metaKey || event.shiftKey) {
        toggleNodeSelection(engine, node);
    } else if (!(engine.selection.size === 1 && engine.selection.has(node))) {
        // unlike a click, Enter never deselects
        selectNode(engine, node);
    }
};

export const nodeKeyDown = (engine, node, element, event) => {
    if (shortcutsBlocked() || event.altKey) return;
    const key = event.key;
    if (key === "Enter" || key === " ") {
        event.preventDefault();
        if (!event.repeat) activate(engine, node, event);
        return;
    }
    if (key === "Tab") {
        if (event.ctrlKey || event.metaKey) return;
        const order = readingOrder(engine.graphData.nodes);
        const next = order[order.indexOf(node) + (event.shiftKey ? -1 : 1)];
        // past either end, the browser moves the focus out of the canvas
        if (!next) return;
        event.preventDefault();
        focusNode(engine, next);
        return;
    }
    if (DIRECTIONS[key]) {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        const next = nodeInDirection(engine, node, key);
        if (next) focusNode(engine, next);
        return;
    }
    if (key === "ContextMenu" || (key === "F10" && event.shiftKey)) {
        event.preventDefault();
        openMenuAt(engine, node, element);
    }
};

// Keyboard focus shows the tooltip; any focus takes the tab stop.
export const nodeFocused = (engine, node, element) => {
    setTabStop(engine, node);
    if (element.matches(":focus-visible")) setHover(engine, nodeHover(node, element));
};

export const nodeBlurred = (engine, node) => {
    const hover = engine.state.hover;
    if (hover && hover.target === node) setHover(engine, null);
};
