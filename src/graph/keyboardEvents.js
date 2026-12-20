import constants from "./constants";
import { delete_node } from "./nodeActions";
import { removePath } from "./edgeActions";
import { getSelectedNodes } from "./selection";
import { setConnectSource } from "./connectMode";


const typingInField = () => {
    const el = document.activeElement;
    if (!el) return false;
    return ["INPUT", "TEXTAREA", "SELECT"].includes(el.nodeName) || el.isContentEditable;
};

const dialogOpen = () => !!document.querySelector(".v-dialog.v-overlay--active");

// Shortcuts must not fire while the user types in a field or works in a
// dialog/menu overlay.
export const shortcutsBlocked = () => {
    if (typingInField() || dialogOpen()) return true;
    const el = document.activeElement;
    return !!(el && el.closest && el.closest(".v-overlay, [role='dialog']"));
};

// Escape closes the context menu or the missing-item menu if open, else
// drops the connect source / leaves connect mode, else clears the
// selection; dialogs and fields keep Escape for themselves.
const handleEscape = (engine) => {
    if (typingInField() || dialogOpen()) return;
    if (engine.state.contextMenu) {
        engine.closeContextMenu();
        return;
    }
    if (engine.state.missingItemMenu) {
        engine.closeMissingItemMenu();
        return;
    }
    // a menu/overlay with focus (it closes itself on Escape)
    const el = document.activeElement;
    if (el && el.closest && el.closest(".v-overlay")) return;
    // connect mode: drop the picked source, else leave the mode
    if (engine.state.connectSource) {
        setConnectSource(engine, null);
        return;
    }
    if (engine.state.connectMode) {
        engine.setConnectMode(false);
        return;
    }
    if (engine.selection.size || engine.state.selectedPath) engine.deselectAll();
};

const deleteSelection = (engine) => {
    if (engine.state.selectedPath) {
        removePath(engine, engine.state.selectedPath);
        engine.setState({ selectedPath: null });
        engine.updateGraphHelper();
        return true;
    }
    const nodes = getSelectedNodes(engine);
    if (!nodes.length) return false;
    nodes.forEach((node) => delete_node(engine, node));
    engine.deselectAll();
    engine.updateGraphHelper();
    return true;
};

const handleModifierShortcut = (event, engine) => {
    const key = (event.key || "").toLowerCase();
    let handled = false;
    switch (key) {
        case "z":
            if (event.shiftKey) {
                engine.redo();
            } else {
                engine.undo();
            }
            // swallow even if there is nothing to undo, so the browser
            // doesn't apply its own undo to some unrelated element
            event.preventDefault();
            return;
        case "y":
            engine.redo();
            event.preventDefault();
            return;
        case "c":
            handled = engine.copySelection();
            break;
        case "x":
            handled = engine.copySelection() && deleteSelection(engine);
            break;
        case "v":
            handled = engine.pasteClipboard();
            break;
        case "a":
            engine.selectAll();
            handled = true;
            break;
    }
    if (handled) event.preventDefault();
};

export const svgKeyUp = (engine) => {
    engine.interaction.pressedKey = null;
};

export const svgKeyDown = (engine, event) => {
    if (event.key === "Escape") {
        handleEscape(engine);
        return;
    }
    if (shortcutsBlocked()) return;

    if (event.ctrlKey || event.metaKey) {
        handleModifierShortcut(event, engine);
        return;
    }

    if (event.altKey) return;

    // view shortcuts (key repeat allowed: holding + keeps zooming)
    switch (event.key) {
        case "+":
        case "=":
            engine.zoomBy(engine.zoomStep);
            event.preventDefault();
            return;
        case "-":
        case "_":
            engine.zoomBy(1 / engine.zoomStep);
            event.preventDefault();
            return;
        case "f":
        case "F":
            if (!event.repeat) engine.fitToGraph(undefined, { duration: constants.fitDurationMs });
            event.preventDefault();
            return;
        case "c":
        case "C":
            if (!event.repeat) engine.toggleConnectMode();
            event.preventDefault();
            return;
    }

    // make sure repeated key presses don't register for each keydown
    if (engine.interaction.pressedKey) return;
    engine.interaction.pressedKey = event.keyCode;

    switch (event.keyCode) {
        case constants.BACKSPACE_KEY:
        case constants.DELETE_KEY:
            deleteSelection(engine);
            break;
    }
};
