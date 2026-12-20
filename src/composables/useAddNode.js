import { useDatabaseStore } from '../stores/database';
import { useEngine } from './useEngine';
import { usePalette } from './usePalette';
import {
    buildLogisticNodePayload,
    buildMinerNodePayload,
    buildRecipeNodePayload,
    buildStorageNodePayload,
} from '../graph/nodePayloads';

// Builds node payloads from the database and adds them to the graph engine.
// `onAdded` runs after each add (e.g. close a dialog). The palette drawer
// closes too when it overlays the canvas (below md).
export function useAddNode({ onAdded } = {}) {
    const db = useDatabaseStore();
    const engine = useEngine();
    const { closeIfTemporary } = usePalette();

    function added() {
        closeIfTemporary();
        onAdded?.();
    }

    function add(payload) {
        engine.addNode(payload);
        added();
    }

    // Payload for an entry reference { kind, id, purity } (palette drags),
    // or null when it names nothing in the database.
    function payloadFor(entryRef) {
        const { kind, id, purity } = entryRef;
        if (kind === 'recipe') {
            const recipe = db.recipeById.get(id);
            return recipe ? buildRecipeNodePayload(recipe, db.tables) : null;
        }
        if (kind === 'miner') {
            const spring = db.springById.get(id);
            if (!spring) return null;
            const name = spring.purities.some((p) => p.name === purity) ? purity : 'Normal';
            return buildMinerNodePayload(spring, name, db.tables);
        }
        if (kind === 'logistic') {
            const node = db.machineNodeById.get(id);
            return node ? buildLogisticNodePayload(node, db.tables) : null;
        }
        if (kind === 'storage') return buildStorageNodePayload(db.tables);
        return null;
    }

    return {
        addRecipe: (recipe) => add(buildRecipeNodePayload(recipe, db.tables)),
        addMiner: (spring, purityName) => add(buildMinerNodePayload(spring, purityName, db.tables)),
        addLogistic: (node) => add(buildLogisticNodePayload(node, db.tables)),
        addStorage: () => add(buildStorageNodePayload(db.tables)),
        // Adds the entry near `clientPoint` ([x, y] client px). Returns
        // whether a node was added.
        addAt(entryRef, clientPoint) {
            const payload = payloadFor(entryRef);
            if (!payload) return false;
            engine.addNodeAt(payload, clientPoint);
            added();
            return true;
        },
    };
}
