<script setup>
import { onMounted, ref } from 'vue'
import {
  Play,
  Pause,
  Square,
  Wifi,
  WifiOff,
  Download,
  Trash2,
  RefreshCw,
  ArrowLeft,
  Eye,
} from 'lucide-vue-next'
import { useRunStore } from './stores/runStore'
import { formatDuration, formatPace } from './utils/geo'
import RunMap from './components/RunMap.vue'

const store = useRunStore()
const activeTab = ref('record')
const selectedActivity = ref(null)
const selectedPoints = ref([])
const editingId = ref(null)
const editingTitle = ref('')

function startEditTitle(act) {
  editingId.value = act.id
  editingTitle.value = act.title
}

async function saveEditTitle(act) {
  if (editingId.value !== act.id) return
  const trimmed = editingTitle.value.trim()
  editingId.value = null
  if (!trimmed || trimmed === act.title) return
  await store.updateActivityTitle(act.id, trimmed)
  if (selectedActivity.value?.id === act.id) {
    selectedActivity.value = { ...selectedActivity.value, title: trimmed }
  }
}

function cancelEditTitle() {
  editingId.value = null
}

async function openActivityDetail(act) {
  selectedActivity.value = act
  selectedPoints.value = await store.getActivityPoints(act.id)
}

function closeActivityDetail() {
  selectedActivity.value = null
  selectedPoints.value = []
}

async function handleDeleteActivity(id) {
  await store.deleteActivity(id)
  if (selectedActivity.value?.id === id) {
    closeActivityDetail()
  }
}

onMounted(async () => {
  store.initNetworkListeners()
  await store.loadActivities()
})
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <span class="dot"></span>
        <h1>RunTrack</h1>
      </div>
      <div class="status-group">
        <button
          v-if="store.pendingSyncCount > 0 && store.isOnline"
          class="sync-btn"
          @click="store.syncPendingActivities"
        >
          <RefreshCw :size="14" />
          Sync ({{ store.pendingSyncCount }})
        </button>
        <span class="net-badge" :class="store.isOnline ? 'online' : 'offline'">
          <Wifi v-if="store.isOnline" :size="14" />
          <WifiOff v-else :size="14" />
          {{ store.isOnline ? 'Online' : 'Offline' }}
        </span>
      </div>
    </header>

    <nav class="tabs">
      <button :class="{ active: activeTab === 'record' }" @click="activeTab = 'record'">
        Rekam Lari
      </button>
      <button :class="{ active: activeTab === 'history' }" @click="activeTab = 'history'">
        Riwayat ({{ store.activities.length }})
      </button>
    </nav>

    <main v-if="activeTab === 'record'" class="panel">
      <RunMap :points="store.points" />

      <p v-if="store.gpsError" class="error-msg">GPS: {{ store.gpsError }}</p>

      <div class="metrics">
        <div class="metric">
          <span class="label">Jarak</span>
          <span class="value">{{ (store.distanceMeters / 1000).toFixed(2) }} <small>km</small></span>
        </div>
        <div class="metric">
          <span class="label">Durasi</span>
          <span class="value">{{ formatDuration(store.durationSeconds) }}</span>
        </div>
        <div class="metric">
          <span class="label">Pace</span>
          <span class="value">
            {{ formatPace(store.distanceMeters, store.durationSeconds) }}
            <small>/km</small>
          </span>
        </div>
        <div class="metric">
          <span class="label">Elevasi</span>
          <span class="value">{{ Math.round(store.elevationGainMeters) }} <small>m</small></span>
        </div>
      </div>

      <div class="controls">
        <button v-if="!store.isTracking" class="btn primary" @click="store.startRun">
          <Play :size="20" /> Mulai Lari
        </button>
        <template v-else>
          <button v-if="!store.isPaused" class="btn secondary" @click="store.pauseRun">
            <Pause :size="20" /> Jeda
          </button>
          <button v-else class="btn primary" @click="store.resumeRun">
            <Play :size="20" /> Lanjut
          </button>
          <button class="btn danger" @click="store.finishRun">
            <Square :size="20" /> Selesai
          </button>
        </template>
      </div>
    </main>

    <main v-else class="panel">
      <div v-if="selectedActivity" class="detail-view">
        <div class="detail-topbar">
          <button class="icon-btn" @click="closeActivityDetail">
            <ArrowLeft :size="15" /> Kembali
          </button>
          <span class="sync-tag" :class="selectedActivity.syncStatus">
            {{ selectedActivity.syncStatus === 'synced' ? 'Tersinkron' : 'Pending Sync' }}
          </span>
        </div>

        <div class="detail-header">
          <h2>{{ selectedActivity.title }}</h2>
          <small>{{ new Date(selectedActivity.startedAt).toLocaleString('id-ID') }}</small>
        </div>

        <RunMap :points="selectedPoints" :fit-route="true" />
        <p v-if="selectedPoints.length === 0" class="empty-route">
          Tidak ada titik rute GPS yang tersimpan untuk aktivitas ini.
        </p>

        <div class="metrics">
          <div class="metric">
            <span class="label">Jarak</span>
            <span class="value">
              {{ (selectedActivity.distanceMeters / 1000).toFixed(2) }} <small>km</small>
            </span>
          </div>
          <div class="metric">
            <span class="label">Durasi</span>
            <span class="value">{{ formatDuration(selectedActivity.durationSeconds) }}</span>
          </div>
          <div class="metric">
            <span class="label">Pace</span>
            <span class="value">
              {{ formatPace(selectedActivity.distanceMeters, selectedActivity.durationSeconds) }}
              <small>/km</small>
            </span>
          </div>
          <div class="metric">
            <span class="label">Elevasi</span>
            <span class="value">
              {{ Math.round(selectedActivity.elevationGainMeters || 0) }} <small>m</small>
            </span>
          </div>
        </div>

        <div class="card-actions">
          <button class="icon-btn" @click="store.exportActivityGPX(selectedActivity)">
            <Download :size="15" /> GPX
          </button>
          <button class="icon-btn danger-text" @click="handleDeleteActivity(selectedActivity.id)">
            <Trash2 :size="15" /> Hapus
          </button>
        </div>
      </div>

      <template v-else>
        <div v-if="store.activities.length === 0" class="empty">
          Belum ada aktivitas lari tersimpan.
        </div>
        <div v-for="act in store.activities" :key="act.id" class="card">
          <div class="card-head">
            <div>
              <input
                v-if="editingId === act.id"
                v-model="editingTitle"
                class="title-input"
                type="text"
                autofocus
                @keyup.enter="saveEditTitle(act)"
                @keyup.esc="cancelEditTitle"
                @blur="saveEditTitle(act)"
              />
              <h3
                v-else
                class="editable-title"
                title="Klik untuk ubah judul"
                @click="startEditTitle(act)"
              >
                {{ act.title }}
              </h3>
              <small>{{ new Date(act.startedAt).toLocaleString('id-ID') }}</small>
            </div>
            <span class="sync-tag" :class="act.syncStatus">
              {{ act.syncStatus === 'synced' ? 'Tersinkron' : 'Pending Sync' }}
            </span>
          </div>
          <div class="card-stats">
            <span>{{ (act.distanceMeters / 1000).toFixed(2) }} km</span>
            <span>{{ formatDuration(act.durationSeconds) }}</span>
            <span>{{ formatPace(act.distanceMeters, act.durationSeconds) }} /km</span>
            <span>↑ {{ act.elevationGainMeters || 0 }} m</span>
          </div>
          <div class="card-actions">
            <button class="icon-btn" @click="openActivityDetail(act)">
              <Eye :size="15" /> Detail
            </button>
            <button class="icon-btn" @click="store.exportActivityGPX(act)">
              <Download :size="15" /> GPX
            </button>
            <button class="icon-btn danger-text" @click="handleDeleteActivity(act.id)">
              <Trash2 :size="15" /> Hapus
            </button>
          </div>
        </div>
      </template>
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  max-width: 480px;
  margin: 0 auto;
  padding: 16px;
  font-family: system-ui, -apple-system, sans-serif;
  color: #111827;
}
.topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
}
.brand h1 {
  font-size: 1.25rem;
  margin: 0;
}
.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fc4c02;
}
.status-group {
  display: flex;
  gap: 8px;
  align-items: center;
}
.net-badge,
.sync-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.75rem;
  padding: 4px 10px;
  border-radius: 999px;
  font-weight: 600;
}
.net-badge.online {
  background: #dcfce7;
  color: #166534;
}
.net-badge.offline {
  background: #fee2e2;
  color: #991b1b;
}
.sync-btn {
  border: none;
  background: #ffedd5;
  color: #9a3412;
  cursor: pointer;
}
.tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 16px;
}
.tabs button {
  padding: 10px;
  border: 1px solid #e5e7eb;
  background: #f9fafb;
  color: #374151;
  border-radius: 10px;
  font-weight: 600;
  cursor: pointer;
}
.tabs button.active {
  background: #fc4c02;
  color: #fff;
  border-color: #fc4c02;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin: 16px 0;
  text-align: center;
}
.metric {
  background: #f9fafb;
  padding: 12px 8px;
  border-radius: 12px;
  border: 1px solid #e5e7eb;
}
.metric .label {
  display: block;
  font-size: 0.75rem;
  color: #6b7280;
}
.metric .value {
  font-size: 1.2rem;
  font-weight: 700;
}
.controls {
  display: flex;
  gap: 10px;
}
.btn {
  flex: 1;
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 14px;
  border: none;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
}
.btn.primary {
  background: #fc4c02;
  color: #fff;
}
.btn.secondary {
  background: #1f2937;
  color: #fff;
}
.btn.danger {
  background: #dc2626;
  color: #fff;
}
.error-msg {
  color: #dc2626;
  font-size: 0.85rem;
  margin-top: 8px;
}
.empty {
  text-align: center;
  color: #6b7280;
  padding: 40px 0;
}
.card {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 14px;
  margin-bottom: 12px;
  background: #fff;
}
.card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.card-head h3 {
  margin: 0 0 2px;
  font-size: 1rem;
}
.card-head small {
  color: #6b7280;
}
.sync-tag {
  font-size: 0.7rem;
  padding: 3px 8px;
  border-radius: 999px;
  font-weight: 600;
}
.sync-tag.synced {
  background: #dcfce7;
  color: #166534;
}
.sync-tag.pending {
  background: #fef3c7;
  color: #92400e;
}
.card-stats {
  display: flex;
  gap: 16px;
  margin: 12px 0;
  font-weight: 600;
}
.card-actions {
  display: flex;
  gap: 10px;
}
.icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  border: 1px solid #e5e7eb;
  background: #f9fafb;
  color: #374151;
  border-radius: 8px;
  font-size: 0.8rem;
  cursor: pointer;
}
.danger-text {
  color: #dc2626;
}
.detail-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.detail-header {
  margin-bottom: 12px;
}
.detail-header h2 {
  margin: 0 0 4px;
  font-size: 1.15rem;
}
.detail-header small {
  color: #6b7280;
}
.empty-route {
  margin: 8px 0 0;
  font-size: 0.85rem;
  color: #6b7280;
  text-align: center;
}
.editable-title {
  cursor: pointer;
}
.editable-title:hover {
  color: #fc4c02;
}
.title-input {
  font-size: 1rem;
  font-weight: 700;
  padding: 2px 6px;
  border: 1px solid #fc4c02;
  border-radius: 6px;
  outline: none;
  color: #111827;
  background: #fff;
  width: 100%;
  box-sizing: border-box;
}
</style>
