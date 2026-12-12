import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { db } from '../db'
import { haversineDistance, generateGPX } from '../utils/geo'

export const useRunStore = defineStore('run', () => {
  const isTracking = ref(false)
  const isPaused = ref(false)
  const currentActivityId = ref(null)
  const points = ref([])
  const distanceMeters = ref(0)
  const durationSeconds = ref(0)
  const elevationGainMeters = ref(0)
  const gpsError = ref(null)
  const isOnline = ref(navigator.onLine)
  const activities = ref([])

  let watchId = null
  let timerId = null
  let wakeLock = null
  let lastValidAltitude = null
  let accumulatedDurationMs = 0
  let lastResumeAt = null

  const pendingSyncCount = computed(
    () => activities.value.filter((a) => a.syncStatus === 'pending').length
  )

  function initNetworkListeners() {
    window.addEventListener('online', () => {
      isOnline.value = true
      syncPendingActivities()
    })
    window.addEventListener('offline', () => {
      isOnline.value = false
    })
  }

  async function loadActivities() {
    activities.value = await db.activities
      .where('status')
      .equals('completed')
      .reverse()
      .sortBy('startedAt')
  }

  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator && (!wakeLock || wakeLock.released)) {
        wakeLock = await navigator.wakeLock.request('screen')
        wakeLock.addEventListener('release', () => {
          wakeLock = null
        })
      }
    } catch {
      // Abaikan jika browser menolak wake lock
    }
  }

  function releaseWakeLock() {
    if (wakeLock) {
      wakeLock.release().catch(() => {})
      wakeLock = null
    }
  }

  function syncDuration() {
    const activeMs = !isPaused.value && lastResumeAt !== null ? Date.now() - lastResumeAt : 0
    durationSeconds.value = Math.floor((accumulatedDurationMs + activeMs) / 1000)
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible' && isTracking.value) {
      syncDuration()
      if (!isPaused.value) {
        requestWakeLock()
      }
    }
  }

  function startTimer() {
    if (timerId) clearInterval(timerId)
    timerId = setInterval(() => {
      if (!isPaused.value) {
        syncDuration()
      }
    }, 1000)
  }

  function startGpsWatch() {
    if (!('geolocation' in navigator)) {
      gpsError.value = 'Browser tidak mendukung Geolocation.'
      return
    }
    gpsError.value = null
    watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        if (isPaused.value || !currentActivityId.value) return
        const { latitude, longitude, altitude, accuracy } = pos.coords
        // Filter titik dengan akurasi buruk (> 30m)
        if (accuracy && accuracy > 30) return

        const point = {
          activityId: currentActivityId.value,
          lat: latitude,
          lng: longitude,
          altitude: altitude ?? null,
          accuracy: accuracy ?? null,
          timestamp: pos.timestamp || Date.now(),
        }

        const prev = points.value[points.value.length - 1]
        if (prev) {
          const delta = haversineDistance(prev.lat, prev.lng, point.lat, point.lng)
          if (delta < 2) return // Abaikan jitter < 2 meter

          const timeDeltaSec = (point.timestamp - prev.timestamp) / 1000
          if (timeDeltaSec > 0 && delta / timeDeltaSec > 15) {
            return // Abaikan lonjakan GPS tidak wajar (> 15 m/s / 54 km/jam)
          }
          if (timeDeltaSec <= 0 && delta > 50) return

          distanceMeters.value += delta
        }

        if (altitude != null) {
          if (lastValidAltitude !== null) {
            const deltaAlt = altitude - lastValidAltitude
            if (deltaAlt > 3) {
              elevationGainMeters.value += deltaAlt
              lastValidAltitude = altitude
            } else if (deltaAlt < -3) {
              lastValidAltitude = altitude
            }
          } else {
            lastValidAltitude = altitude
          }
        }

        points.value.push(point)
        await db.trackPoints.add(point)
      },
      (err) => {
        gpsError.value = err.message
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 10000,
      }
    )
  }

  async function startRun() {
    const startedAt = Date.now()
    const id = await db.activities.add({
      title: `Lari ${new Date(startedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })}`,
      status: 'recording',
      syncStatus: 'pending',
      startedAt,
      endedAt: null,
      distanceMeters: 0,
      durationSeconds: 0,
    })

    currentActivityId.value = id
    points.value = []
    distanceMeters.value = 0
    durationSeconds.value = 0
    elevationGainMeters.value = 0
    lastValidAltitude = null
    accumulatedDurationMs = 0
    lastResumeAt = startedAt
    isTracking.value = true
    isPaused.value = false

    document.addEventListener('visibilitychange', handleVisibilityChange)
    await requestWakeLock()
    startTimer()
    startGpsWatch()
  }

  function pauseRun() {
    if (isPaused.value) return
    if (lastResumeAt !== null) {
      accumulatedDurationMs += Date.now() - lastResumeAt
      lastResumeAt = null
    }
    isPaused.value = true
    syncDuration()
  }

  function resumeRun() {
    if (!isPaused.value) return
    lastResumeAt = Date.now()
    isPaused.value = false
    syncDuration()
    requestWakeLock()
  }

  async function finishRun() {
    syncDuration()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId)
      watchId = null
    }
    if (timerId) {
      clearInterval(timerId)
      timerId = null
    }
    releaseWakeLock()

    if (currentActivityId.value) {
      await db.activities.update(currentActivityId.value, {
        status: 'completed',
        endedAt: Date.now(),
        distanceMeters: Math.round(distanceMeters.value),
        durationSeconds: durationSeconds.value,
        elevationGainMeters: Math.round(elevationGainMeters.value),
        syncStatus: isOnline.value ? 'synced' : 'pending',
      })
    }

    isTracking.value = false
    isPaused.value = false
    currentActivityId.value = null
    accumulatedDurationMs = 0
    lastResumeAt = null
    await loadActivities()
  }

  async function syncPendingActivities() {
    if (!isOnline.value) return
    const pending = await db.activities.where('syncStatus').equals('pending').toArray()
    for (const act of pending) {
      if (act.status !== 'completed') continue
      // Simulasi kirim ke API backend; ganti dengan fetch('/api/activities', ...)
      await db.activities.update(act.id, { syncStatus: 'synced' })
    }
    await loadActivities()
  }

  async function deleteActivity(id) {
    await db.trackPoints.where('activityId').equals(id).delete()
    await db.activities.delete(id)
    await loadActivities()
  }

  async function updateActivityTitle(id, newTitle) {
    const trimmed = newTitle.trim()
    if (!trimmed) return
    await db.activities.update(id, { title: trimmed })
    await loadActivities()
  }

  async function getActivityPoints(activityId) {
    return await db.trackPoints.where('activityId').equals(activityId).sortBy('timestamp')
  }

  async function exportActivityGPX(activity) {
    const pts = await getActivityPoints(activity.id)
    const gpxContent = generateGPX(activity, pts)
    const blob = new Blob([gpxContent], { type: 'application/gpx+xml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `run-${activity.id}.gpx`
    a.click()
    URL.revokeObjectURL(url)
  }

  return {
    isTracking,
    isPaused,
    points,
    distanceMeters,
    durationSeconds,
    elevationGainMeters,
    gpsError,
    isOnline,
    activities,
    pendingSyncCount,
    initNetworkListeners,
    loadActivities,
    startRun,
    pauseRun,
    resumeRun,
    finishRun,
    syncPendingActivities,
    deleteActivity,
    updateActivityTitle,
    getActivityPoints,
    exportActivityGPX,
  }
})
