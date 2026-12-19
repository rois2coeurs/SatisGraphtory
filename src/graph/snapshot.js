// One snapshot of the graph state, used by undo history, autosave, the
// clipboard and share links.
//
// The compact form (see shareSerialization.js) stores row keys instead of
// table rows. The key is a string that changes only when the user changed
// something: positions of unfixed nodes drift with the force simulation, so
// they are left out of it.
import {
    serializeGraphForShare,
    deserializeGraphFromShare,
    migrateCompactFromIds,
} from './shareSerialization';
import { documentVersion, FORMAT_VERSION, IDS_FORMAT_VERSION } from './codec';

export const toCompact = (graphData, tables) =>
    serializeGraphForShare(graphData, tables);

// Compact graph -> { nodes, links, problems } (see shareSerialization.js).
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

export const takeSnapshot = (graphData, tables) => {
    const compact = toCompact(graphData, tables);
    return { compact, key: toKey(compact) };
};

// Decoded document (codec.js) -> { nodes, links, problems } ready for the
// engine; `problems` lists nodes/links skipped because the rows they
// reference are missing. Version dispatch:
//  - 0.03+: compact form referencing rows by stable key,
//  - 0.02: compact form with positional ids, migrated to keys first,
//  - older: full node objects (legacy share links), used as they are.
export const fromDocument = (doc, tables) => {
    const version = documentVersion(doc);
    if (version >= FORMAT_VERSION) {
        return fromCompact(doc.graphData, tables);
    }
    if (version >= IDS_FORMAT_VERSION) {
        return fromCompact(migrateCompactFromIds(doc.graphData, tables), tables);
    }
    return { ...doc.graphData, problems: [] };
};

// Key of a decoded document, or null when it cannot be compared (older
// format or malformed).
export const documentKey = (doc) => {
    if (documentVersion(doc) < FORMAT_VERSION || !doc.graphData) return null;
    return toKey(doc.graphData);
};
