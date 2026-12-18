// Every Web Storage key the app uses, in one place. Changing a value here
// orphans what users already have saved under the old key.

// localStorage
export const SCHEMATIC_INDEX_KEY = 'satisgraphtory.schematics'; // JSON [{ id, name, updatedAt }]
export const SCHEMATIC_DATA_PREFIX = 'satisgraphtory.schematic.'; // + id: compressed graph
export const LAST_SCHEMATIC_KEY = 'satisgraphtory.lastSchematic'; // last opened id (any tab)
export const NIGHT_MODE_KEY = 'satisgraphtory.nightMode'; // 'dark' | 'light'
export const LEGACY_NIGHT_MODE_KEY = 'nightMode'; // pre-namespacing, migrated on read
export const HELP_DONT_SHOW_KEY = 'dontShowAgainv2'; // '1' | '0'

// sessionStorage
export const ACTIVE_SCHEMATIC_KEY = 'satisgraphtory.activeSchematic'; // id open in this tab

export const schematicDataKey = (id) => SCHEMATIC_DATA_PREFIX + id;
