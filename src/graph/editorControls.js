import { fromCompact, toCompact } from "./snapshot";
import { getSelectedNodes, setSelectedNodes } from "./selection";
import { nextFreeId } from "./nodeActions";
import constants from "./constants";

const HISTORY_LIMIT = 100;

export function installEditorControls(engine) {
    const history = { undo: [], redo: [] };

    const commitHistory = ({ compact, key }) => {
        const top = history.undo[history.undo.length - 1];
        if (top && top.key === key) return;
        history.undo.push({ json: JSON.stringify(compact), key });
        if (history.undo.length > HISTORY_LIMIT) history.undo.shift();
        history.redo = [];
        updateHistoryState();
    };

    const updateHistoryState = () => {
        engine.setState({
            canUndo: history.undo.length > 1,
            canRedo: history.redo.length > 0,
        });
    };

    const restore = (entry) => {
        const { nodes, links } = fromCompact(JSON.parse(entry.json), engine.tables());
        const wasEmpty = !(engine.graphData && engine.graphData.nodes.length);
        engine.deselectAll();
        engine.setState({ contextMenu: null });

        // rebuild node/link DOM from scratch: the d3 joins are keyed by id and
        // child elements would otherwise keep their stale bound data
        engine.graphNodesGroup.selectAll("*").remove();
        engine.graphLinksGroup.selectAll("*").remove();
        engine.graphData = { nodes, links };
        engine.id = Math.max(engine.id, nextFreeId(nodes));
        // build the DOM first (analysis writes into node elements), then
        // analyze like a freshly loaded graph
        engine.updateGraphHelper();
        engine.analyze();

        // the restore itself must not register as a new history entry: the
        // restored graph is the top entry (re-keyed in case analysis
        // normalised something)
        history.undo[history.undo.length - 1].key = engine.snapshot().key;
        updateHistoryState();

        // undoing a Clear (or redoing past one) brings a graph back into a
        // view that was reset for an empty canvas: show it. Other undos keep
        // the camera where the user put it.
        if (wasEmpty && nodes.length) {
            engine.fitToGraph(undefined, { duration: constants.fitDurationMs });
        }
    };

    engine.on("change", commitHistory);

    engine.resetHistory = () => {
        history.undo = [];
        history.redo = [];
        if (engine.graphData) commitHistory(engine.snapshot());
    };

    engine.undo = () => {
        engine.flushChanges();
        if (history.undo.length < 2) return false;
        history.redo.push(history.undo.pop());
        restore(history.undo[history.undo.length - 1]);
        return true;
    };

    engine.redo = () => {
        engine.flushChanges();
        if (!history.redo.length) return false;
        const entry = history.redo.pop();
        history.undo.push(entry);
        restore(entry);
        return true;
    };

    // JSON of the selected nodes and the links between them, or null.
    const serializeSelection = () => {
        const nodes = getSelectedNodes(engine);
        if (!nodes.length) return null;
        const ids = new Set(nodes.map((n) => n.id));
        const links = engine.graphData.links.filter(
            (l) => ids.has(l.source.id) && ids.has(l.target.id),
        );
        return JSON.stringify(toCompact({ nodes, links }, engine.tables()));
    };

    engine.copySelection = () => {
        const json = serializeSelection();
        if (!json) return false;
        engine.clipboard = json;
        engine.pasteCount = 0;
        return true;
    };

    // Adds a copy of the nodes (and links) in `json`, moved by `offset`,
    // and selects it.
    const pasteCompact = (json, offset) => {
        const compact = JSON.parse(json);
        const idMap = new Map();

        compact.nodes.forEach((n) => {
            const newId = engine.id++;
            idMap.set(n.id, newId);
            n.id = newId;
            const baseX = n.fx ?? n.x ?? 0;
            const baseY = n.fy ?? n.y ?? 0;
            n.x = baseX + offset;
            n.y = baseY + offset;
            n.fx = n.x;
            n.fy = n.y;
        });
        compact.links.forEach((l) => {
            l.sourceId = idMap.get(l.sourceId);
            l.targetId = idMap.get(l.targetId);
        });

        const { nodes, links } = fromCompact(compact, engine.tables());
        engine.deselectAll();
        engine.graphData.nodes.push(...nodes);
        engine.graphData.links.push(...links);
        engine.updateGraphHelper();
        setSelectedNodes(engine, nodes);
        return nodes;
    };

    engine.pasteClipboard = () => {
        if (!engine.clipboard) return false;
        engine.pasteCount += 1;
        pasteCompact(engine.clipboard, constants.pasteOffset * engine.pasteCount);
        return true;
    };

    // Copies the selected nodes and the links between them next to the
    // originals and selects the copies, leaving the clipboard alone.
    // Returns the copies (an empty list when nothing is selected).
    engine.duplicateSelection = () => {
        const json = serializeSelection();
        return json ? pasteCompact(json, constants.duplicateOffset) : [];
    };
}
