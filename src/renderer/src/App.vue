<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

const isExclusiveWindow = new URLSearchParams(window.location.search).get('mode') === 'exclusive'
const displays = ref<DisplayInfo[]>([])
const selectedDisplayId = ref<number | null>(null)
const exclusiveDisplayId = ref<number | null>(null)
const isLoading = ref(false)
const errorMessage = ref('')
let removeExclusiveStateListener: (() => void) | undefined

const selectedDisplay = computed(() =>
  displays.value.find((display) => display.id === selectedDisplayId.value)
)
const exclusiveDisplay = computed(() =>
  displays.value.find((display) => display.id === exclusiveDisplayId.value)
)

async function loadDisplays(): Promise<void> {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const [nextDisplays, exclusiveState] = await Promise.all([
      window.electron.listDisplays(),
      window.electron.getExclusiveState()
    ])
    displays.value = nextDisplays
    exclusiveDisplayId.value = exclusiveState.displayId

    if (!displays.value.some((display) => display.id === selectedDisplayId.value)) {
      selectedDisplayId.value = exclusiveState.displayId ?? displays.value[0]?.id ?? null
    }
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '加载显示器失败。'
  } finally {
    isLoading.value = false
  }
}

async function startExclusive(): Promise<void> {
  if (selectedDisplayId.value === null) {
    return
  }

  errorMessage.value = ''

  try {
    const exclusiveState = await window.electron.startExclusive(selectedDisplayId.value)
    exclusiveDisplayId.value = exclusiveState.displayId
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '进入独占失败。'
  }
}

async function stopExclusive(): Promise<void> {
  errorMessage.value = ''

  try {
    const exclusiveState = await window.electron.stopExclusive()
    exclusiveDisplayId.value = exclusiveState.displayId
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '退出独占失败。'
  }
}

function displaySummary(display: DisplayInfo): string {
  const { x, y, width, height } = display.bounds
  return `${width} x ${height} @ ${x}, ${y} / ${display.scaleFactor}x`
}

if (!isExclusiveWindow) {
  onMounted(() => {
    removeExclusiveStateListener = window.electron.onExclusiveStateChanged((state) => {
      exclusiveDisplayId.value = state.displayId
    })
    loadDisplays()
  })

  onUnmounted(() => {
    removeExclusiveStateListener?.()
  })
}
</script>

<template>
  <main v-if="!isExclusiveWindow" class="control-shell">
    <header class="app-header">
      <div>
        <h1>JSR Screen</h1>
        <p>检测到 {{ displays.length }} 个显示器</p>
      </div>
      <button class="secondary-button" type="button" :disabled="isLoading" @click="loadDisplays">
        刷新
      </button>
    </header>

    <section class="display-panel" aria-label="显示器列表">
      <label
        v-for="display in displays"
        :key="display.id"
        class="display-option"
        :class="{ selected: display.id === selectedDisplayId }"
      >
        <input v-model="selectedDisplayId" type="radio" name="display" :value="display.id" />
        <span class="display-name">
          {{ display.label }}
          <span v-if="display.isPrimary" class="tag">主显示器</span>
          <span v-if="display.id === exclusiveDisplayId" class="tag active-tag">当前独占</span>
        </span>
        <span class="display-meta">{{ displaySummary(display) }}</span>
      </label>

      <div v-if="!isLoading && displays.length === 0" class="empty-state">未检测到显示器。</div>
    </section>

    <footer class="action-bar">
      <div class="selection-summary">
        <span>{{ exclusiveDisplay ? '当前独占' : '目标显示器' }}</span>
        <strong>{{ exclusiveDisplay?.label ?? selectedDisplay?.label ?? '未选择' }}</strong>
      </div>
      <div class="action-buttons">
        <button
          class="primary-button"
          type="button"
          :disabled="selectedDisplayId === null"
          @click="startExclusive"
        >
          {{ exclusiveDisplayId === selectedDisplayId ? '重新进入独占' : '进入独占' }}
        </button>
        <button
          v-if="exclusiveDisplayId !== null"
          class="danger-button"
          type="button"
          @click="stopExclusive"
        >
          退出独占
        </button>
      </div>
    </footer>

    <p v-if="errorMessage" class="error-message">{{ errorMessage }}</p>
  </main>

  <main v-else class="exclusive-screen" aria-label="独占屏幕"></main>
</template>
