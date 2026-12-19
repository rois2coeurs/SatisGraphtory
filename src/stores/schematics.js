import { markRaw } from 'vue';
import { defineStore } from 'pinia';
import { loadDefaultGraph } from '../data/defaultGraph';
import { decodeDocument, encodeDocument, makeDocument } from '../graph/codec';
import { documentKey } from '../graph/snapshot';
import { createSchematicStorage } from './schematicStorage';

// Autosave + multiple schematic management, persisted in localStorage.
//
// Persistence goes through a storage adapter (schematicStorage.js).
// Layout (keys in storageKeys.js):
//   SCHEMATIC_INDEX_KEY          JSON index: [{ id, name, updatedAt }]
//   schematicDataKey(id)         compressed graph (same format as share links)
//   LAST_SCHEMATIC_KEY           id of the last schematic opened (any tab)
//   ACTIVE_SCHEMATIC_KEY         (sessionStorage) id open in *this* tab
//
// Multi-tab: every tab works on its own schematic id (kept in sessionStorage,
// so a reload reopens the same one). Saves are last-writer-wins per
// schematic. When another tab writes the schematic this tab has open, the
// `storage` event fires here: if this tab has no unsaved changes it silently
// reloads the newer version; otherwise autosave is paused and the user picks
// "load theirs", "overwrite" or "save mine as a copy".


function isQuotaError(e) {
    return !!e && (
        e.name === 'QuotaExceededError'
        || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'
        || e.code === 22
        || e.code === 1014
    );
}

function readIndex(storage) {
    const raw = storage.readIndex();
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

// "2 nodes skipped" style summary of a load's skipped parts (see
// graph/snapshot.js fromDocument).
function skippedSummary(problems) {
    const nodes = problems.filter(p => p.startsWith('node ')).length;
    const other = problems.length - nodes;
    const parts = [];
    if (nodes) parts.push(`${nodes} node${nodes === 1 ? '' : 's'} skipped`);
    if (other) parts.push(`${other} link problem${other === 1 ? '' : 's'}`);
    return parts.join(', ');
}

function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadStoredGraph(storage, id) {
    const raw = storage.readData(id);
    if (!raw) return null;
    const data = decodeDocument(raw);
    if (!data || !data.graphData) throw new Error('missing graph data');
    return data;
}

// Defines the schematics store on top of a storage adapter (in-memory
// storages can be injected for tests). The non-reactive runtime state lives
// in this closure, owned by the store definition and kept out of Pinia (the
// engine holds d3 objects).
export function createSchematicsStore(storage = createSchematicStorage(), storeId = 'schematics') {
    let engine = null;
    // Snapshot key (see graph/snapshot.js) of the graph as last saved.
    let lastSavedKey = null;
    let unsubscribeChange = null;
    let unsubscribeNotice = null;
    let saveErrorShown = false;
    // False when the startup graph was restored from storage as-is (nothing to save).
    let initialSaveNeeded = true;
    // True when the startup graph came from a share link.
    let startedFromShareLink = false;
    // Listeners currently installed, kept so they are added once and can be
    // removed (see attach / detach).
    let unsubscribeStorage = null;
    let pageListeners = null;

    return defineStore(storeId, {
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
            // Shows `text` in the shared snackbar. `action` ({ text, onClick })
            // adds a button, e.g. Undo; clicking it closes the snackbar.
            notify(text, color = 'info', action = null) {
                this.message = { text, color, action: action ? markRaw(action) : null, key: Date.now() };
            },

            refreshList() {
                const { list, corrupt } = readIndex(storage);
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
                const err = storage.writeIndex(JSON.stringify(this.list));
                if (err) this.reportSaveError(err);
                return !err;
            },

            upsertEntry(entry) {
                const { list } = readIndex(storage);
                const idx = list.findIndex(s => s.id === entry.id);
                if (idx === -1) list.push(entry);
                else list[idx] = { ...list[idx], ...entry };
                this.list = list;
                return this.writeIndex();
            },

            setActive(id) {
                this.activeId = id;
                storage.setActiveId(id);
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
            // `shared` is loadSharedGraphFromHash()'s result.
            resolveStartupGraph(shared) {
                this.refreshList();
                if (!unsubscribeStorage) {
                    unsubscribeStorage = storage.subscribe((change) => this.onStorage(change));
                }

                if (shared && shared.error) {
                    this.notify('Could not open the share link: it is incomplete or corrupt.', 'error');
                }
                if (shared && shared.data) {
                    this.setActive(this.addEntry('Shared schematic'));
                    lastSavedKey = null;
                    startedFromShareLink = true;
                    return shared.data;
                }

                const candidates = [
                    storage.sessionActiveId(),
                    storage.lastActiveId(),
                    ...this.sorted.map(s => s.id),
                ];
                const id = candidates.find(c => c && this.list.some(s => s.id === c));
                if (id) {
                    try {
                        const data = loadStoredGraph(storage, id);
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
                // the engine debounces edits and hands over a snapshot
                if (unsubscribeChange) unsubscribeChange();
                unsubscribeChange = engine.on('change', (snapshot) => this.saveNow(snapshot));
                // messages from the canvas (e.g. why a link was refused)
                if (unsubscribeNotice) unsubscribeNotice();
                unsubscribeNotice = engine.on('notice', ({ text, color }) => this.notify(text, color));
                if (engine.loadError) {
                    // Stored data inflated but could not be (fully) rebuilt into
                    // a graph: keep it untouched and continue in a fresh
                    // schematic, holding what could be read if anything.
                    const name = this.active ? this.active.name : 'schematic';
                    const skipped = engine.loadError.partial
                        ? skippedSummary(engine.loadError.problems) : null;
                    if (skipped && startedFromShareLink) {
                        // the share link has no stored copy to protect
                        this.notify(`Part of the share link could not be opened (${skipped}). Opened the rest.`, 'warning');
                    } else {
                        if (skipped) {
                            this.notify(`Part of "${name}" could not be restored (${skipped}). Opened the rest in a new schematic; the saved data is left untouched.`, 'warning');
                        } else {
                            this.notify(startedFromShareLink
                                ? 'Could not open the share link (unreadable data). Started a new schematic.'
                                : `Could not restore "${name}" (unreadable data). Started a new schematic.`, 'warning');
                        }
                        this.setActive(this.addEntry(skipped ? `${name} (recovered)` : 'Untitled'));
                    }
                    initialSaveNeeded = true;
                }
                if (initialSaveNeeded) this.saveNow();
                else lastSavedKey = engine.snapshot().key;

                this.removePageListeners();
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
                if (!pageListeners) return;
                window.removeEventListener('pagehide', pageListeners.pagehide);
                document.removeEventListener('visibilitychange', pageListeners.visibilitychange);
                pageListeners = null;
            },

            // Stop autosaving and remove every window/document listener.
            detach() {
                this.removePageListeners();
                if (unsubscribeChange) {
                    unsubscribeChange();
                    unsubscribeChange = null;
                }
                if (unsubscribeNotice) {
                    unsubscribeNotice();
                    unsubscribeNotice = null;
                }
                if (unsubscribeStorage) {
                    unsubscribeStorage();
                    unsubscribeStorage = null;
                }
                engine = null;
            },

            // `snapshot` is passed by the engine's change notification;
            // otherwise the current graph is snapshotted.
            saveNow(snapshot = null) {
                if (!engine || !this.activeId || this.conflict) return;

                let encoded;
                try {
                    if (!snapshot) snapshot = engine.snapshot();
                    // The key ignores simulation drift of unfixed nodes, so an
                    // idle graph is not rewritten over and over.
                    if (snapshot.key === lastSavedKey) return;
                    encoded = encodeDocument(makeDocument(snapshot.compact));
                } catch (e) {
                    console.error('Failed to serialize graph for autosave', e);
                    return;
                }

                const err = storage.writeData(this.activeId, encoded);
                if (err) {
                    this.reportSaveError(err);
                    return;
                }
                lastSavedKey = snapshot.key;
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

            // Another tab wrote storage (see schematicStorage.subscribe).
            onStorage(change) {
                if (change.indexChanged) {
                    this.refreshList();
                }
                if (change.schematicId === this.activeId && change.newValue) {
                    if (this.conflict || !engine) return;
                    const { key } = engine.snapshot();
                    let theirKey = null;
                    try {
                        theirKey = documentKey(decodeDocument(change.newValue));
                    } catch (_e) {
                        // unreadable: treated as a different graph
                    }
                    if (theirKey === key) {
                        // same graph (up to simulation drift): nothing to do
                        lastSavedKey = key;
                    } else if (key !== lastSavedKey) {
                        this.conflict = true;
                    } else {
                        this.loadActiveFromStorage('Updated with changes made in another tab.');
                    }
                }
            },

            // Load schematic `id` from storage into the engine and make it the
            // open one. Returns null on success, otherwise why it failed:
            // 'missing' (no saved data), 'corrupt' (data can't be decoded) or
            // 'unreadable' (decoded but the graph can't be rebuilt). The current
            // graph is kept when the data is missing or corrupt.
            openSchematic(id) {
                let data;
                try {
                    data = loadStoredGraph(storage, id);
                } catch (err) {
                    console.error('Failed to load schematic', err);
                    return 'corrupt';
                }
                if (!data) return 'missing';
                let problems;
                try {
                    problems = engine.replaceGraphData(data);
                } catch (err) {
                    console.error('Failed to load schematic', err);
                    return 'unreadable';
                }
                this.conflict = false;
                if (problems.length) {
                    // Some nodes reference rows this version doesn't have:
                    // keep the stored data untouched, continue in a copy.
                    const entry = this.list.find(s => s.id === id);
                    const name = entry ? entry.name : 'schematic';
                    this.setActive(this.addEntry(`${name} (recovered)`));
                    lastSavedKey = null;
                    this.saveNow();
                    this.notify(`Part of "${name}" could not be restored (${skippedSummary(problems)}). Opened the rest as a copy; the saved data is left untouched.`, 'warning');
                    return null;
                }
                if (id !== this.activeId) this.setActive(id);
                lastSavedKey = engine.snapshot().key;
                return null;
            },

            loadActiveFromStorage(successMessage) {
                const error = this.openSchematic(this.activeId);
                if (error === 'missing') return false;
                if (error) {
                    this.notify('Could not load the schematic: saved data is corrupt.', 'error');
                    return false;
                }
                if (successMessage) this.notify(successMessage);
                return true;
            },

            resolveConflict(choice) {
                if (choice === 'reload') {
                    this.conflict = false;
                    this.loadActiveFromStorage();
                } else if (choice === 'copy') {
                    const name = (this.active ? this.active.name : 'Untitled') + ' (copy)';
                    this.conflict = false;
                    this.setActive(this.addEntry(name));
                    lastSavedKey = null;
                    this.saveNow();
                } else {
                    this.conflict = false;
                    lastSavedKey = null;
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
                lastSavedKey = null;
                this.saveNow();
            },

            switchTo(id) {
                if (id === this.activeId) return;
                this.saveNow();
                const error = this.openSchematic(id);
                if (error === 'unreadable') {
                    this.notify('Could not open this schematic: saved data is unreadable.', 'error');
                } else if (error) {
                    this.notify('Could not open this schematic: saved data is missing or corrupt.', 'error');
                }
            },

            rename(id, name) {
                const trimmed = (name || '').trim();
                if (!trimmed) return;
                this.upsertEntry({ id, name: trimmed });
            },

            remove(id) {
                this.saveNow();
                const { list } = readIndex(storage);
                this.list = list.filter(s => s.id !== id);
                const wasActive = id === this.activeId;
                if (wasActive) this.activeId = null;
                this.writeIndex();
                storage.removeData(id);

                if (!wasActive) return;
                const next = this.sorted[0];
                if (next && !this.openSchematic(next.id)) return;
                this.createSchematic('Untitled');
            },
        },
    });
}

export const useSchematicsStore = createSchematicsStore();
