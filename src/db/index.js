import Dexie from 'dexie'

export const db = new Dexie('RunTrackOfflineDB')

db.version(1).stores({
  activities: '++id, status, syncStatus, startedAt',
  trackPoints: '++id, activityId, timestamp',
})
