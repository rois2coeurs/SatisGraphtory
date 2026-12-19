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

    engine.copySelection = () => {
        const nodes = getSelectedNodes(engine);
        if (!nodes.length) return false;
        const ids = new Set(nodes.map((n) => n.id));
        const links = engine.graphData.links.filter(
            (l) => ids.has(l.source.id) && ids.has(l.target.id),
        );
        engine.clipboard = JSON.stringify(toCompact({ nodes, links }, engine.tables()));
        engine.pasteCount = 0;
        return true;
    };

    engine.pasteClipboard = () => {
        if (!engine.clipboard) return false;
        engine.pasteCount += 1;
        const offset = constants.pasteOffset * engine.pasteCount;
        const compact = JSON.parse(engine.clipboard);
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
        return true;
    };
}
