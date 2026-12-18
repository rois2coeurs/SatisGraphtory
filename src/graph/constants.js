const constants = {
    lineObjectClass: "line-object",
    lineParentObjectClass: "lineParentObjectClass",
    lineHitboxObjectClass: "line-object-hitbox",
    lineStylingPathClass: "line-object-path-styled",
    lineStylingArrowClass: "line-object-arrow-styled",
    lineStylingFullClass: "line-object-combined-styled",
    overclockedTextClass: "overclockedTextClass",
    nodeVersionTextClass: "nodeVersionTextClass",
    nodeRequirementsIconClass: "nodeRequirementsIconClass",
    nodeSurplusIconClass: "nodeSurplusIconClass",
    nodeRequirementsSubIconClass: "nodeRequirementsSubIconClass",
    nodeProducesClass: "nodeProducesClass",
    nodeProducesPerMinText: "nodeProducesPerMinText",
    nodeLimitingThroughputText: "nodeLimitingThroughputText",
    nodeLimitingThroughputClass: "nodeLimitingThroughputClass",

    lineLimitedThroughputText: "lineLimitedThroughputText",
    lineLimitedThroughputClass: "lineLimitedThroughputClass",

    selectedNodeClass: "selected-node",
    graphNodeClass: "graphMachineNode",
    graphNodeHoverClass: "graphNodeHoverClass",
    overclockedArcClass: "overclockedArcClass",
    graphNodeGrabbedClass: "graphNodeGrabbedClass",
    BACKSPACE_KEY: 8,
    DELETE_KEY: 46,

    fluidLogisticNodeClass: "fluid-logistic-node",
    pipeColor: "#039be5",
    beltColor: "#000000",
    nodeByproductIconClass: "nodeByproductIconClass",
};

export default constants;

// Offset of a duplicated node from its original (Duplicate in the context
// menu). Pasted nodes use editorControls.js's PASTE_OFFSET (100 per paste).
export const DUPLICATE_OFFSET = 80;
