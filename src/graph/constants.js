import missingItemsArrowIcon from "../assets/missing-item-arrow.svg";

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

    // Shift-drag link feedback: the drag line and the hovered target's
    // outline turn bluish green when the drop would link, vermillion (and
    // dashed) when it would be refused. The selection accent of the canvas
    // (canvas.css --sg-accent) is the same green.
    linkValidColor: "#009E73",
    linkInvalidColor: "#D55E00",
    linkDragColor: "#607078",

    // Status palette (Okabe-Ito, colour-blind safe), shared by the canvas,
    // its legend and tooltips. Every status has a glyph so it never relies
    // on colour alone (OK rows show no glyph on the canvas).
    //   ok     balanced: a machine gets what it needs, a belt is within its
    //          capacity
    //   under  underfed: receives less than it needs
    //   over   surplus (receives more than it uses) or over capacity (a
    //          belt asked to carry more than its max)
    //   idle   unconnected / not running
    status: {
        ok: { color: "#0072B2", glyph: "✓", label: "Balanced" },
        under: { color: "#E69F00", glyph: "▼", label: "Underfed" },
        over: { color: "#CC79A7", glyph: "▲", label: "Surplus / over capacity" },
        idle: { color: "#9E9E9E", glyph: "", label: "Idle / unconnected" },
    },
    // prefix of a belt value that is only an approximation (belts in a loop)
    approximateGlyph: "≈",

    // arrow next to the missing-item icons (bundled, works offline)
    missingItemsArrowIcon,
    // remote icon
    fallbackMachineIcon:
        "https://raw.githubusercontent.com/rhocode/rhocode.github.io/master/img/satoolsfactory_icons/Smelter.png",

    // overclock percentage range (Alt+wheel is clamped to it)
    minOverclock: 0,
    maxOverclock: 250,
    // snap-to-grid cell size, in graph units
    gridSize: 100,
    // a new node is placed at least this far (along x or y) from every node
    placementSpacing: 200,
    // d3 zoom scale limits [min, max]
    zoomExtent: [0.1, 6],
    resetCameraDurationMs: 750,
    // fit-to-graph: margin around the view in screen px, the zoom it never
    // exceeds, and how far a node (icon + labels) reaches from its centre
    fitPadding: 40,
    maxFitZoom: 1.5,
    nodeExtent: 130,
    // zoom buttons / +- keys: factor per step and its animation
    zoomStep: 1.25,
    zoomStepDurationMs: 200,
    fitDurationMs: 400,
    // force simulation alpha used while dragging / when reheating
    simulationAlpha: 0.3,
    // offset of a duplicated node from its original (context-menu Duplicate)
    duplicateOffset: 80,
    // offset of pasted nodes from the copied ones, per successive paste
    pasteOffset: 100,
};

export default constants;
