"""
Regenerates src/data/globalData.js from the game's own CommunityResources/Docs/en-US.json.

Source of truth: Docs.json ships with every Satisfactory build (Steam install ->
CommunityResources/Docs/en-US.json), UTF-16LE encoded, one giant array of
{NativeClass, Classes: [...]} blocks - basically a dump of every UE4 data-driven
class instance in the game (items, recipes, buildings, schematics, ...).

This script only reconstructs the subset the app's globalData.js schema actually
models: raw resources + craftable items ("item" table), the production machines
that appear as recipe hosts ("machine_class" table), and the recipes actually
produced in those machines ("recipe" table, including any byproducts a recipe
co-produces alongside its main item). Machine-made ammo/equipment (rebar,
rifle ammo, nobelisks, Portable Miner) is included like any other item.
Items carry their "form" (solid / liquid / gas) and fluid recipe quantities
are written in m3 (Docs.json stores them in litres, x1000). It intentionally
does NOT attempt: vehicles/trains/hypertubes, Workshop/hand-only equipment,
building construction costs, or schematic/milestone unlock trees.
"""

import json
import os
import re
import sys
import time
import urllib.request

SRC_JSON = sys.argv[1] if len(sys.argv) > 1 else "../en-US.json"
OUT_JS = sys.argv[2] if len(sys.argv) > 2 else "src/data/globalData.js"
SF_TOOLS_MANIFEST = "tools/satisfactorytools_icon_manifest_256.json"
ICONS_DIR = "public/icons"
SF_TOOLS_RAW = "https://raw.githubusercontent.com/greeny/SatisfactoryTools/master/www/assets/images/items/"
FALLBACK_ICON_URL = "https://raw.githubusercontent.com/rhocode/rhocode.github.io/master/img/satoolsfactory_icons/Generic.png"
FALLBACK_ICON_NAME = "_generic.png"

ITEM_CLASS_RE = re.compile(
    r'ItemClass="[^"\']*\'[^"\']*\.([A-Za-z0-9_]+)\'"\s*,\s*Amount=(\d+)'
)


# Icons aren't in Docs.json (it only has UE asset-path *references*, not pixel
# data), so this pulls real current-game icon PNGs from greeny/SatisfactoryTools
# (an actively-maintained Satisfactory planner) keyed by the exact internal
# ClassName - e.g. Desc_AlienDNACapsule_C -> desc-aliendnacapsule-c_256.png -
# and saves them locally under ICONS_DIR instead of hotlinking. 256px (not the
# 64px thumbnail variant) so icons don't look blurry wherever the UI scales them up.
def classname_to_sf_tools_filename(class_name):
    return class_name.lower().replace("_", "-") + "_256.png"


def load_icon_resolver():
    with open(SF_TOOLS_MANIFEST, encoding="utf-8") as f:
        available = set(json.load(f))
    os.makedirs(ICONS_DIR, exist_ok=True)
    downloaded = {}  # class_name -> local filename, memoized across calls

    def ensure_local(url, local_name, attempts=4):
        local_path = os.path.join(ICONS_DIR, local_name)
        if os.path.exists(local_path):
            return True
        req = urllib.request.Request(
            url, headers={"User-Agent": "satisgraphtory-icon-fetch/1.0"}
        )
        for attempt in range(attempts):
            try:
                with (
                    urllib.request.urlopen(req, timeout=15) as resp,
                    open(local_path, "wb") as out,
                ):
                    out.write(resp.read())
                return True
            except Exception as e:
                if attempt == attempts - 1:
                    print(f"  !! failed to download {url}: {e}")
                    return False
                time.sleep(1.5 * (attempt + 1))
        return False

    if not os.path.exists(os.path.join(ICONS_DIR, FALLBACK_ICON_NAME)):
        ensure_local(FALLBACK_ICON_URL, FALLBACK_ICON_NAME)

    def icon_path(class_name):
        if class_name in downloaded:
            return "icons/" + downloaded[class_name]
        remote_name = classname_to_sf_tools_filename(class_name)
        local_name = FALLBACK_ICON_NAME
        if remote_name in available:
            candidate = class_name + ".png"
            if ensure_local(SF_TOOLS_RAW + remote_name, candidate):
                local_name = candidate
        downloaded[class_name] = local_name
        return "icons/" + local_name

    return icon_path


# Hand-typed rows and lookup tables (Docs.json leaves building names blank in
# this locale export, and the structural tables have no Docs.json source):
# see tools/README.md.
MANUAL_ROWS_JSON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "manual_rows.json")
with open(MANUAL_ROWS_JSON, encoding="utf-8") as _f:
    MANUAL = json.load(_f)

# Recipe-host Build_ classname -> (display name, plural).
MACHINE_DISPLAY_NAMES = {k: tuple(v) for k, v in MANUAL["machine_display_names"].items()}
# Not recipe hosts, so they get no rows in "recipe", but they still need
# machine_class rows for the sidebar palette.
NON_RECIPE_MACHINES = MANUAL["non_recipe_machines"]


def load_docs(path):
    with open(path, encoding="utf-16-le") as f:
        text = f.read().lstrip("﻿")
    data = json.loads(text)
    return {e["NativeClass"]: e["Classes"] for e in data}


def find_class(byclass, needle):
    for k in byclass:
        if needle in k:
            return byclass[k]
    raise KeyError(needle)


# Docs.json mForm values -> item "form" in globalData.js.
ITEM_FORMS = {"RF_SOLID": "solid", "RF_LIQUID": "liquid", "RF_GAS": "gas"}

# Docs.json stores fluid amounts in litres; the app works in m3.
FLUID_AMOUNT_SCALE = 1000


def build_item_registry(byclass):
    """ClassName -> {name, form} for everything a recipe could reference."""
    registry = {}

    def add(entries, form_key="mForm"):
        for e in entries:
            cn = e.get("ClassName")
            name = e.get("mDisplayName")
            if cn and name:
                registry[cn] = {
                    "name": name,
                    "form": ITEM_FORMS.get(e.get(form_key), "solid"),
                }

    add(find_class(byclass, "FGResourceDescriptor'"))
    add(find_class(byclass, "FGItemDescriptor'"))
    add(find_class(byclass, "FGItemDescriptorBiomass"))
    add(find_class(byclass, "FGItemDescriptorNuclearFuel"))
    add(find_class(byclass, "FGPowerShardDescriptor"))
    add(find_class(byclass, "FGItemDescriptorPowerBoosterFuel"))
    # Ammo (rebar, rifle cartridges, nobelisks) and equipment (Portable
    # Miner, via "Alternate: Automated Miner") are crafted in regular
    # production machines too. Without their descriptor classes those
    # recipes were dropped as "unknown product" (see issue #4). Matched
    # loosely since the exact NativeClass names vary between game versions;
    # the item table is pruned to recipe-reachable items afterwards anyway.
    for native_class, entries in byclass.items():
        if any(
            needle in native_class
            for needle in ("FGAmmoType", "FGItemDescriptorAmmoType", "FGEquipmentDescriptor", "FGConsumableDescriptor")
        ):
            add(entries)
    return registry


def parse_pairs(field_value):
    return [(m.group(1), int(m.group(2))) for m in ITEM_CLASS_RE.finditer(field_value)]


def main():
    byclass = load_docs(SRC_JSON)
    items_by_class = build_item_registry(byclass)

    def amount(item_class, qty):
        """Recipe amount of `item_class` in app units (fluids: litres -> m3)."""
        if items_by_class[item_class]["form"] == "solid":
            return qty
        scaled = qty / FLUID_AMOUNT_SCALE
        return int(scaled) if scaled == int(scaled) else scaled
    icon_path = load_icon_resolver()

    # --- item table ---
    item_rows = []
    class_to_item_id = {}
    for cn, entry in sorted(items_by_class.items(), key=lambda kv: kv[1]["name"]):
        item_id = len(item_rows)
        class_to_item_id[cn] = item_id
        item_rows.append(
            {
                "name": entry["name"],
                "icon": icon_path(cn),
                "form": entry["form"],
                "hidden": False,
                "key": cn,
                "id": item_id,
            }
        )

    # --- machine_class table ---
    machine_rows = []
    class_to_machine_id = {}
    for build_class, (name, plural) in MACHINE_DISPLAY_NAMES.items():
        mid = len(machine_rows)
        class_to_machine_id[build_class] = mid
        machine_rows.append(
            {
                "name": name,
                "plural": plural,
                "icon": icon_path(build_class.replace("Build_", "Desc_", 1)),
                "node_type_id": 0,
                "hidden": False,
                "id": mid,
            }
        )
    for machine in NON_RECIPE_MACHINES:
        mid = len(machine_rows)
        machine_rows.append(
            {
                "name": machine["name"],
                "plural": machine["plural"],
                "icon": icon_path(machine["icon_class"]),
                "node_type_id": machine["node_type_id"],
                "hidden": False,
                "id": mid,
            }
        )

    # --- recipe table ---
    recipes = find_class(byclass, "FGRecipe'")
    recipe_rows = []
    player_unlock_rows = []
    skipped = []
    for r in recipes:
        produced_in = r.get("mProducedIn", "")
        host = next((bc for bc in MACHINE_DISPLAY_NAMES if bc in produced_in), None)
        if host is None:
            continue  # BuildGun / Workshop-only / vehicle recipes: out of scope
        class_name = r.get("ClassName", "")
        if "FICSMAS" in class_name or "Xmas" in class_name:
            continue  # seasonal event content, not year-round factory planning

        ingredients = parse_pairs(r.get("mIngredients", ""))
        products = parse_pairs(r.get("mProduct", ""))
        if not products:
            continue
        product_class, product_qty = products[0]
        if product_class not in class_to_item_id:
            skipped.append((r.get("ClassName"), "unknown product " + product_class))
            continue

        byproducts = []
        ok = True
        for by_class, by_qty in products[1:]:
            if by_class not in class_to_item_id:
                ok = False
                skipped.append((r.get("ClassName"), "unknown byproduct " + by_class))
                break
            byproducts.append(
                {"item_id": class_to_item_id[by_class], "quantity": amount(by_class, by_qty)}
            )
        if not ok:
            continue

        inputs = []
        ok = True
        for ing_class, qty in ingredients:
            if ing_class not in class_to_item_id:
                ok = False
                skipped.append((r.get("ClassName"), "unknown ingredient " + ing_class))
                break
            inputs.append(
                {"item_id": class_to_item_id[ing_class], "quantity": amount(ing_class, qty)}
            )
        if not ok:
            continue

        try:
            duration = float(r.get("mManufactoringDuration", "1"))
        except ValueError:
            duration = 1.0

        row = {
            "name": r.get("mDisplayName", r.get("ClassName")),
            "inputs": inputs,
            "machine_class_id": class_to_machine_id[host],
            "item_id": class_to_item_id[product_class],
            "time": duration,
            "quantity": amount(product_class, product_qty),
            "hidden": False,
            "key": class_name,
            "id": len(recipe_rows),
        }
        if byproducts:
            row["byproducts"] = byproducts
        if class_name.startswith("Recipe_Alternate_"):
            unlock_id = len(player_unlock_rows)
            player_unlock_rows.append(
                {"name": row["name"], "hidden": False, "id": unlock_id}
            )
            row["player_unlock_id"] = unlock_id
        recipe_rows.append(row)

    # Prune the item table down to what's actually reachable from a kept
    # recipe (as input or product), compacting ids and remapping recipe_rows
    # to match - drops now-orphaned items (e.g. Candy Cane once the FICSMAS
    # recipes that used it are filtered out).
    used_old_ids = set()
    for r in recipe_rows:
        used_old_ids.add(r["item_id"])
        for ing in r["inputs"]:
            used_old_ids.add(ing["item_id"])
        for by in r.get("byproducts", []):
            used_old_ids.add(by["item_id"])

    old_id_to_row = {row["id"]: row for row in item_rows}
    kept_rows = [old_id_to_row[i] for i in sorted(used_old_ids)]
    old_to_new_id = {}
    final_item_rows = []
    for new_id, row in enumerate(kept_rows):
        old_to_new_id[row["id"]] = new_id
        row = dict(row, id=new_id)
        final_item_rows.append(row)

    for r in recipe_rows:
        r["item_id"] = old_to_new_id[r["item_id"]]
        for ing in r["inputs"]:
            ing["item_id"] = old_to_new_id[ing["item_id"]]
        for by in r.get("byproducts", []):
            by["item_id"] = old_to_new_id[by["item_id"]]

    name_to_new_item_id = {row["name"]: row["id"] for row in final_item_rows}
    name_to_item_key = {row["name"]: row["key"] for row in final_item_rows}
    name_to_machine_id = {row["name"]: row["id"] for row in machine_rows}

    # --- hand-typed tables (tools/manual_rows.json) ---
    node_type_rows = MANUAL["node_type"]
    spring_type_rows = MANUAL["spring_type"]
    machine_version_rows = MANUAL["machine_version"]
    path_type_rows = MANUAL["path_type"]
    purity_type_rows = MANUAL["purity_type"]

    # Power/slot figures are approximations for buildings the original 2019
    # dataset never modeled (Blender onward) - good enough for relative
    # throughput math, not a substitute for exact per-recipe power curves.
    machine_node_rows = []
    for i, n in enumerate(MANUAL["machine_node"]):
        row = {
            "name": n["name"],
            "machine_version_id": n["machine_version_id"],
            "speed": n["speed"],
            "icon": icon_path(n["icon_class"]),
            "input_slots": n["input_slots"],
            "output_slots": n["output_slots"],
            "hidden": n.get("hidden", False),
            "machine_class_id": name_to_machine_id[n["machine_class"]],
        }
        if "power" in n:
            row["power"] = n["power"]
        # stable key: the building's Build_ classname (Desc_X_C -> Build_X_C)
        row["key"] = "Build_" + n["icon_class"][len("Desc_"):]
        row["id"] = i
        machine_node_rows.append(row)

    spring_rows = []
    for i, sp in enumerate(MANUAL["spring"]):
        spring_rows.append(
            {
                "item_id": name_to_new_item_id[sp["item"]],
                "machine_class_id": name_to_machine_id[sp["machine_class"]],
                "spring_type_id": sp["spring_type_id"],
                # every resource node comes in every purity (see database.js)
                "purity_type_ids": [p["id"] for p in purity_type_rows],
                "hidden": False,
                # stable key: one spring per (extractor class, resource item)
                "key": sp["machine_class"] + ":" + name_to_item_key[sp["item"]],
                "id": i,
            }
        )

    global_data = {
        "purity_type": purity_type_rows,
        "item": final_item_rows,
        "machine_class": machine_rows,
        "recipe": recipe_rows,
        "node_type": node_type_rows,
        "spring_type": spring_type_rows,
        "machine_version": machine_version_rows,
        "path_type": path_type_rows,
        "machine_node": machine_node_rows,
        "spring": spring_rows,
        "player_unlock": player_unlock_rows,
    }

    with open(OUT_JS + ".summary.txt", "w", encoding="utf-8") as f:
        f.write(
            f"items: {len(final_item_rows)} (of {len(item_rows)} in full registry)\n"
        )
        f.write(f"machines: {len(machine_rows)}\n")
        f.write(f"recipes: {len(recipe_rows)}\n")
        f.write(
            f"recipes with byproducts: {sum(1 for r in recipe_rows if r.get('byproducts'))}\n"
        )
        f.write(f"skipped recipes: {len(skipped)}\n")
        for cn, reason in skipped[:200]:
            f.write(f"  {cn}: {reason}\n")

    with open(OUT_JS + ".partial.json", "w", encoding="utf-8") as f:
        json.dump(global_data, f, indent=2)

    js = (
        "const globalData = "
        + json.dumps(global_data, indent=4)
        + ";\nexport default globalData;\n"
    )
    with open(OUT_JS, "w", encoding="utf-8", newline="\n") as f:
        f.write(js)

    print(
        f"items={len(final_item_rows)} (of {len(item_rows)}) machines={len(machine_rows)} recipes={len(recipe_rows)} skipped={len(skipped)}"
    )


if __name__ == "__main__":
    main()
