const EARTH_RADIUS_METERS = 6371000

/**
 * Hitung jarak antara dua koordinat GPS menggunakan rumus Haversine (dalam meter).
 */
export function haversineDistance(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a))
}

/**
 * Format durasi (detik) menjadi HH:MM:SS.
 */
export function formatDuration(totalSeconds) {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = Math.floor(totalSeconds % 60)
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':')
}

/**
 * Format pace (menit/km) dari jarak (meter) dan durasi (detik).
 */
export function formatPace(distanceMeters, durationSeconds) {
  if (distanceMeters < 10 || durationSeconds <= 0) return '--:--'
  const paceSecondsPerKm = durationSeconds / (distanceMeters / 1000)
  const mins = Math.floor(paceSecondsPerKm / 60)
  const secs = Math.floor(paceSecondsPerKm % 60)
  if (mins > 59) return '--:--'
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/**
 * Generate isi file GPX dari daftar titik koordinat.
 */
export function generateGPX(activity, points) {
  const trkpts = points
    .map(
      (p) =>
        `      <trkpt lat="${p.lat}" lon="${p.lng}">` +
        (p.altitude != null ? `<ele>${p.altitude}</ele>` : '') +
        `<time>${new Date(p.timestamp).toISOString()}</time></trkpt>`
    )
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RunTrack Offline">
  <trk>
    <name>${activity.title || 'Lari'}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`
}
