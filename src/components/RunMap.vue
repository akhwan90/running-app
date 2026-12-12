<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import L from 'leaflet'

const props = defineProps({
  points: {
    type: Array,
    default: () => [],
  },
})

const mapContainer = ref(null)
let map = null
let polyline = null
let marker = null

onMounted(() => {
  map = L.map(mapContainer.value, {
    zoomControl: false,
  }).setView([-6.2, 106.816666], 15)

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap',
    maxZoom: 19,
  }).addTo(map)

  polyline = L.polyline([], { color: '#fc4c02', weight: 5 }).addTo(map)
})

watch(
  () => props.points,
  (newPoints) => {
    if (!map || !polyline || newPoints.length === 0) return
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
    map.setView(last, map.getZoom())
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
