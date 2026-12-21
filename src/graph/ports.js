// Output ports: a recipe machine with byproducts has one connect handle per
// output item (main product first, then its byproducts), on the right edge
// of its card. Dragging a port draws a belt carrying that item, and belts
// start at the port of the item they carry (render/linkView.js). Other
// nodes have no ports ([]) and keep their single connect handle.
import { isProducer } from "./nodeKinds";

// Graph units: ports sit on the right edge (x = PORT_X), spread over
// PORT_SPAN around the plate's centre, whatever the zoom level; below the
// "missing output" arrows of the card's top-right corner (nodeView.js).
export const PORT_X = 62;
const PORT_SPAN = 72;

// [{ itemId, icon, name }] of node `node`, or [] when it has a single
// output (or no recipe).
export const outputPorts = (node) => {
    if (!isProducer(node)) return [];
    const recipe = node.data.recipe;
    const byproducts = recipe.byproducts || [];
    if (!byproducts.length || !recipe.item) return [];
    return [recipe.item, ...byproducts.map((b) => b.item)]
        .filter(Boolean)
        .map((item) => ({ itemId: item.id, icon: item.icon, name: item.name }));
};

// The item a link from a node with ports carries: its carriesItem, or the
// main product for an old link that says none.
export const linkPortItem = (link) => {
    if (link.carriesItem != null) return link.carriesItem;
    const source = link.source;
    return isProducer(source) && source.data.recipe.item
        ? source.data.recipe.item.id
        : null;
};

// y of port `index` of `count`, relative to the node's centre.
export const portY = (index, count) => {
    const step = PORT_SPAN / count;
    return -PORT_SPAN / 2 + step * (index + 0.5);
};

// { x, y } (relative to the node's centre) of the port of item `itemId`
// on `node`, or null when the node has no such port.
export const portPosition = (node, itemId) => {
    const ports = outputPorts(node);
    const index = ports.findIndex((p) => p.itemId === itemId);
    if (index < 0) return null;
    return { x: PORT_X, y: portY(index, ports.length) };
};

// Items of `node` that a link already carries (links from engine.graphData).
export const claimedPortItems = (engine, node) =>
    new Set(
        engine.graphData.links
            .filter((l) => l.source.id === node.id)
            .map(linkPortItem)
            .filter((id) => id !== null && id !== undefined),
    );
