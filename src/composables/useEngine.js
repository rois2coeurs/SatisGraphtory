import { inject, provide } from 'vue';

const ENGINE_KEY = Symbol('graphEngine');

// App.vue provides a ref to the graph engine (set once GraphCanvas has
// mounted); components below it read it with useEngine().
export function provideEngine(engineRef) {
    provide(ENGINE_KEY, engineRef);
}

// The graph engine (see graph/createGraphEngine.js). Components calling this
// must only be rendered once the canvas exists (App.vue guards them with
// `v-if="ready && engine"`).
export function useEngine() {
    const engineRef = inject(ENGINE_KEY, null);
    const engine = engineRef?.value;
    if (!engine) throw new Error('useEngine(): no graph engine available yet');
    return engine;
}
