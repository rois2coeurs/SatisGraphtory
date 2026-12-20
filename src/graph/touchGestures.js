// Long-press for touch screens: holding a finger still on a node or a belt
// opens its context menu, as a right-click does with a mouse.
//
//   attachLongPress(selection, onLongPress)
//       selection: d3 selection of node <g>s or belt hitboxes;
//       onLongPress(d, point) gets the datum and { clientX, clientY }
//
// Built on pointer events (pointerType "touch"), which come alongside the
// touch events d3.drag and d3.zoom listen to. A second finger (pinch), a
// move beyond LONG_PRESS_SLOP_PX or lifting the finger cancels the press.
// After a long-press, the mouse events and click the browser synthesizes
// when the finger lifts are swallowed, so they don't select the node or
// hit the menu that just opened under the finger.

export const LONG_PRESS_MS = 500;
export const LONG_PRESS_SLOP_PX = 10;
// How long after the finger lifts synthesized mouse events are swallowed.
const SWALLOW_AFTER_MS = 500;

// The press being timed: { pointerId, x, y, timer }, or null.
let press = null;

const onWindowPointerMove = (event) => {
    if (!press || event.pointerId !== press.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > LONG_PRESS_SLOP_PX) {
        cancelLongPress();
    }
};

const onWindowPointerEnd = (event) => {
    if (press && event.pointerId === press.pointerId) cancelLongPress();
};

// another finger came down: a pinch, not a long-press
const onWindowPointerDown = (event) => {
    if (press && event.pointerId !== press.pointerId) cancelLongPress();
};

const listen = (add) => {
    const method = add ? "addEventListener" : "removeEventListener";
    window[method]("pointermove", onWindowPointerMove, true);
    window[method]("pointerup", onWindowPointerEnd, true);
    window[method]("pointercancel", onWindowPointerEnd, true);
    window[method]("pointerdown", onWindowPointerDown, true);
};

export const cancelLongPress = () => {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
    listen(false);
};

const swallow = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
};
const SWALLOWED = ["mousedown", "mouseup", "click"];

// Swallows the synthesized mouse events until SWALLOW_AFTER_MS after
// pointer `pointerId` lifts.
const swallowSynthesizedClicks = (pointerId) => {
    SWALLOWED.forEach((type) => window.addEventListener(type, swallow, true));
    let fallback = null;
    const stop = () => {
        clearTimeout(fallback);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", onUp, true);
        setTimeout(() => {
            SWALLOWED.forEach((type) => window.removeEventListener(type, swallow, true));
        }, SWALLOW_AFTER_MS);
    };
    const onUp = (event) => {
        if (event.pointerId === pointerId) stop();
    };
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    // never keep swallowing if the pointerup got lost
    fallback = setTimeout(stop, 5000);
};

export const attachLongPress = (selection, onLongPress) => {
    selection.on("pointerdown.longpress", function (event, d) {
        if (event.pointerType !== "touch" || !event.isPrimary) return;
        cancelLongPress();
        const point = { clientX: event.clientX, clientY: event.clientY };
        const { pointerId } = event;
        press = {
            pointerId,
            x: event.clientX,
            y: event.clientY,
            timer: setTimeout(() => {
                cancelLongPress();
                swallowSynthesizedClicks(pointerId);
                onLongPress(d, point);
            }, LONG_PRESS_MS),
        };
        listen(true);
    });
};
