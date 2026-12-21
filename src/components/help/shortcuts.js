// Every keyboard and mouse shortcut, grouped, for the shortcuts sheet. Keep
// in step with graph/keyboardEvents.js, graph/editorControls.js,
// graph/createGraphEngine.js (zoom, box select), components/ZoomControls.vue, graph/graphActions.js,
// graph/nodeFocus.js (canvas keyboard), graph/connectMode.js,
// graph/touchGestures.js and App.vue (Ctrl+K). Each entry lists alternative key combos; Ctrl also means
// Cmd on a Mac.
export const SHORTCUT_GROUPS = [
    {
        title: 'Edit',
        items: [
            { label: 'Connect two machines with a belt', combos: [['Drag a machine\'s green arrow → machine'], ['Shift', 'Drag node → node']] },
            { label: 'Belt for one output of a machine with a byproduct', combos: [['Drag that output\'s handle → machine']] },
            { label: 'Connect mode: pick a source, then a target', combos: [['C']] },
            { label: 'Overclock +1% / −1%', combos: [['Alt', 'Wheel on a machine']] },
            { label: 'Overclock +10% / −10%', combos: [['Alt', 'Shift', 'Wheel on a machine']] },
            { label: 'Node or belt menu', combos: [['Right-click'], ['Long-press (touch)']] },
            { label: 'Delete the selection', combos: [['Delete'], ['Backspace']] },
            { label: 'Copy', combos: [['Ctrl', 'C']] },
            { label: 'Cut', combos: [['Ctrl', 'X']] },
            { label: 'Paste', combos: [['Ctrl', 'V']] },
            { label: 'Undo', combos: [['Ctrl', 'Z']] },
            { label: 'Redo', combos: [['Ctrl', 'Y'], ['Ctrl', 'Shift', 'Z']] },
        ],
    },
    {
        title: 'Selection',
        items: [
            { label: 'Select a node or belt', combos: [['Click']] },
            { label: 'Add / remove a node', combos: [['Ctrl', 'Click'], ['Shift', 'Click']] },
            { label: 'Box select', combos: [['Shift', 'Drag on empty space']] },
            { label: 'Add a box to the selection', combos: [['Ctrl', 'Shift', 'Drag']] },
            { label: 'Select all', combos: [['Ctrl', 'A']] },
            { label: 'Move the selection', combos: [['Drag a selected node']] },
            { label: 'Close the menu, leave connect mode, else clear the selection', combos: [['Esc']] },
        ],
    },
    {
        title: 'Canvas keyboard',
        items: [
            { label: 'Next / previous machine', combos: [['Tab'], ['Shift', 'Tab']] },
            { label: 'Nearest linked machine that way', combos: [['Arrow keys']] },
            { label: 'Select the focused machine (or connect it, in connect mode)', combos: [['Enter'], ['Space']] },
            { label: 'Add / remove it from the selection', combos: [['Ctrl', 'Enter']] },
            { label: 'Its menu', combos: [['Menu'], ['Shift', 'F10']] },
        ],
    },
    {
        title: 'View',
        items: [
            { label: 'Search machines and items', combos: [['Ctrl', 'K']] },
            { label: 'Zoom', combos: [['Wheel']] },
            { label: 'Zoom in / out', combos: [['+'], ['-']] },
            { label: 'Fit the graph in view', combos: [['F']] },
            { label: 'Pan', combos: [['Drag on empty space']] },
            { label: 'Zoom (touch)', combos: [['Pinch']] },
            { label: 'Keyboard shortcuts', combos: [['?']] },
        ],
    },
];
