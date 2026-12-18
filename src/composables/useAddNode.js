import { useDatabaseStore } from '../stores/database';
import {
    buildLogisticNodePayload,
    buildMinerNodePayload,
    buildRecipeNodePayload,
    buildStorageNodePayload,
} from '../graph/nodePayloads';

// Builds node payloads from the database and emits them as `add-node`
// (handled by App.vue). `onAdded` runs after each emit (e.g. close a dialog).
// Components using this must declare the 'add-node' emit.
export function useAddNode(emit, { onAdded } = {}) {
    const db = useDatabaseStore();

    function add(payload) {
        emit('add-node', payload);
        onAdded?.();
    }

    return {
        addRecipe: (recipe) => add(buildRecipeNodePayload(recipe, db.tables)),
        addMiner: (spring, purityName) => add(buildMinerNodePayload(spring, purityName, db.tables)),
        addLogistic: (node) => add(buildLogisticNodePayload(node, db.tables)),
        addStorage: () => add(buildStorageNodePayload(db.tables)),
    };
}
