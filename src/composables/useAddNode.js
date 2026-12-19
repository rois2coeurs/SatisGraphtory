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

    function add(payload) {
        engine.addNode(payload);
        closeIfTemporary();
        onAdded?.();
    }

    return {
        addRecipe: (recipe) => add(buildRecipeNodePayload(recipe, db.tables)),
        addMiner: (spring, purityName) => add(buildMinerNodePayload(spring, purityName, db.tables)),
        addLogistic: (node) => add(buildLogisticNodePayload(node, db.tables)),
        addStorage: () => add(buildStorageNodePayload(db.tables)),
    };
}
