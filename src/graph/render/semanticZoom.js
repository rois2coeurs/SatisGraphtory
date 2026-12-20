// Semantic zoom: what the canvas shows depends on the zoom, so that every
// text drawn is legible (about 8px and up on screen).
//
//   far   (k < 0.45)  machine icons, efficiency rings, the selection
//                     outline, belts coloured by status; no text
//   mid   (k < 0.85)  + a larger "Mk.1 · 134%" caption and main output
//                     (nodeView.js, .node-label-compact); no input rows,
//                     no belt labels
//   full              everything (.node-label, belt labels)
//
// The level is a class on the zoomed root <g> ("zoom-far", "zoom-mid",
// "zoom-full"); canvas.css hides what the level leaves out. Cards change
// height with the level (nodeView.js d._boxes), so belts are re-placed when
// it changes. The hover tooltip (CanvasTooltip.vue) gives the details
// at every level.
import { applyNodeBoxes } from "./nodeView";

export const ZOOM_LEVELS = ["far", "mid", "full"];

// Lowest zoom of the mid and full levels.
export const ZOOM_THRESHOLDS = { mid: 0.45, full: 0.85 };

export const zoomLevelFor = (k) =>
    k < ZOOM_THRESHOLDS.mid ? "far" : k < ZOOM_THRESHOLDS.full ? "mid" : "full";

// Sets the level for zoom `k` (engine.zoomLevel, class on engine.svgGroup).
// Returns whether it changed; when it did, the caller re-places the belts.
export const applyZoomLevel = (engine, k) => {
    const level = zoomLevelFor(k);
    if (level === engine.zoomLevel) return false;
    engine.zoomLevel = level;
    if (engine.svgGroup) {
        ZOOM_LEVELS.forEach((name) => engine.svgGroup.classed("zoom-" + name, name === level));
    }
    if (engine.graphNodesGroup) applyNodeBoxes(engine);
    return true;
};
