// Graph shown to first-time visitors (and when no autosave can be restored):
// a small Modular Frame factory fed by one pure Iron Ore miner.
//
// Format 0.03 document (see graph/codec.js and graph/shareSerialization.js):
// nodes and links reference table rows by stable key. Migrated from the 0.02
// version (rows by id), itself re-encoded from the legacy 0.01 blob that
// embedded rows of an older dataset; its pass-through Container (between the
// first splitter and a smelter) was replaced by a direct belt, since storage
// nodes are now sinks or sources only.
const defaultGraph = Object.freeze({
    satisgraphtory: { version: 0.03 },
    graphData: {
        nodes: [
            { id: 0, x: 1400, y: 400, fx: 1400, fy: 400, overclock: 7, transportType: null, kind: 'recipe', instanceKey: 'Build_AssemblerMk1_C', recipeKey: 'Recipe_ModularFrame_C' },
            { id: 1, x: 1200, y: 100, fx: 1200, fy: 100, overclock: 250, transportType: null, kind: 'recipe', instanceKey: 'Build_ConstructorMk1_C', recipeKey: 'Recipe_IronRod_C' },
            { id: 2, x: 1200, y: 700, fx: 1200, fy: 700, overclock: 17, transportType: null, kind: 'recipe', instanceKey: 'Build_AssemblerMk1_C', recipeKey: 'Recipe_IronPlateReinforced_C' },
            { id: 5, x: 1200, y: 400, fx: 1200, fy: 400, overclock: 23, transportType: null, kind: 'recipe', instanceKey: 'Build_ConstructorMk1_C', recipeKey: 'Recipe_IronPlate_C' },
            { id: 6, x: 900, y: 700, fx: 900, fy: 700, overclock: 134, transportType: null, kind: 'recipe', instanceKey: 'Build_ConstructorMk1_C', recipeKey: 'Recipe_Screw_C' },
            { id: 8, x: 100, y: 400, fx: 100, fy: 400, overclock: 100, transportType: null, kind: 'miner', purity: 'Pure', instanceKey: 'Build_MinerMk1_C', springKey: 'Miner:Desc_OreIron_C' },
            { id: 9, x: 300, y: 400, fx: 300, fy: 400, overclock: 100, transportType: null, kind: 'logistic', instanceKey: 'Build_ConveyorAttachmentSplitter_C', nodeKey: 'Build_ConveyorAttachmentSplitter_C' },
            { id: 11, x: 900, y: 400, fx: 900, fy: 400, overclock: 134, transportType: null, kind: 'recipe', instanceKey: 'Build_ConstructorMk1_C', recipeKey: 'Recipe_IronRod_C' },
            { id: 12, x: 900, y: 100, fx: 900, fy: 100, overclock: 100, transportType: null, kind: 'logistic', instanceKey: 'Build_ConveyorAttachmentSplitter_C', nodeKey: 'Build_ConveyorAttachmentSplitter_C' },
            { id: 14, x: 300, y: 100, fx: 300, fy: 100, overclock: 67, transportType: null, kind: 'recipe', instanceKey: 'Build_SmelterMk1_C', recipeKey: 'Recipe_IngotIron_C' },
            { id: 15, x: 700, y: 700, fx: 700, fy: 700, overclock: 67, transportType: null, kind: 'recipe', instanceKey: 'Build_SmelterMk1_C', recipeKey: 'Recipe_IngotIron_C' },
            { id: 16, x: 500, y: 400, fx: 500, fy: 400, overclock: 67, transportType: null, kind: 'recipe', instanceKey: 'Build_SmelterMk1_C', recipeKey: 'Recipe_IngotIron_C' },
            { id: 17, x: 700, y: 100, fx: 700, fy: 100, overclock: 100, transportType: null, kind: 'logistic', instanceKey: 'Build_ConveyorAttachmentMerger_C', nodeKey: 'Build_ConveyorAttachmentMerger_C' },
        ],
        links: [
            { sourceId: 2, targetId: 0, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 1, targetId: 0, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 5, targetId: 2, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 6, targetId: 2, instanceKey: 'Build_ConveyorBeltMk3_C', carriesItemKey: null },
            { sourceId: 8, targetId: 9, instanceKey: 'Build_ConveyorBeltMk2_C', carriesItemKey: null },
            { sourceId: 11, targetId: 6, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 12, targetId: 1, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 12, targetId: 11, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 12, targetId: 5, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 15, targetId: 17, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 16, targetId: 17, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 14, targetId: 17, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 17, targetId: 12, instanceKey: 'Build_ConveyorBeltMk2_C', carriesItemKey: null },
            { sourceId: 9, targetId: 15, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 9, targetId: 16, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
            { sourceId: 9, targetId: 14, instanceKey: 'Build_ConveyorBeltMk1_C', carriesItemKey: null },
        ],
    },
    playerData: {},
    secret: {},
});

// A fresh copy: decoding attaches the document's objects to the live graph.
export const loadDefaultGraph = () => JSON.parse(JSON.stringify(defaultGraph));
