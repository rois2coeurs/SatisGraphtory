# UI screenshots

Headless Firefox driven over WebDriver BiDi. There are no npm dependencies: it needs Node 22 or later (for the global `WebSocket`) and `firefox` on PATH. Each run uses a temporary Firefox profile that is deleted afterwards.

```sh
npm run dev                                    # in another shell (port 5173)
node tools/screenshots/baseline.mjs /abs/out/dir [http://localhost:5173/]
```

`baseline.mjs` captures six states:

1. first run
2. the default graph
3. a selected node
4. the context menu
5. search
6. mobile (390×844)

To script other states, import `launch` and `Keys` from `bidi.mjs`. The object `launch` returns provides `navigate`, `eval`, `shot`, `rect`, `click`, `hover`, `drag`, `wheel`, `key`, `type`, `setViewport` and `close`.

Two practical notes:

- **Port clash:** if a run is already holding the default BiDi port 9333, pass `launch({ port: 9334 })`.
- **Look at the result:** open the PNGs, e.g. with Claude's Read tool. A script that runs without errors proves nothing about the layout.

`docs/redesign/before/` holds the baseline from before the UI redesign.
