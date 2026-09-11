import { reactive } from "vue";

export function createParentAccessor(tablesGetter) {
    const own = reactive({
        coreGraphData: null,
        selectedNode: null,
        selectedPath: null,
    });

    const state = new Proxy(own, {
        get(target, prop) {
            if (prop in target) return target[prop];
            return tablesGetter();
        },
    });

    return {
        state,
        setState(patch) {
            Object.assign(own, patch);
        },
    };
}
