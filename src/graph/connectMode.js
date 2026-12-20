// Connect mode: the way to add belts without Shift, a drag or a mouse.
// While it is on (engine.state.connectMode), tapping or clicking a node
// picks it as the source (engine.state.connectSource) and outlines the
// nodes it can be linked to; the next node tapped gets the link (or the
// snackbar says why not). Tapping the source again, empty canvas or Esc
// cancels the source; the mode stays on until turned off (canvas controls,
// C, or Esc with no source). In connect mode, dragging from any node draws
// a link, as from its connect handle. Enter on a focused node taps it
// (nodeFocus.js), so the mode works from the keyboard too.
import { canLink, nodeLabel } from "./edgeActions";
import { effectiveOutputSlots } from "./nodeActions";

// Outlines the source and the nodes it can be linked to (canvas.css).
export const markConnectCandidates = (engine) => {
    if (!engine.graphNodesGroup) return;
    const source = engine.state.connectSource;
    engine.graphNodesGroup
        .selectAll(".node-data-class")
        .classed("connect-source", (d) => d === source)
        .classed(
            "connect-candidate",
            (d) => !!source && d !== source && canLink(engine, source, d).ok,
        );
};

export const setConnectSource = (engine, node) => {
    engine.setState({ connectSource: node });
    markConnectCandidates(engine);
};

export const setConnectMode = (engine, on) => {
    engine.setState({ connectMode: !!on, connectSource: null });
    if (engine.svgGroup) engine.svgGroup.classed("connect-mode", !!on);
    markConnectCandidates(engine);
};

// A tap / click / Enter on `node` in connect mode.
export const connectTap = (engine, node) => {
    const source = engine.state.connectSource;
    if (!source || !engine.graphData.nodes.includes(source)) {
        // say at once when nothing can leave it
        if ((engine.nodeOut[node.id] || []).length >= effectiveOutputSlots(node)) {
            engine.notify(`No free output on ${nodeLabel(node)}`, { color: "warning" });
            return;
        }
        setConnectSource(engine, node);
        return;
    }
    if (source === node) {
        setConnectSource(engine, null);
        return;
    }
    engine.connect(source, node);
    setConnectSource(engine, null);
};
