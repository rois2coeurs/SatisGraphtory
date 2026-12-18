import { defineStore } from 'pinia';
import globalData from '../data/globalData';
import { isFluidItem } from '../graph/fluidItems';
import { isContainerClass, isLogisticClass } from '../graph/nodeKinds';
import { indexById } from '../graph/tableIndex';

// Fluid item quantities in globalData.js's recipe table are stored 1000x
// too large relative to solid items (a raw-data artifact carried over from
// the source dataset). Spring/extraction quantities are already correct
// and are not touched here.
const FLUID_RECIPE_SCALE = 1000;

function normalizeFluidRecipeQuantities(tables) {
    tables.recipe.forEach(recipe => {
        if (isFluidItem(recipe.item)) {
            recipe.quantity /= FLUID_RECIPE_SCALE;
        }
        (recipe.inputs || []).forEach(input => {
            if (isFluidItem(input.item)) {
                input.quantity /= FLUID_RECIPE_SCALE;
            }
        });
        (recipe.byproducts || []).forEach(byproduct => {
            if (isFluidItem(byproduct.item)) {
                byproduct.quantity /= FLUID_RECIPE_SCALE;
            }
        });
    });
}

function resolveDatabase(raw) {
    const tables = {};
    Object.keys(raw).forEach(table => {
        tables[table] = raw[table].map(row => ({ ...row }));
    });

    const resolveLeaf = (obj, key) => {
        const refId = obj[key];
        const tableName = key.slice(0, -3);
        const target = tables[tableName];
        if (!target) {
            throw new Error(`Unknown reference table "${tableName}" (from key "${key}")`);
        }
        const match = target.find(row => row.id === refId);
        if (!match) {
            throw new Error(`Unrecognized id ${refId} in "${key}"`);
        }
        delete obj[key];
        obj[tableName] = match;
    };

    const walk = (element) => {
        if (Array.isArray(element)) {
            element.forEach(walk);
        } else if (element && typeof element === 'object') {
            Object.keys(element).forEach(key => {
                const value = element[key];
                if (value && typeof value === 'object') {
                    walk(value);
                } else if (key.endsWith('_id')) {
                    resolveLeaf(element, key);
                }
            });
        }
    };

    Object.values(tables).forEach(rows => rows.forEach(walk));

    return tables;
}

export const useDatabaseStore = defineStore('database', {
    state: () => ({
        tables: null,
    }),
    getters: {
        isLoaded: state => state.tables !== null,

        // id -> row Maps (see graph/tableIndex.js)
        itemById: state => indexById(state.tables && state.tables.item),
        recipeById: state => indexById(state.tables && state.tables.recipe),
        springById: state => indexById(state.tables && state.tables.spring),
        machineNodeById: state => indexById(state.tables && state.tables.machine_node),
        pathTypeById: state => indexById(state.tables && state.tables.path_type),

        machinesByClass: state => {
            if (!state.tables) return [];
            const groups = new Map();
            state.tables.recipe.forEach(recipe => {
                const className = recipe.machine_class.name;
                if (!groups.has(className)) {
                    groups.set(className, {
                        name: className,
                        plural: recipe.machine_class.plural,
                        icon: recipe.machine_class.icon,
                        recipes: [],
                    });
                }
                groups.get(className).recipes.push(recipe);
            });
            // Group by product name (standard recipe first, then its alternates)
            // rather than by item id, so items appended to the dataset after
            // the original alphabetical id assignment still sort correctly.
            const isAlternate = recipe => recipe.player_unlock != null;
            groups.forEach(group => group.recipes.sort((a, b) =>
                a.item.name.localeCompare(b.item.name)
                || isAlternate(a) - isAlternate(b)
                || a.name.localeCompare(b.name)));
            return Array.from(groups.values());
        },

        springsByType: state => {
            if (!state.tables) return [];
            const groups = new Map();
            state.tables.spring.forEach(spring => {
                const typeName = spring.spring_type.name;
                if (!groups.has(typeName)) {
                    groups.set(typeName, { name: typeName, springs: [] });
                }
                groups.get(typeName).springs.push(spring);
            });
            return Array.from(groups.values());
        },

        logisticMachineNodes: state => {
            if (!state.tables) return [];
            return state.tables.machine_node.filter(node => isLogisticClass(node.machine_class));
        },

        // Machine node used for the Logistics menu's "Storage" entry
        // (lowest-tier storage container).
        storageMachineNode: state => {
            if (!state.tables) return null;
            return state.tables.machine_node.find(node => isContainerClass(node.machine_class)) || null;
        },

        searchCatalog: state => {
            if (!state.tables) return [];
            const entries = [];

            state.tables.recipe.forEach(recipe => {
                entries.push({
                    kind: 'recipe',
                    key: `recipe-${recipe.id}`,
                    name: recipe.name,
                    sublabel: recipe.machine_class.plural,
                    // Alternate recipes are named after themselves, not their
                    // product (e.g. "Alternate: Flexible Framework" makes
                    // Versatile Framework), so also match on what they produce.
                    keywords: [recipe.item, ...(recipe.byproducts || []).map(b => b.item)]
                        .map(item => item.name)
                        .join(' '),
                    icon: recipe.item.icon,
                    machineIcon: recipe.machine_class.icon,
                    data: recipe,
                });
            });

            state.tables.spring.forEach(spring => {
                entries.push({
                    kind: 'miner',
                    key: `miner-${spring.id}`,
                    name: spring.item.name,
                    sublabel: spring.machine_class.plural,
                    icon: spring.item.icon,
                    machineIcon: spring.machine_class.icon,
                    data: spring,
                });
            });

            state.tables.machine_node
                .filter(node => isLogisticClass(node.machine_class))
                .forEach(node => {
                    entries.push({
                        kind: 'logistic',
                        key: `logistic-${node.id}`,
                        name: node.name,
                        sublabel: 'Logistics',
                        icon: node.icon,
                        machineIcon: node.icon,
                        data: node,
                    });
                });

            const storageNode = state.tables.machine_node.find(node => isContainerClass(node.machine_class));
            if (storageNode) {
                entries.push({
                    kind: 'storage',
                    key: 'storage',
                    name: 'Storage',
                    sublabel: 'Logistics',
                    icon: storageNode.icon,
                    machineIcon: storageNode.icon,
                    data: storageNode,
                });
            }

            return entries;
        },
    },
    actions: {
        load() {
            if (this.tables) return;
            this.tables = resolveDatabase(globalData);
            normalizeFluidRecipeQuantities(this.tables);
        },
    },
});
