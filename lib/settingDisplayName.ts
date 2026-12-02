// Graph's generic name for many root Settings Catalog group collections (#1270). The backend gives such a collection a
// readable `settingDisplayName` (IntuneAssistant/Helpers/SettingGroupCollectionName.cs); this lets a page treat an uploaded
// file that still carries the generic name as "no name", so the tenant's readable name is shown instead.

export const GENERIC_GROUP_COLLECTION_NAME = 'Top Level Setting Group Collection';

/** Whether `name` is the generic root collection name (trimmed, case-insensitive). */
export function isGenericGroupCollectionName(name: string | null | undefined): boolean {
    return typeof name === 'string' && name.trim().toLowerCase() === GENERIC_GROUP_COLLECTION_NAME.toLowerCase();
}
