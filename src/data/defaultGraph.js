// Graph shown to first-time visitors (and when no autosave can be restored):
// a small Modular Frame factory fed by one pure Iron Ore miner.
//
// Format 0.02 document (see graph/codec.js and graph/shareSerialization.js):
// nodes and links reference table rows by id. Re-encoded from the legacy
// 0.01 blob that embedded rows of an older dataset; its pass-through
// Container (between the first splitter and a smelter) was replaced by a
// direct belt, since storage nodes are now sinks or sources only.
const defaultGraph = Object.freeze({
    satisgraphtory: { version: 0.02 },
    graphData: {
        nodes: [
            { id: 0, x: 1400, y: 400, fx: 1400, fy: 400, overclock: 7, instanceId: 13, transportType: null, kind: 'recipe', recipeId: 126 },
            { id: 1, x: 1200, y: 100, fx: 1200, fy: 100, overclock: 250, instanceId: 12, transportType: null, kind: 'recipe', recipeId: 1 },
            { id: 2, x: 1200, y: 700, fx: 1200, fy: 700, overclock: 17, instanceId: 13, transportType: null, kind: 'recipe', recipeId: 9 },
            { id: 5, x: 1200, y: 400, fx: 1200, fy: 400, overclock: 23, instanceId: 12, transportType: null, kind: 'recipe', recipeId: 0 },
            { id: 6, x: 900, y: 700, fx: 900, fy: 700, overclock: 134, instanceId: 12, transportType: null, kind: 'recipe', recipeId: 10 },
            { id: 8, x: 100, y: 400, fx: 100, fy: 400, overclock: 100, instanceId: 4, transportType: null, kind: 'miner', springId: 1, purity: 'Pure' },
            { id: 9, x: 300, y: 400, fx: 300, fy: 400, overclock: 100, instanceId: 2, transportType: null, kind: 'logistic', nodeId: 2 },
            { id: 11, x: 900, y: 400, fx: 900, fy: 400, overclock: 134, instanceId: 12, transportType: null, kind: 'recipe', recipeId: 1 },
            { id: 12, x: 900, y: 100, fx: 900, fy: 100, overclock: 100, instanceId: 2, transportType: null, kind: 'logistic', nodeId: 2 },
            { id: 14, x: 300, y: 100, fx: 300, fy: 100, overclock: 67, instanceId: 10, transportType: null, kind: 'recipe', recipeId: 2 },
            { id: 15, x: 700, y: 700, fx: 700, fy: 700, overclock: 67, instanceId: 10, transportType: null, kind: 'recipe', recipeId: 2 },
            { id: 16, x: 500, y: 400, fx: 500, fy: 400, overclock: 67, instanceId: 10, transportType: null, kind: 'recipe', recipeId: 2 },
            { id: 17, x: 700, y: 100, fx: 700, fy: 100, overclock: 100, instanceId: 3, transportType: null, kind: 'logistic', nodeId: 3 },
        ],
        links: [
            { sourceId: 2, targetId: 0, instanceId: 0, carriesItem: null },
            { sourceId: 1, targetId: 0, instanceId: 0, carriesItem: null },
            { sourceId: 5, targetId: 2, instanceId: 0, carriesItem: null },
            { sourceId: 6, targetId: 2, instanceId: 2, carriesItem: null },
            { sourceId: 8, targetId: 9, instanceId: 1, carriesItem: null },
            { sourceId: 11, targetId: 6, instanceId: 0, carriesItem: null },
            { sourceId: 12, targetId: 1, instanceId: 0, carriesItem: null },
            { sourceId: 12, targetId: 11, instanceId: 0, carriesItem: null },
            { sourceId: 12, targetId: 5, instanceId: 0, carriesItem: null },
            { sourceId: 15, targetId: 17, instanceId: 0, carriesItem: null },
            { sourceId: 16, targetId: 17, instanceId: 0, carriesItem: null },
            { sourceId: 14, targetId: 17, instanceId: 0, carriesItem: null },
            { sourceId: 17, targetId: 12, instanceId: 1, carriesItem: null },
            { sourceId: 9, targetId: 15, instanceId: 0, carriesItem: null },
            { sourceId: 9, targetId: 16, instanceId: 0, carriesItem: null },
            { sourceId: 9, targetId: 14, instanceId: 0, carriesItem: null },
        ],
    },
    playerData: {},
    secret: {},
});

// A fresh copy: decoding attaches the document's objects to the live graph.
export const loadDefaultGraph = () => JSON.parse(JSON.stringify(defaultGraph));
