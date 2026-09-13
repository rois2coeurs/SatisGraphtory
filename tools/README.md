# extract_game_data.py

Regenerates `src/data/globalData.js` (items, machines, recipes, byproducts,
springs, ...) from the game's own data dump.

## Where the source file lives

Satisfactory ships a JSON dump of its data-driven classes with every install,
under the game's Steam install folder:

```
<Steam library>\steamapps\common\Satisfactory\CommunityResources\Docs\en-US.json
```

e.g. on a default Windows install:

```
C:\Program Files (x86)\Steam\steamapps\common\Satisfactory\CommunityResources\Docs\en-US.json
```

## How to run it

From the repo root, with Python 3:

```
python tools/extract_game_data.py "C:\Program Files (x86)\Steam\steamapps\common\Satisfactory\CommunityResources\Docs\en-US.json"
```

This overwrites `src/data/globalData.js` (plus a `.summary.txt` and
`.partial.json` next to it for inspection), and downloads any missing item
icons into `public/icons/`. Pass a second argument to write somewhere else:

```
python tools/extract_game_data.py <path-to-en-US.json> <output-path.js>
```
