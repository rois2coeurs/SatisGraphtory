// One snapshot of the graph state, used by undo history, autosave, the
// clipboard and share links.
//
// The compact form (see shareSerialization.js) stores ids instead of table
// rows. The key is a string that changes only when the user changed
// something: positions of unfixed nodes drift with the force simulation, so
// they are left out of it.
import {
    serializeGraphForShare,
    deserializeGraphFromShare,
} from './shareSerialization';
import { documentVersion, FORMAT_VERSION } from './codec';

export const toCompact = (graphData) => serializeGraphForShare(graphData);

export const fromCompact = (compact, tables) =>
    deserializeGraphFromShare(compact, tables);

export const toKey = (compact) =>
    JSON.stringify({
        nodes: compact.nodes.map((n) => {
            const copy = { ...n };
            delete copy.raw;
            if (copy.fx == null) {
                delete copy.x;
                delete copy.y;
            }
            return copy;
        }),
        links: compact.links,
    });

export const takeSnapshot = (graphData) => {
    const compact = toCompact(graphData);
    return { compact, key: toKey(compact) };
};

// Decoded document (codec.js) -> { nodes, links } ready for the engine.
// Documents older than 0.02 embed full node objects (legacy share links).
export const fromDocument = (doc, tables) => {
    if (documentVersion(doc) >= FORMAT_VERSION) {
        return fromCompact(doc.graphData, tables);
    }
    return doc.graphData;
};

// Key of a decoded document, or null when it cannot be compared (legacy
// format or malformed).
export const documentKey = (doc) => {
    if (documentVersion(doc) < FORMAT_VERSION || !doc.graphData) return null;
    return toKey(doc.graphData);
};
