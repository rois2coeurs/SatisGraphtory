// Minimal headless-Firefox driver over WebDriver BiDi, for UI screenshots.
// No npm packages: needs Node >= 22 (global WebSocket) and `firefox` on PATH.
//
//   const b = await launch({ width: 1440, height: 900 });
//   await b.navigate('http://localhost:5173/');
//   await b.shot('/abs/out/01_default.png');
//   await b.close();
//
// See tools/screenshots/README.md.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// WebDriver key codes for key() / type().
export const Keys = {
    Enter: '\uE007',
    Escape: '\uE00C',
    Control: '\uE009',
    Shift: '\uE008',
    Alt: '\uE00A',
    Backspace: '\uE003',
    Delete: '\uE017',
};

async function connect(port) {
    for (let i = 0; i < 50; i++) {
        try {
            const ws = new WebSocket(`ws://127.0.0.1:${port}/session`);
            await new Promise((res, rej) => {
                ws.onopen = res;
                ws.onerror = rej;
            });
            return ws;
        } catch (_e) {
            await sleep(200);
        }
    }
    throw new Error(`Firefox did not open its BiDi port ${port}`);
}

// `prefs`: extra Firefox preferences for the temporary profile, e.g.
// { 'privacy.reduceTimerPrecision': false } for finer performance.now().
export async function launch({ width = 1440, height = 900, port = 9333, prefs = {} } = {}) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-ffprof-'));
    const userJs = Object.entries(prefs)
        .map(([name, value]) => `user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});`)
        .join('\n');
    if (userJs) fs.writeFileSync(path.join(profile, 'user.js'), userJs + '\n');
    const ff = spawn('firefox', [
        '--headless', '--no-remote', '-profile', profile,
        '--remote-debugging-port', String(port),
    ], { stdio: 'ignore' });

    const ws = await connect(port);
    let id = 0;
    const pending = new Map();
    ws.onmessage = (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && pending.has(msg.id)) {
            const { res, rej } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.type === 'error') rej(new Error(msg.error + ': ' + msg.message));
            else res(msg.result);
        }
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
        const i = ++id;
        pending.set(i, { res, rej });
        ws.send(JSON.stringify({ id: i, method, params }));
    });

    await send('session.new', { capabilities: {} });
    const { context } = await send('browsingContext.create', { type: 'tab' });
    const actions = (list) => send('input.performActions', { context, actions: list });
    const release = () => send('input.releaseActions', { context });

    const b = {
        send,
        sleep,
        setViewport: (w, h) => send('browsingContext.setViewport', { context, viewport: { width: w, height: h } }),
        navigate: async (url, settleMs = 2000) => {
            await send('browsingContext.navigate', { context, url, wait: 'complete' });
            await sleep(settleMs);
        },
        // Evaluate a JS expression in the page; returns its (serialisable) value.
        eval: async (expr) => {
            const r = await send('script.evaluate', { expression: expr, target: { context }, awaitPromise: true });
            if (r.type === 'exception') throw new Error('page exception: ' + JSON.stringify(r.exceptionDetails));
            return r.result?.value;
        },
        shot: async (file) => {
            const r = await send('browsingContext.captureScreenshot', { context });
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
            console.log('saved', file);
        },
        // Centre of the first element matching a JS expression, or null.
        rect: async (expr) => {
            const v = await b.eval(`(() => { const e = ${expr}; if (!e) return null;
                const r = e.getBoundingClientRect();
                return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }); })()`);
            return v && JSON.parse(v);
        },
        click: async (x, y, { button = 0, mods = [] } = {}) => {
            await actions([
                { type: 'key', id: 'kb', actions: [
                    ...mods.map((k) => ({ type: 'keyDown', value: k })),
                    { type: 'pause', duration: 0 }, { type: 'pause', duration: 0 }, { type: 'pause', duration: 0 },
                    ...mods.map((k) => ({ type: 'keyUp', value: k })),
                ] },
                { type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [
                    ...mods.map(() => ({ type: 'pause', duration: 0 })),
                    { type: 'pointerMove', x: Math.round(x), y: Math.round(y) },
                    { type: 'pointerDown', button },
                    { type: 'pointerUp', button },
                ] },
            ]);
            await release();
        },
        // Move the mouse to (x, y) without pressing a button (hover).
        hover: async (x, y) => {
            await actions([{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [
                { type: 'pointerMove', x: Math.round(x), y: Math.round(y), duration: 50 },
            ] }]);
        },
        drag: async (x1, y1, x2, y2, { mods = [], steps = 10 } = {}) => {
            const moves = [];
            for (let i = 1; i <= steps; i++) {
                moves.push({ type: 'pointerMove', duration: 20,
                    x: Math.round(x1 + (x2 - x1) * i / steps), y: Math.round(y1 + (y2 - y1) * i / steps) });
            }
            await actions([
                { type: 'key', id: 'kb', actions: mods.map((k) => ({ type: 'keyDown', value: k })) },
                { type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [
                    ...mods.map(() => ({ type: 'pause', duration: 0 })),
                    { type: 'pointerMove', x: Math.round(x1), y: Math.round(y1) },
                    { type: 'pointerDown', button: 0 },
                    ...moves,
                    { type: 'pointerUp', button: 0 },
                ] },
            ]);
            await release();
        },
        wheel: async (x, y, deltaY, { mods = [] } = {}) => {
            await actions([
                { type: 'key', id: 'kb', actions: mods.map((k) => ({ type: 'keyDown', value: k })) },
                { type: 'wheel', id: 'w', actions: [
                    ...mods.map(() => ({ type: 'pause', duration: 0 })),
                    { type: 'scroll', x: Math.round(x), y: Math.round(y), deltaX: 0, deltaY },
                ] },
            ]);
            await release();
        },
        // Press keys together, e.g. key(Keys.Control, 'k').
        key: async (...seq) => {
            await actions([{ type: 'key', id: 'kb', actions: [
                ...seq.map((k) => ({ type: 'keyDown', value: k })),
                ...[...seq].reverse().map((k) => ({ type: 'keyUp', value: k })),
            ] }]);
            await release();
        },
        type: async (text) => {
            await actions([{ type: 'key', id: 'kb', actions: text.split('')
                .flatMap((c) => [{ type: 'keyDown', value: c }, { type: 'keyUp', value: c }]) }]);
            await release();
        },
        close: async () => {
            try {
                await send('session.end');
            } catch (_e) { /* browser may already be gone */ }
            ws.close();
            ff.kill();
            await sleep(500);
            fs.rmSync(profile, { recursive: true, force: true });
        },
    };
    await b.setViewport(width, height);
    return b;
}
