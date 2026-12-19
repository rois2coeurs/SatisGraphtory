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

    // Shift-drag link feedback (temporary colours, restyled by U08): the
    // drag line and the hovered target turn green when the drop would
    // link, red when it would be refused.
    linkValidColor: "#2e7d32",
    linkInvalidColor: "#c62828",
    linkDragColor: "#000000",

    // remote icons
    missingItemsArrowIcon:
        "https://raw.githubusercontent.com/rhocode/rhocode.github.io/master/img/satoolsfactory_icons/arrow.png",
    fallbackMachineIcon:
        "https://raw.githubusercontent.com/rhocode/rhocode.github.io/master/img/satoolsfactory_icons/Smelter.png",

    // overclock percentage range (the mouse wheel wraps around it)
    minOverclock: 0,
    maxOverclock: 250,
    // snap-to-grid cell size, in graph units
    gridSize: 100,
    // d3 zoom scale limits [min, max]
    zoomExtent: [0.1, 6],
    resetCameraDurationMs: 750,
    // force simulation alpha used while dragging / when reheating
    simulationAlpha: 0.3,
    // offset of a duplicated node from its original (context-menu Duplicate)
    duplicateOffset: 80,
    // offset of pasted nodes from the copied ones, per successive paste
    pasteOffset: 100,
};

export default constants;
