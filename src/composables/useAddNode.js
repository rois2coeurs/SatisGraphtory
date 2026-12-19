import { useDatabaseStore } from '../stores/database';
import { useEngine } from './useEngine';
import {
    buildLogisticNodePayload,
    buildMinerNodePayload,
    buildRecipeNodePayload,
    buildStorageNodePayload,
} from '../graph/nodePayloads';

// Builds node payloads from the database and adds them to the graph engine.
// `onAdded` runs after each add (e.g. close a dialog).
export function useAddNode({ onAdded } = {}) {
    const db = useDatabaseStore();
    const engine = useEngine();

    function add(payload) {
        engine.addNode(payload);
        onAdded?.();
    }

    return {
        addRecipe: (recipe) => add(buildRecipeNodePayload(recipe, db.tables)),
        addMiner: (spring, purityName) => add(buildMinerNodePayload(spring, purityName, db.tables)),
        addLogistic: (node) => add(buildLogisticNodePayload(node, db.tables)),
        addStorage: () => add(buildStorageNodePayload(db.tables)),
    };
}
