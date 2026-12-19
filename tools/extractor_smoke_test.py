"""
Smoke test for extract_game_data.py without the game: builds a tiny synthetic
Docs.json (the 13 resources plus a few recipes, fluids included), runs the
extractor on it into a temporary folder and checks that

- the hand-typed tables (tools/manual_rows.json) come out exactly as in the
  committed src/data/globalData.js,
- items get their form and stable key, recipes their ClassName key,
- fluid amounts are divided by 1000.

It does not prove the extractor reads a real Docs.json correctly (field names
can change between game versions). Run from the repo root:

    python tools/extractor_smoke_test.py
"""

import json
import os
import subprocess
import sys
import tempfile

RESOURCES = [
    ("Desc_Coal_C", "Coal", "RF_SOLID"),
    ("Desc_OreIron_C", "Iron Ore", "RF_SOLID"),
    ("Desc_Stone_C", "Limestone", "RF_SOLID"),
    ("Desc_OreCopper_C", "Copper Ore", "RF_SOLID"),
    ("Desc_OreGold_C", "Caterium Ore", "RF_SOLID"),
    ("Desc_RawQuartz_C", "Raw Quartz", "RF_SOLID"),
    ("Desc_Sulfur_C", "Sulfur", "RF_SOLID"),
    ("Desc_OreBauxite_C", "Bauxite", "RF_SOLID"),
    ("Desc_SAM_C", "SAM", "RF_SOLID"),
    ("Desc_OreUranium_C", "Uranium", "RF_SOLID"),
    ("Desc_LiquidOil_C", "Crude Oil", "RF_LIQUID"),
    ("Desc_Water_C", "Water", "RF_LIQUID"),
    ("Desc_NitrogenGas_C", "Nitrogen Gas", "RF_GAS"),
]
ITEMS = [
    ("Desc_IronIngot_C", "Iron Ingot", "RF_SOLID"),
    ("Desc_AluminaSolution_C", "Alumina Solution", "RF_LIQUID"),
    ("Desc_Silica_C", "Silica", "RF_SOLID"),
]
PRE = "/Script/CoreUObject.Class'/Script/FactoryGame."


def item_class(c):
    return f"ItemClass=\"/Script/Engine.BlueprintGeneratedClass'/Game/X/{c[:-2]}.{c}'\""


def pairs(lst):
    return "(" + ",".join(f"({item_class(c)},Amount={a})" for c, a in lst) + ")"


def produced_in(build):
    return f'("/Game/X/{build[:-2]}.{build}")'


def recipe(cn, name, ingredients, products, duration, build):
    return {
        "ClassName": cn,
        "mDisplayName": name,
        "mIngredients": pairs(ingredients),
        "mProduct": pairs(products),
        "mManufactoringDuration": duration,
        "mProducedIn": produced_in(build),
    }


def docs():
    recipes = [
        recipe("Recipe_IngotIron_C", "Iron Ingot", [("Desc_OreIron_C", 1)],
               [("Desc_IronIngot_C", 1)], "2.000000", "Build_SmelterMk1_C"),
        recipe("Recipe_AluminaSolution_C", "Alumina Solution",
               [("Desc_OreBauxite_C", 12), ("Desc_Water_C", 18000)],
               [("Desc_AluminaSolution_C", 12000), ("Desc_Silica_C", 5)],
               "6.000000", "Build_OilRefinery_C"),
        # uses every resource, so every spring's item survives the pruning
        recipe("Recipe_Alternate_Everything_C", "Alternate: Everything",
               [(c, 2500 if f != "RF_SOLID" else 1) for c, _, f in RESOURCES],
               [("Desc_IronIngot_C", 2)], "1.5", "Build_ManufacturerMk1_C"),
    ]

    def block(native, entries):
        return {"NativeClass": PRE + native + "'", "Classes": entries}

    def descriptors(rows):
        return [{"ClassName": c, "mDisplayName": n, "mForm": f} for c, n, f in rows]

    return [
        block("FGResourceDescriptor", descriptors(RESOURCES)),
        block("FGItemDescriptor", descriptors(ITEMS)),
        block("FGItemDescriptorBiomass", []),
        block("FGItemDescriptorNuclearFuel", []),
        block("FGPowerShardDescriptor", []),
        block("FGItemDescriptorPowerBoosterFuel", []),
        block("FGRecipe", recipes),
    ]


def load_global_data(path):
    text = open(path, encoding="utf-8").read()
    pre, suf = "const globalData = ", ";\nexport default globalData;\n"
    assert text.startswith(pre) and text.endswith(suf)
    return json.loads(text[len(pre):-len(suf)])


def main():
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "en-US.json")
        with open(src, "w", encoding="utf-16-le") as f:
            f.write("\ufeff" + json.dumps(docs()))
        out = os.path.join(tmp, "globalData.js")
        subprocess.run([sys.executable, "tools/extract_game_data.py", src, out], check=True)
        got = load_global_data(out)

    committed = load_global_data("src/data/globalData.js")
    for table in ("purity_type", "machine_class", "node_type", "spring_type",
                  "machine_version", "path_type", "machine_node"):
        assert got[table] == committed[table], table

    def without_item_ids(rows):
        return [{k: v for k, v in r.items() if k != "item_id"} for r in rows]

    assert without_item_ids(got["spring"]) == without_item_ids(committed["spring"]), "spring"

    items = {r["id"]: r for r in got["item"]}
    forms = {r["key"]: r["form"] for r in got["item"]}
    assert forms["Desc_Water_C"] == "liquid" and forms["Desc_NitrogenGas_C"] == "gas"
    assert forms["Desc_IronIngot_C"] == "solid"
    by_key = {r["key"]: r for r in got["recipe"]}
    alumina = by_key["Recipe_AluminaSolution_C"]
    assert alumina["quantity"] == 12
    assert {items[i["item_id"]]["key"]: i["quantity"] for i in alumina["inputs"]} == {
        "Desc_OreBauxite_C": 12, "Desc_Water_C": 18}
    everything = by_key["Recipe_Alternate_Everything_C"]
    assert {i["quantity"] for i in everything["inputs"]
            if items[i["item_id"]]["form"] != "solid"} == {2.5}
    assert "player_unlock_id" in everything
    print("extractor smoke test passed")


if __name__ == "__main__":
    main()
