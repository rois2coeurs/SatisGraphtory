import constants from "./constants";
import { delete_node } from "./nodeActions";
import { removePath } from "./edgeActions";
import { getSelectedNodes } from "./selection";

import * as d3 from "d3";

// Shortcuts must not fire while the user types in a field or works in a
// dialog/menu overlay.
const shortcutsBlocked = () => {
    const el = document.activeElement;
    if (el) {
        if (["INPUT", "TEXTAREA", "SELECT"].includes(el.nodeName)) return true;
        if (el.isContentEditable) return true;
        if (el.closest && el.closest(".v-overlay, [role='dialog']")) return true;
    }
    return !!document.querySelector(".v-dialog.v-overlay--active");
};

const deleteSelection = (t) => {
    if (t.state.selectedPath) {
        removePath(t.state.selectedPath, t);
        t.setState({ selectedPath: null });
        t.updateGraphHelper();
        return true;
    }
    const nodes = getSelectedNodes(t);
    if (!nodes.length) return false;
    nodes.forEach((node) => delete_node(node, t));
    t.deselectAll();
    t.updateGraphHelper();
    return true;
};

const handleModifierShortcut = (event, t) => {
    const key = (event.key || "").toLowerCase();
    let handled = false;
    switch (key) {
        case "z":
            if (event.shiftKey) {
                t.redo();
            } else {
                t.undo();
            }
            // swallow even if there is nothing to undo, so the browser
            // doesn't apply its own undo to some unrelated element
            event.preventDefault();
            return;
        case "y":
            t.redo();
            event.preventDefault();
            return;
        case "c":
            handled = t.copySelection();
            break;
        case "x":
            handled = t.copySelection() && deleteSelection(t);
            break;
        case "v":
            handled = t.pasteClipboard();
            break;
        case "a":
            t.selectAll();
            handled = true;
            break;
    }
    if (handled) event.preventDefault();
};

export const svgKeyUp = function (_d, t) {
    t.setState({ pressedKey: null });
};

export const svgKeyDown = function (_d, t) {
    const event = d3.event;
    if (shortcutsBlocked()) return;

    if (event.ctrlKey || event.metaKey) {
        handleModifierShortcut(event, t);
        return;
    }

    // make sure repeated key presses don't register for each keydown
    if (t.state.pressedKey) return;
    t.setState({ pressedKey: event.keyCode });

    switch (event.keyCode) {
        case constants.BACKSPACE_KEY:
        case constants.DELETE_KEY:
            deleteSelection(t);
            break;
    }
};
