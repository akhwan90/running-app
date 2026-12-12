<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import L from 'leaflet'

const props = defineProps({
  points: {
    type: Array,
    default: () => [],
  },
  fitRoute: {
    type: Boolean,
    default: false,
  },
})

const mapContainer = ref(null)
let map = null
let polyline = null
let marker = null

function renderRoute(newPoints) {
  if (!map || !polyline) return
  if (!newPoints || newPoints.length === 0) {
    polyline.setLatLngs([])
    return
  }

  const latLngs = newPoints.map((p) => [p.lat, p.lng])
  polyline.setLatLngs(latLngs)

  const last = latLngs[latLngs.length - 1]
  if (!marker) {
    marker = L.circleMarker(last, {
      radius: 8,
      fillColor: '#fc4c02',
      color: '#ffffff',
      weight: 3,
      fillOpacity: 1,
    }).addTo(map)
  } else {
    marker.setLatLng(last)
  }

  if (props.fitRoute) {
    map.fitBounds(polyline.getBounds(), { padding: [24, 24] })
  } else {
    map.setView(last, map.getZoom())
  }
}

onMounted(() => {
  map = L.map(mapContainer.value, {
    zoomControl: false,
  }).setView([-6.2, 106.816666], 15)

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap',
    maxZoom: 19,
  }).addTo(map)

  polyline = L.polyline([], { color: '#fc4c02', weight: 5 }).addTo(map)
  if (props.points.length > 0) {
    renderRoute(props.points)
  } else if (!props.fitRoute && 'geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!map || props.points.length > 0) return
        const current = [pos.coords.latitude, pos.coords.longitude]
        map.setView(current, 15)
        if (!marker) {
          marker = L.circleMarker(current, {
            radius: 8,
            fillColor: '#fc4c02',
            color: '#ffffff',
            weight: 3,
            fillOpacity: 1,
          }).addTo(map)
        } else {
          marker.setLatLng(current)
        }
      },
      () => {
        // Fallback tetap menggunakan koordinat default [-6.2, 106.816666]
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    )
  }
})

watch(
  () => props.points,
  (newPoints) => {
    renderRoute(newPoints)
  },
  { deep: true }
)

onUnmounted(() => {
  if (map) {
    map.remove()
    map = null
  }
})
</script>

<template>
  <div ref="mapContainer" class="map-box"></div>
</template>

<style scoped>
.map-box {
  width: 100%;
  height: 280px;
  border-radius: 14px;
  overflow: hidden;
  background: #e5e7eb;
}
</style>
