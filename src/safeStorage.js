// Web Storage access that never throws: storage can be unavailable
// (locked-down / private browsing) or full. Reads return null on failure,
// writes return the error (null on success).

// Even reading window.localStorage can throw (e.g. a SecurityError when site
// data is blocked); a null storage makes the helpers below fail softly.
function getStorage(name) {
    try {
        return window[name] || null;
    } catch (_e) {
        return null;
    }
}

export const localStore = getStorage('localStorage');
export const sessionStore = getStorage('sessionStorage');

export function safeGet(storage, key) {
    try {
        return storage.getItem(key);
    } catch (_e) {
        return null;
    }
}

export function safeSet(storage, key, value) {
    try {
        storage.setItem(key, value);
        return null;
    } catch (e) {
        return e;
    }
}

export function safeRemove(storage, key) {
    try {
        storage.removeItem(key);
    } catch (_e) {
        // ignore
    }
}

// Reads `key`, falling back to the value stored under a legacy key, which is
// then moved to `key`.
export function safeGetMigrated(storage, key, legacyKey) {
    const value = safeGet(storage, key);
    if (value !== null) return value;
    const legacy = safeGet(storage, legacyKey);
    if (legacy === null) return null;
    if (!safeSet(storage, key, legacy)) safeRemove(storage, legacyKey);
    return legacy;
}
