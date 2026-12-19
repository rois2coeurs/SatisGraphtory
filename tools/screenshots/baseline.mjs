// Screenshot tour of the app's main states, for before/after UI comparisons.
//   node tools/screenshots/baseline.mjs <absolute-out-dir> [url]
// Start the app first (npm run dev). Selectors target the current UI; when a
// redesign task changes the UI, update the matching step here.
import path from 'node:path';
import { launch, Keys } from './bidi.mjs';

const out = process.argv[2];
const url = process.argv[3] || 'http://localhost:5173/';
if (!out || !path.isAbsolute(out)) {
    console.error('usage: node tools/screenshots/baseline.mjs <absolute-out-dir> [url]');
    process.exit(1);
}
const file = (name) => path.join(out, name + '.png');

const b = await launch({ width: 1440, height: 900 });
try {
    // First run: empty storage.
    await b.navigate(url, 500);
    await b.eval('localStorage.clear(); sessionStorage.clear(); 1');
    await b.navigate(url, 2500);
    await b.shot(file('01_firstrun'));
    await b.key(Keys.Escape);
    await b.sleep(800);
    await b.shot(file('02_default_graph'));

    const nodes = JSON.parse(await b.eval(`JSON.stringify([...document.querySelectorAll('.node-data-class')]
        .map(n => { const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }))`));
    const visible = nodes.filter((n) => n.x > 300 && n.x < 1100 && n.y > 100 && n.y < 800);
    if (visible.length) {
        await b.click(visible[0].x, visible[0].y);
        await b.sleep(700);
        await b.shot(file('03_node_selected'));
        await b.click(visible[0].x, visible[0].y, { button: 2 });
        await b.sleep(700);
        await b.shot(file('04_context_menu'));
        await b.key(Keys.Escape);
        await b.sleep(400);
    }

    await b.key(Keys.Control, 'k');
    await b.sleep(800);
    await b.type('iron');
    await b.sleep(600);
    await b.shot(file('05_search'));
    await b.key(Keys.Escape);
    await b.sleep(500);

    await b.setViewport(390, 844);
    await b.navigate(url, 2500);
    await b.shot(file('06_mobile'));
} finally {
    await b.close();
}
