<template>
  <div class="w-screen h-screen flex flex-col overflow-hidden select-none bg-base-300 text-base-content">
    <!-- Top bar -->
    <div
      class="h-12 px-3 flex items-center justify-between gap-3 bg-base-200/90 border-b border-base-content/10 shrink-0"
      data-tauri-drag-region
    >
      <div class="flex items-center gap-2.5 min-w-0">
        <img :src="iconLogo" alt="ICTC Photo" class="w-6 h-6 rounded-md shrink-0" draggable="false" />
        <span class="font-semibold text-sm shrink-0">ICTC Photo</span>
        <span class="text-base-content/40">·</span>
        <span class="text-sm text-base-content/80 truncate" :title="currentFilePath">
          {{ currentFileName }}
        </span>
        <span v-if="files.length > 0" class="badge badge-sm badge-ghost shrink-0">
          {{ currentIndex + 1 }} / {{ files.length }}
        </span>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <button class="btn btn-xs btn-ghost" title="Thu nhỏ (-)" @click="zoomOut">−</button>
        <button class="btn btn-xs btn-ghost min-w-12" title="Vừa khung hình (0)" @click="resetView">
          {{ Math.round(scale * 100) }}%
        </button>
        <button class="btn btn-xs btn-ghost" title="Phóng to (+)" @click="zoomIn">+</button>
        <button class="btn btn-xs btn-ghost" title="Xoay phải 90° (R)" @click="rotateRight">↻</button>

        <div class="divider divider-horizontal mx-0.5 h-5"></div>

        <button
          class="btn btn-xs"
          :class="isSlideshow ? 'btn-primary' : 'btn-ghost'"
          title="Trình chiếu Slideshow (Space)"
          @click="toggleSlideshow"
        >
          {{ isSlideshow ? '⏸ Dừng chiếu' : '▶ Trình chiếu' }}
        </button>

        <button
          class="btn btn-xs btn-ghost"
          :disabled="isSettingWallpaper || !currentFilePath"
          title="Đặt làm hình nền Windows"
          @click="applyDesktopWallpaper"
        >
          {{ isSettingWallpaper ? 'Đang đặt...' : '🖼 Đặt hình nền' }}
        </button>

        <button class="btn btn-xs btn-primary btn-outline" @click="openLibrary">
          Mở Thư viện
        </button>

        <div class="divider divider-horizontal mx-0.5 h-5"></div>

        <button class="btn btn-xs btn-ghost" title="Thu nhỏ cửa sổ" @click="minimizeWindow">─</button>
        <button class="btn btn-xs btn-ghost" title="Phóng to / Khôi phục" @click="toggleMaximize">☐</button>
        <button class="btn btn-xs btn-ghost hover:btn-error" title="Đóng (Esc)" @click="closeWindow">✕</button>
      </div>
    </div>

    <!-- Image Stage -->
    <div
      class="relative flex-1 flex items-center justify-center overflow-hidden bg-black/95"
      @wheel.prevent="handleWheel"
      @mousedown="startDrag"
      @mousemove="onDrag"
      @mouseup="endDrag"
      @mouseleave="endDrag"
      @dblclick="resetView"
    >
      <img
        v-if="currentSrc"
        :src="currentSrc"
        :alt="currentFileName"
        class="max-w-full max-h-full object-contain transition-transform duration-100 ease-out"
        :style="imageStyle"
        draggable="false"
      />
      <div v-else class="text-sm text-base-content/60">
        Không thể tải ảnh.
      </div>

      <!-- Prev / Next floating navigation -->
      <button
        v-if="files.length > 1"
        class="btn btn-circle btn-sm bg-base-100/70 hover:bg-base-100 border-0 absolute left-4 top-1/2 -translate-y-1/2"
        title="Ảnh trước (←)"
        @click.stop="prevImage"
      >
        ❮
      </button>
      <button
        v-if="files.length > 1"
        class="btn btn-circle btn-sm bg-base-100/70 hover:bg-base-100 border-0 absolute right-4 top-1/2 -translate-y-1/2"
        title="Ảnh tiếp theo (→)"
        @click.stop="nextImage"
      >
        ❯
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { getAssetSrc } from '@/common/utils';
import { setDesktopWallpaper } from '@/common/api';
import { useToast } from '@/common/toast';
import { useConfigStore } from '@/stores/configStore';
import iconLogo from '@/assets/images/icon.png';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const config = useConfigStore();
const appWindow = getCurrentWebviewWindow();

const files = ref<string[]>([]);
const currentIndex = ref(0);
const scale = ref(1);
const rotation = ref(0);
const translateX = ref(0);
const translateY = ref(0);
const isDragging = ref(false);
const dragStartX = ref(0);
const dragStartY = ref(0);
const isSlideshow = ref(false);
const isSettingWallpaper = ref(false);
let slideshowTimer: number | null = null;

const currentFilePath = computed(() => files.value[currentIndex.value] || '');
const currentFileName = computed(() => {
  const path = currentFilePath.value;
  if (!path) return '';
  return path.split(/[\\/]/).pop() || path;
});
const currentSrc = computed(() => (currentFilePath.value ? getAssetSrc(currentFilePath.value) : ''));

const imageStyle = computed(() => ({
  transform: `translate(${translateX.value}px, ${translateY.value}px) scale(${scale.value}) rotate(${rotation.value}deg)`,
  cursor: scale.value > 1 ? (isDragging.value ? 'grabbing' : 'grab') : 'default',
}));

function resetView() {
  scale.value = 1;
  rotation.value = 0;
  translateX.value = 0;
  translateY.value = 0;
}

function zoomIn() {
  scale.value = Math.min(8, Number((scale.value * 1.25).toFixed(2)));
}

function zoomOut() {
  scale.value = Math.max(0.2, Number((scale.value / 1.25).toFixed(2)));
  if (scale.value <= 1) {
    translateX.value = 0;
    translateY.value = 0;
  }
}

function rotateRight() {
  rotation.value = (rotation.value + 90) % 360;
}

function handleWheel(event: WheelEvent) {
  if (event.deltaY < 0) zoomIn();
  else zoomOut();
}

function startDrag(event: MouseEvent) {
  if (scale.value <= 1) return;
  isDragging.value = true;
  dragStartX.value = event.clientX - translateX.value;
  dragStartY.value = event.clientY - translateY.value;
}

function onDrag(event: MouseEvent) {
  if (!isDragging.value) return;
  translateX.value = event.clientX - dragStartX.value;
  translateY.value = event.clientY - dragStartY.value;
}

function endDrag() {
  isDragging.value = false;
}

function prevImage() {
  if (files.value.length <= 1) return;
  currentIndex.value = (currentIndex.value - 1 + files.value.length) % files.value.length;
  resetView();
}

function nextImage() {
  if (files.value.length <= 1) return;
  currentIndex.value = (currentIndex.value + 1) % files.value.length;
  resetView();
}

function stopSlideshow() {
  isSlideshow.value = false;
  if (slideshowTimer !== null) {
    window.clearInterval(slideshowTimer);
    slideshowTimer = null;
  }
}

function toggleSlideshow() {
  if (isSlideshow.value) {
    stopSlideshow();
    return;
  }
  if (files.value.length <= 1) return;
  isSlideshow.value = true;
  const intervalMs = Math.max(1, Number(config.settings.slideShowInterval || 3)) * 1000;
  slideshowTimer = window.setInterval(() => {
    nextImage();
  }, intervalMs);
}

async function applyDesktopWallpaper() {
  if (!currentFilePath.value || isSettingWallpaper.value) return;
  isSettingWallpaper.value = true;
  try {
    await setDesktopWallpaper(currentFilePath.value);
    toast.success('Đã đặt làm hình nền desktop');
  } catch (error) {
    console.error('Failed to set desktop wallpaper:', error);
    toast.error('Không thể đặt hình nền desktop');
  } finally {
    isSettingWallpaper.value = false;
  }
}

function openLibrary() {
  stopSlideshow();
  void router.replace('/');
}

function minimizeWindow() {
  void appWindow.minimize();
}

function toggleMaximize() {
  void appWindow.toggleMaximize();
}

function closeWindow() {
  stopSlideshow();
  void appWindow.close();
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'ArrowRight') {
    event.preventDefault();
    nextImage();
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    prevImage();
  } else if (event.key === ' ') {
    event.preventDefault();
    toggleSlideshow();
  } else if (event.key === '+' || event.key === '=') {
    event.preventDefault();
    zoomIn();
  } else if (event.key === '-') {
    event.preventDefault();
    zoomOut();
  } else if (event.key === '0') {
    event.preventDefault();
    resetView();
  } else if (event.key === 'r' || event.key === 'R') {
    event.preventDefault();
    rotateRight();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    if (isSlideshow.value) stopSlideshow();
    else closeWindow();
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleKeyDown);
  const path = String(route.query.path || '');
  if (!path) {
    void router.replace('/');
    return;
  }
  try {
    const result = await invoke<{ files: string[]; current_index: number }>('list_sibling_images', {
      filePath: path,
    });
    files.value = result.files.length > 0 ? result.files : [path];
    currentIndex.value = result.current_index || 0;
  } catch (error) {
    console.error('Failed to list sibling images:', error);
    files.value = [path];
    currentIndex.value = 0;
  }
});

onUnmounted(() => {
  stopSlideshow();
  window.removeEventListener('keydown', handleKeyDown);
});
</script>
