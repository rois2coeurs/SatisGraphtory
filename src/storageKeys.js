// Every Web Storage key the app uses, in one place. Changing a value here
// orphans what users already have saved under the old key.

// localStorage
export const SCHEMATIC_INDEX_KEY = 'satisgraphtory.schematics'; // JSON [{ id, name, updatedAt }]
export const SCHEMATIC_DATA_PREFIX = 'satisgraphtory.schematic.'; // + id: compressed graph
export const LAST_SCHEMATIC_KEY = 'satisgraphtory.lastSchematic'; // last opened id (any tab)
export const NIGHT_MODE_KEY = 'satisgraphtory.nightMode'; // 'dark' | 'light'
export const LEGACY_NIGHT_MODE_KEY = 'nightMode'; // pre-namespacing, migrated on read
export const INSPECTOR_OPEN_KEY = 'satisgraphtory.inspectorOpen'; // '1' | '0' (desktop inspector shown)
export const QUICK_START_SEEN_KEY = 'satisgraphtory.quickStartSeen'; // '1' once shown
// Old auto-opening help dialog's "don't show again" flag ('1' | '0'). Any
// value means the user has visited before; migrated to QUICK_START_SEEN_KEY.
export const LEGACY_HELP_DONT_SHOW_KEY = 'dontShowAgainv2';

// sessionStorage
export const ACTIVE_SCHEMATIC_KEY = 'satisgraphtory.activeSchematic'; // id open in this tab

export const schematicDataKey = (id) => SCHEMATIC_DATA_PREFIX + id;

// localStorage, canvas legend card (CanvasLegend.vue)
export const LEGEND_COLLAPSED_KEY = 'satisgraphtory.legendCollapsed'; // '1' | '0'
