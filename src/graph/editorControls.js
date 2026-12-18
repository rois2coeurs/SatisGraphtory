import {
    serializeGraphForShare,
    deserializeGraphFromShare,
} from "./shareSerialization";
import { getSelectedNodes, setSelectedNodes } from "./selection";

const HISTORY_LIMIT = 100;
const COMMIT_DELAY_MS = 250;
const PASTE_OFFSET = 100;

// Positions of unfixed nodes drift with the force simulation, so they are
// left out of the comparison key to avoid recording no-op history entries.
const historyKey = (compact) =>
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

export function installEditorControls(t) {
    const history = { undo: [], redo: [], timer: null };
    t.clipboard = null;
    t.pasteCount = 0;

    const tables = () => t.props.parentAccessor.state.recipe;

    const commitHistory = () => {
        clearTimeout(history.timer);
        history.timer = null;
        if (!t.graphData) return;
        const compact = serializeGraphForShare(t.graphData);
        const key = historyKey(compact);
        const top = history.undo[history.undo.length - 1];
        if (top && top.key === key) return;
        history.undo.push({ json: JSON.stringify(compact), key });
        if (history.undo.length > HISTORY_LIMIT) history.undo.shift();
        history.redo = [];
        updateHistoryState();
    };

    const updateHistoryState = () => {
        t.setState({
            canUndo: history.undo.length > 1,
            canRedo: history.redo.length > 0,
        });
    };

    const flushHistory = () => {
        if (history.timer) commitHistory();
    };

    const restore = (entry) => {
        const { nodes, links } = deserializeGraphFromShare(
            JSON.parse(entry.json),
            tables(),
        );
        t.deselectAll();
        t.setState({ contextMenu: null });

        // rebuild node/link DOM from scratch: the d3 joins are keyed by id and
        // child elements would otherwise keep their stale bound data
        t.graphNodesGroup.selectAll("*").remove();
        t.graphLinksGroup.selectAll("*").remove();
        t.graphData = { nodes, links };
        const maxId = Math.max(-1, ...nodes.map((n) => n.id));
        t.id = Math.max(t.id, maxId + 1);
        // build the DOM first (analysis writes into node elements), then
        // analyze like a freshly loaded graph
        t.updateGraphHelper();
        t.analyze();

        // the restore itself must not register as a new history entry
        clearTimeout(history.timer);
        history.timer = null;
        updateHistoryState();
    };

    t.scheduleHistoryCommit = () => {
        clearTimeout(history.timer);
        history.timer = setTimeout(commitHistory, COMMIT_DELAY_MS);
    };

    t.resetHistory = () => {
        history.undo = [];
        history.redo = [];
        commitHistory();
    };

    t.undo = () => {
        flushHistory();
        if (history.undo.length < 2) return false;
        history.redo.push(history.undo.pop());
        restore(history.undo[history.undo.length - 1]);
        return true;
    };

    t.redo = () => {
        flushHistory();
        if (!history.redo.length) return false;
        const entry = history.redo.pop();
        history.undo.push(entry);
        restore(entry);
        return true;
    };

    t.copySelection = () => {
        const nodes = getSelectedNodes(t);
        if (!nodes.length) return false;
        const ids = new Set(nodes.map((n) => n.id));
        const links = t.graphData.links.filter(
            (l) => ids.has(l.source.id) && ids.has(l.target.id),
        );
        t.clipboard = JSON.stringify(serializeGraphForShare({ nodes, links }));
        t.pasteCount = 0;
        return true;
    };

    t.pasteClipboard = () => {
        if (!t.clipboard) return false;
        t.pasteCount += 1;
        const offset = PASTE_OFFSET * t.pasteCount;
        const compact = JSON.parse(t.clipboard);
        const idMap = new Map();

        compact.nodes.forEach((n) => {
            const newId = t.id++;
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

        const { nodes, links } = deserializeGraphFromShare(compact, tables());
        t.deselectAll();
        t.graphData.nodes.push(...nodes);
        t.graphData.links.push(...links);
        t.updateGraphHelper();
        setSelectedNodes(t, nodes);
        return true;
    };
}
