// Protect same-origin legacy saves before the public beta starts. Never overwrite a backup.
export const RELEASE = '1.15.0-beta';
export const LEGACY_KEYS = Object.freeze(['deepcutsedh.livingcard.run','deepcutsedh.livingcard.meta']);
export const RELEASE_MARKER = 'deepcutsedh.livingcard.site-release';
export const BACKUP_SUFFIX = '.site-pre-115';
export function protectLegacySaves(storage) {
  if (storage.getItem(RELEASE_MARKER) === RELEASE) return { existing: false, alreadyProtected: true };
  const snapshots = LEGACY_KEYS.map(key => [key,storage.getItem(key)]).filter(([,raw]) => raw !== null);
  for (const [key,raw] of snapshots) {
    const backupKey = key + BACKUP_SUFFIX;
    if (storage.getItem(backupKey) === null) {
      storage.setItem(backupKey, raw);
      if (storage.getItem(backupKey) !== raw) throw new Error('Save backup could not be verified');
    }
  }
  try { storage.setItem(RELEASE_MARKER, RELEASE); }
  catch (err) { if (snapshots.length) throw err; }
  return { existing: snapshots.length > 0, alreadyProtected: false };
}
