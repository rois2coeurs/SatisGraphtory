import { localStore, safeGet, safeRemove, safeSet, sessionStore } from '../safeStorage';
import {
    ACTIVE_SCHEMATIC_KEY,
    LAST_SCHEMATIC_KEY,
    SCHEMATIC_DATA_PREFIX,
    SCHEMATIC_INDEX_KEY,
    schematicDataKey,
} from '../storageKeys';

// Storage adapter for the schematics store: everything it persists goes
// through here, so the store (and its multi-tab conflict logic) can be run
// against in-memory storages and a fake event target.
//
//   local    Web Storage holding the index, schematic data and last id
//   session  Web Storage holding the id open in this tab
//   events   target of `storage` events from other tabs (window)
//
// Writes return the error (null on success); reads never throw.
export function createSchematicStorage({
    local = localStore,
    session = sessionStore,
    events = typeof window === 'undefined' ? null : window,
} = {}) {
    return {
        // Raw JSON of the index, or null.
        readIndex: () => safeGet(local, SCHEMATIC_INDEX_KEY),
        writeIndex: (json) => safeSet(local, SCHEMATIC_INDEX_KEY, json),

        // Compressed graph of schematic `id`, or null.
        readData: (id) => safeGet(local, schematicDataKey(id)),
        writeData: (id, value) => safeSet(local, schematicDataKey(id), value),
        removeData: (id) => safeRemove(local, schematicDataKey(id)),

        sessionActiveId: () => safeGet(session, ACTIVE_SCHEMATIC_KEY),
        lastActiveId: () => safeGet(local, LAST_SCHEMATIC_KEY),
        setActiveId(id) {
            safeSet(session, ACTIVE_SCHEMATIC_KEY, id);
            safeSet(local, LAST_SCHEMATIC_KEY, id);
        },

        // Calls `handler(change)` when another tab writes `local`, with
        //   change.indexChanged  the index changed (or storage was cleared)
        //   change.schematicId   id whose data changed, else null
        //   change.newValue      the new value (null when removed)
        // Returns a function that removes the listener.
        subscribe(handler) {
            if (!events) return () => {};
            const listener = (e) => {
                if (e.storageArea !== local) return;
                const key = e.key;
                handler({
                    indexChanged: key === null || key === SCHEMATIC_INDEX_KEY,
                    schematicId: key && key.startsWith(SCHEMATIC_DATA_PREFIX)
                        ? key.slice(SCHEMATIC_DATA_PREFIX.length)
                        : null,
                    newValue: e.newValue,
                });
            };
            events.addEventListener('storage', listener);
            return () => events.removeEventListener('storage', listener);
        },
    };
}
