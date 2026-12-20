// Render benchmark: builds big graphs from tiles of the default graph in the
// running dev app and times edits, redraws, simulation ticks and snapshots.
//
//   npx vite --port 5189 --strictPort          # in another shell
//   node tools/bench/render-bench.mjs [url] [--port 9349] [--tiles 22,73] [--zoom 1]
//
// Needs a dev build (it drives window.__sgEngine, set by GraphCanvas.vue in
// dev only) and the screenshot driver's requirements (Node 22+, firefox).
// Prints one table per graph size; numbers are milliseconds.
import { launch, Keys } from '../screenshots/bidi.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
    const i = args.indexOf('--' + name);
    return i === -1 ? fallback : args[i + 1];
};
const url = args.find((a) => /^https?:/.test(a)) || 'http://localhost:5189/';
const port = Number(opt('port', 9349));
const tileCounts = opt('tiles', '22,73').split(',').map(Number);
// zoom the measurements run at (1: every label shown)
const zoom = Number(opt('zoom', 1));

// Runs in the page: replaces the graph with `tiles` copies of the default
// graph laid out in a grid. Returns node and link counts.
const BUILD = (tiles) => `(async () => {
    const engine = window.__sgEngine;
    const base = JSON.parse(window.__sgBase || (window.__sgBase = JSON.stringify(engine.snapshot().compact)));
    const xs = base.nodes.map((n) => n.fx ?? n.x ?? 0);
    const ys = base.nodes.map((n) => n.fy ?? n.y ?? 0);
    const w = Math.max(...xs) - Math.min(...xs) + 400;
    const h = Math.max(...ys) - Math.min(...ys) + 400;
    const cols = Math.ceil(Math.sqrt(${tiles}));
    const nodes = [], links = [];
    let next = 0;
    for (let t = 0; t < ${tiles}; t++) {
        const ox = (t % cols) * w, oy = Math.floor(t / cols) * h;
        const ids = new Map();
        base.nodes.forEach((n) => {
            const copy = JSON.parse(JSON.stringify(n));
            ids.set(n.id, next);
            copy.id = next++;
            copy.x = copy.fx = (n.fx ?? n.x ?? 0) + ox;
            copy.y = copy.fy = (n.fy ?? n.y ?? 0) + oy;
            nodes.push(copy);
        });
        base.links.forEach((l) => links.push({ ...l, sourceId: ids.get(l.sourceId), targetId: ids.get(l.targetId) }));
    }
    engine.replaceGraphData({ satisgraphtory: { version: 0.03 }, graphData: { nodes, links } });
    engine.inputSvg.call(engine.zoom_handler.scaleTo, ${zoom});
    await new Promise((r) => setTimeout(r, 1500));
    return JSON.stringify({ nodes: engine.graphData.nodes.length, links: engine.graphData.links.length });
})()`;

// Runs in the page: the measurements. Batched loops give a mean per call
// (performance.now() may be coarse); frame times use two rAFs.
const MEASURE = `(async () => {
    const engine = window.__sgEngine;
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const settle = () => new Promise((r) => setTimeout(r, 300));
    const mean = (n, fn) => {
        const t0 = performance.now();
        for (let i = 0; i < n; i++) fn(i);
        return (performance.now() - t0) / n;
    };
    const median = (values) => values.slice().sort((a, b) => a - b)[values.length >> 1];
    const machine = engine.graphData.nodes.find((n) => n.data && n.data.recipe && !n.data.node && n.machine);
    const out = {};

    // one overclock edit, analysed at once (solve + redraw)
    out.editJs = mean(10, (i) => {
        engine.setOverclock(machine, i % 2 ? 100 : 120);
        engine.analyze();
    });
    await settle();
    // ... and until the next frame is painted
    const frames = [];
    for (let i = 0; i < 8; i++) {
        const t0 = performance.now();
        engine.setOverclock(machine, i % 2 ? 100 : 130);
        engine.analyze();
        await frame();
        frames.push(performance.now() - t0);
        await settle();
    }
    out.editFrame = median(frames);

    // a bare revision bump (no edit, no analysis) until the next frame:
    // what the Vue side (inspector, factory summary) costs per change
    const bumps = [];
    for (let i = 0; i < 8; i++) {
        const t0 = performance.now();
        engine.state.revision += 1;
        await frame();
        bumps.push(performance.now() - t0);
        await settle();
    }
    out.revisionFrame = median(bumps);

    // ticks the simulation runs after one edit
    let ticks = 0;
    engine.simulation.on('tick.bench', () => { ticks += 1; });
    engine.setOverclock(machine, 140);
    engine.analyze();
    await frame();
    // frames painted in the second after it (60 at most): fewer means
    // the post-edit ticks keep the page busy
    let frameCount = 0;
    const until = performance.now() + 1000;
    await new Promise((r) => {
        const step = () => {
            frameCount += 1;
            if (performance.now() < until) requestAnimationFrame(step);
            else r();
        };
        requestAnimationFrame(step);
    });
    out.fpsAfterEdit = frameCount;
    await new Promise((r) => setTimeout(r, 1500));
    engine.simulation.on('tick.bench', null);
    out.ticksAfterEdit = ticks;

    // structural redraw (what add / delete / link edits call)
    out.structural = mean(10, () => engine.updateGraphHelper());
    engine.flushChanges();
    await settle();

    // one simulation tick: nothing moved / one node moved / every node moved
    const tick = engine.simulation.on('tick');
    out.tickIdle = mean(50, () => tick());
    out.tickOneMoved = mean(50, (i) => {
        machine.x = machine.fx = machine.fx + (i % 2 ? 1 : -1);
        tick();
    });
    out.tickAllMoved = mean(20, (i) => {
        const d = i % 2 ? 1 : -1;
        engine.graphData.nodes.forEach((n) => { n.x += d; if (n.fx != null) n.fx += d; });
        tick();
    });

    // snapshot for undo history / autosave (taken once per edit burst)
    out.snapshot = mean(10, () => JSON.stringify(engine.snapshot().compact));

    engine.flushChanges();
    return JSON.stringify(out);
})()`;

const b = await launch({ width: 1440, height: 900, port, prefs: { 'privacy.reduceTimerPrecision': false } });
try {
    await b.navigate(url, 500);
    await b.eval("localStorage.setItem('satisgraphtory.quickStartSeen', '1'); 1");
    await b.navigate(url, 3000);
    await b.key(Keys.Escape);
    if (!(await b.eval('!!window.__sgEngine'))) throw new Error('window.__sgEngine missing: is this a dev build?');
    const rows = [];
    for (const tiles of tileCounts) {
        const size = JSON.parse(await b.eval(BUILD(tiles)));
        const m = JSON.parse(await b.eval(MEASURE));
        rows.push({ ...size, ...m });
    }
    const fmt = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v));
    const keys = Object.keys(rows[0]);
    console.log('| ' + keys.join(' | ') + ' |');
    console.log('|' + keys.map(() => '---').join('|') + '|');
    rows.forEach((r) => console.log('| ' + keys.map((k) => fmt(r[k])).join(' | ') + ' |'));
} finally {
    await b.close();
}
