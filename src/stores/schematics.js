import { defineStore } from 'pinia';
import { inflateStoredGraph, loadDefaultGraph } from '../graph/util';

// Autosave + multiple schematic management, persisted in localStorage.
//
// Layout:
//   satisgraphtory.schematics          JSON index: [{ id, name, updatedAt }]
//   satisgraphtory.schematic.<id>      compressed graph (same format as share links)
//   satisgraphtory.lastSchematic       id of the last schematic opened (any tab)
//   sessionStorage activeSchematic     id of the schematic open in *this* tab
//
// Multi-tab: every tab works on its own schematic id (kept in sessionStorage,
// so a reload reopens the same one). Saves are last-writer-wins per
// schematic. When another tab writes the schematic this tab has open, the
// `storage` event fires here: if this tab has no unsaved changes it silently
// reloads the newer version; otherwise autosave is paused and the user picks
// "load theirs", "overwrite" or "save mine as a copy".

const INDEX_KEY = 'satisgraphtory.schematics';
const DATA_PREFIX = 'satisgraphtory.schematic.';
const LAST_KEY = 'satisgraphtory.lastSchematic';
const SESSION_KEY = 'satisgraphtory.activeSchematic';

const SAVE_DEBOUNCE_MS = 500;
const POLL_INTERVAL_MS = 2000;

const dataKey = (id) => DATA_PREFIX + id;

function safeGet(storage, key) {
    try {
        return storage.getItem(key);
    } catch (_e) {
        return null;
    }
}

function safeSet(storage, key, value) {
    try {
        storage.setItem(key, value);
        return null;
    } catch (e) {
        return e;
    }
}

function safeRemove(storage, key) {
    try {
        storage.removeItem(key);
    } catch (_e) {
        // ignore
    }
}

function isQuotaError(e) {
    return !!e && (
        e.name === 'QuotaExceededError'
        || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'
        || e.code === 22
        || e.code === 1014
    );
}

function readIndex() {
    const raw = safeGet(window.localStorage, INDEX_KEY);
    if (!raw) return { list: [], corrupt: false };
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new Error('index is not an array');
        const list = parsed
            .filter(e => e && typeof e.id === 'string')
            .map(e => ({
                id: e.id,
                name: typeof e.name === 'string' && e.name ? e.name : 'Untitled',
                updatedAt: Number(e.updatedAt) || 0,
            }));
        return { list, corrupt: false };
    } catch (_e) {
        return { list: [], corrupt: true };
    }
}

function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadStoredGraph(id) {
    const raw = safeGet(window.localStorage, dataKey(id));
    if (!raw) return null;
    const data = inflateStoredGraph(raw);
    if (!data || !data.graphData) throw new Error('missing graph data');
    return data;
}

// Non-reactive runtime state (the engine holds d3 objects; keep it out of Pinia).
let engine = null;
let lastSnapshot = null;
let saveTimer = null;
let pollTimer = null;
let saveErrorShown = false;
// False when the startup graph was restored from storage as-is (nothing to save).
let initialSaveNeeded = true;
// window/document listeners currently installed, kept so they are added
// once and can be removed (see listen / detach).
let storageListener = null;
let pageListeners = null;

export const useSchematicsStore = defineStore('schematics', {
    state: () => ({
        list: [],
        activeId: null,
        // Set when another tab overwrote the open schematic while this tab
        // had unsaved changes. Autosave is paused while set.
        conflict: false,
        message: null,
    }),

    getters: {
        active: (state) => state.list.find(s => s.id === state.activeId) || null,
        sorted: (state) => state.list.slice().sort((a, b) => b.updatedAt - a.updatedAt),
    },

    actions: {
        notify(text, color = 'info') {
            this.message = { text, color, key: Date.now() };
        },

        refreshList() {
            const { list, corrupt } = readIndex();
            if (corrupt) {
                this.notify('Saved schematic list was corrupt and has been reset.', 'warning');
            }
            // Keep the open schematic listed even if another tab removed it:
            // it will be re-created on the next save.
            if (this.activeId && !list.some(s => s.id === this.activeId)) {
                const mine = this.list.find(s => s.id === this.activeId);
                list.push(mine || { id: this.activeId, name: 'Untitled', updatedAt: Date.now() });
            }
            this.list = list;
        },

        writeIndex() {
            const err = safeSet(window.localStorage, INDEX_KEY, JSON.stringify(this.list));
            if (err) this.reportSaveError(err);
            return !err;
        },

        upsertEntry(entry) {
            const { list } = readIndex();
            const idx = list.findIndex(s => s.id === entry.id);
            if (idx === -1) list.push(entry);
            else list[idx] = { ...list[idx], ...entry };
            this.list = list;
            return this.writeIndex();
        },

        setActive(id) {
            this.activeId = id;
            safeSet(window.sessionStorage, SESSION_KEY, id);
            safeSet(window.localStorage, LAST_KEY, id);
        },

        uniqueName(base) {
            const names = new Set(this.list.map(s => s.name));
            if (!names.has(base)) return base;
            let n = 2;
            while (names.has(`${base} ${n}`)) n++;
            return `${base} ${n}`;
        },

        addEntry(name) {
            const entry = { id: newId(), name: this.uniqueName(name), updatedAt: Date.now() };
            this.upsertEntry(entry);
            return entry.id;
        },

        // Decide which graph to show at startup. A share link in the URL wins
        // and is imported as a new schematic; otherwise reopen this tab's
        // schematic, then the last used one, then the most recent one.
        resolveStartupGraph(sharedGraph) {
            this.refreshList();
            if (!storageListener) {
                storageListener = (e) => this.onStorage(e);
                window.addEventListener('storage', storageListener);
            }

            if (sharedGraph) {
                this.setActive(this.addEntry('Shared schematic'));
                lastSnapshot = null;
                return sharedGraph;
            }

            const candidates = [
                safeGet(window.sessionStorage, SESSION_KEY),
                safeGet(window.localStorage, LAST_KEY),
                ...this.sorted.map(s => s.id),
            ];
            const id = candidates.find(c => c && this.list.some(s => s.id === c));
            if (id) {
                try {
                    const data = loadStoredGraph(id);
                    if (data) {
                        this.setActive(id);
                        initialSaveNeeded = false;
                        return data;
                    }
                } catch (e) {
                    console.error('Failed to restore autosaved schematic', e);
                    const name = this.list.find(s => s.id === id).name;
                    this.notify(`Could not restore "${name}" (corrupt data). Started a new schematic.`, 'warning');
                }
            }

            this.setActive(this.addEntry('Untitled'));
            return loadDefaultGraph();
        },

        attach(graphEngine) {
            engine = graphEngine;
            engine.onChange = () => this.scheduleSave();
            if (engine.loadError) {
                // Stored data inflated but could not be rebuilt into a graph:
                // keep it untouched and continue in a fresh schematic.
                const name = this.active ? this.active.name : 'schematic';
                this.notify(`Could not restore "${name}" (unreadable data). Started a new schematic.`, 'warning');
                this.setActive(this.addEntry('Untitled'));
                initialSaveNeeded = true;
            }
            if (initialSaveNeeded) this.saveNow();
            else lastSnapshot = engine.serializeSnapshot();

            this.removePageListeners();
            // Some edits (dragging, wheel overclock, tier changes) mutate the
            // graph without going through updateGraph; polling a cheap
            // snapshot diff catches those too.
            pollTimer = setInterval(() => this.saveNow(), POLL_INTERVAL_MS);
            pageListeners = {
                pagehide: () => this.saveNow(),
                visibilitychange: () => {
                    if (document.visibilityState === 'hidden') this.saveNow();
                },
            };
            window.addEventListener('pagehide', pageListeners.pagehide);
            document.addEventListener('visibilitychange', pageListeners.visibilitychange);
        },

        removePageListeners() {
            clearInterval(pollTimer);
            pollTimer = null;
            if (!pageListeners) return;
            window.removeEventListener('pagehide', pageListeners.pagehide);
            document.removeEventListener('visibilitychange', pageListeners.visibilitychange);
            pageListeners = null;
        },

        // Stop autosaving and remove every window/document listener.
        detach() {
            this.removePageListeners();
            clearTimeout(saveTimer);
            if (storageListener) {
                window.removeEventListener('storage', storageListener);
                storageListener = null;
            }
            if (engine) engine.onChange = null;
            engine = null;
        },

        scheduleSave() {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(() => this.saveNow(), SAVE_DEBOUNCE_MS);
        },

        saveNow() {
            clearTimeout(saveTimer);
            if (!engine || !this.activeId || this.conflict) return;

            let snapshot;
            try {
                snapshot = engine.serializeSnapshot();
            } catch (e) {
                console.error('Failed to serialize graph for autosave', e);
                return;
            }
            if (snapshot === lastSnapshot) return;

            const err = safeSet(window.localStorage, dataKey(this.activeId), engine.compressSnapshot(snapshot));
            if (err) {
                this.reportSaveError(err);
                return;
            }
            lastSnapshot = snapshot;
            const current = this.list.find(s => s.id === this.activeId);
            if (this.upsertEntry({
                id: this.activeId,
                name: current ? current.name : 'Untitled',
                updatedAt: Date.now(),
            })) {
                saveErrorShown = false;
            }
        },

        reportSaveError(err) {
            console.error('Autosave failed', err);
            if (saveErrorShown) return;
            saveErrorShown = true;
            this.notify(
                isQuotaError(err)
                    ? 'Autosave failed: browser storage is full. Delete some saved schematics to free space.'
                    : 'Autosave failed: browser storage is unavailable.',
                'error',
            );
        },

        onStorage(e) {
            if (e.storageArea !== window.localStorage) return;
            if (e.key === null || e.key === INDEX_KEY) {
                this.refreshList();
            }
            if (e.key === dataKey(this.activeId) && e.newValue) {
                if (this.conflict || !engine) return;
                const snapshot = engine.serializeSnapshot();
                if (engine.compressSnapshot(snapshot) === e.newValue) {
                    lastSnapshot = snapshot;
                } else if (snapshot !== lastSnapshot) {
                    this.conflict = true;
                } else {
                    this.loadActiveFromStorage('Updated with changes made in another tab.');
                }
            }
        },

        loadActiveFromStorage(successMessage) {
            try {
                const data = loadStoredGraph(this.activeId);
                if (!data) return false;
                engine.replaceGraphData(data);
                lastSnapshot = engine.serializeSnapshot();
                if (successMessage) this.notify(successMessage);
                return true;
            } catch (err) {
                console.error('Failed to load schematic', err);
                this.notify('Could not load the schematic: saved data is corrupt.', 'error');
                return false;
            }
        },

        resolveConflict(choice) {
            if (choice === 'reload') {
                this.conflict = false;
                this.loadActiveFromStorage();
            } else if (choice === 'copy') {
                const name = (this.active ? this.active.name : 'Untitled') + ' (copy)';
                this.conflict = false;
                this.setActive(this.addEntry(name));
                lastSnapshot = null;
                this.saveNow();
            } else {
                this.conflict = false;
                lastSnapshot = null;
                this.saveNow();
            }
        },

        createSchematic(name) {
            this.saveNow();
            this.conflict = false;
            this.setActive(this.addEntry(name || 'Untitled'));
            // clearGraphData keeps history on purpose (Clear graph is
            // undoable); a new schematic must not undo into the old one.
            engine.clearGraphData();
            engine.resetHistory();
            lastSnapshot = null;
            this.saveNow();
        },

        switchTo(id) {
            if (id === this.activeId) return;
            let data;
            try {
                data = loadStoredGraph(id);
            } catch (err) {
                console.error('Failed to load schematic', err);
            }
            if (!data) {
                this.notify('Could not open this schematic: saved data is missing or corrupt.', 'error');
                return;
            }
            this.saveNow();
            try {
                engine.replaceGraphData(data);
            } catch (err) {
                console.error('Failed to load schematic', err);
                this.notify('Could not open this schematic: saved data is unreadable.', 'error');
                return;
            }
            this.conflict = false;
            this.setActive(id);
            lastSnapshot = engine.serializeSnapshot();
        },

        rename(id, name) {
            const trimmed = (name || '').trim();
            if (!trimmed) return;
            this.upsertEntry({ id, name: trimmed });
        },

        remove(id) {
            this.saveNow();
            const { list } = readIndex();
            this.list = list.filter(s => s.id !== id);
            const wasActive = id === this.activeId;
            if (wasActive) this.activeId = null;
            this.writeIndex();
            safeRemove(window.localStorage, dataKey(id));

            if (!wasActive) return;
            const next = this.sorted[0];
            if (next) {
                const data = (() => {
                    try {
                        return loadStoredGraph(next.id);
                    } catch (_e) {
                        return null;
                    }
                })();
                if (data) {
                    try {
                        engine.replaceGraphData(data);
                        this.conflict = false;
                        this.setActive(next.id);
                        lastSnapshot = engine.serializeSnapshot();
                        return;
                    } catch (err) {
                        console.error('Failed to load schematic', err);
                    }
                }
            }
            this.createSchematic('Untitled');
        },
    },
});
