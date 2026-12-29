<template>
  <div class="w-screen h-screen flex flex-col overflow-hidden select-none bg-base-300 text-base-content">
    <!-- Top bar -->
    <div
      class="h-12 px-3 flex items-center justify-between gap-2 bg-base-200/95 border-b border-base-content/10 shrink-0"
      data-tauri-drag-region
    >
      <div class="flex items-center gap-2 min-w-0">
        <img :src="iconLogo" alt="ICTC Photo" class="w-6 h-6 rounded-md shrink-0" draggable="false" />
        <span class="font-semibold text-sm shrink-0">ICTC Photo</span>
        <span class="text-base-content/35">·</span>
        <span class="text-sm text-base-content/85 truncate" :title="currentFilePath">
          {{ currentFileName }}
        </span>
        <span v-if="files.length > 0" class="badge badge-sm badge-ghost shrink-0">
          {{ currentIndex + 1 }} / {{ files.length }}
        </span>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <!-- View controls -->
        <button class="btn btn-xs btn-ghost" title="Thu nhỏ (-)" @click="zoomOut">−</button>
        <button class="btn btn-xs btn-ghost min-w-11" title="Vừa khung hình (0)" @click="resetView">
          {{ Math.round(scale * 100) }}%
        </button>
        <button class="btn btn-xs btn-ghost" title="Phóng to (+)" @click="zoomIn">+</button>
        <button class="btn btn-xs btn-ghost" title="Xoay phải 90° (R)" @click="rotateRight">↻</button>

        <div class="divider divider-horizontal mx-0.5 h-4"></div>

        <!-- Smart AI & Quick Tools -->
        <button
          class="btn btn-xs"
          :class="activeTool === 'annotate' ? 'btn-primary' : 'btn-ghost'"
          title="Chú thích nhanh: vẽ mũi tên, khoanh vùng, làm mờ che thông tin (A)"
          @click="toggleTool('annotate')"
        >
          ✏ Chú thích
        </button>
        <button
          class="btn btn-xs"
          :class="activeTool === 'cutout' ? 'btn-primary' : 'btn-ghost'"
          title="Tách nền thông minh 1 chạm (PNG trong suốt)"
          @click="toggleTool('cutout')"
        >
          ✂ Tách nền
        </button>
        <button
          class="btn btn-xs"
          :class="activeTool === 'enhance' ? 'btn-primary' : 'btn-ghost'"
          title="Nâng nét & Cân bằng sáng ảnh mờ/thiếu sáng"
          @click="toggleTool('enhance')"
        >
          ✨ Nâng nét
        </button>
        <button
          class="btn btn-xs btn-ghost"
          :disabled="isOcrRunning || !currentFilePath"
          title="Quét & sao chép chữ Tiếng Việt từ ảnh (Offline OCR)"
          @click="runOcr"
        >
          <span v-if="isOcrRunning" class="loading loading-spinner loading-xs"></span>
          <span v-else>🔤 OCR chữ</span>
        </button>
        <button
          class="btn btn-xs btn-ghost"
          title="Sao chép ảnh dán sang Zalo/Word (Ctrl+C)"
          @click="copyCurrentToClipboard"
        >
          📋 Copy
        </button>
        <button
          class="btn btn-xs btn-ghost"
          title="Công cụ hàng loạt: Đóng dấu, Chuyển đổi, Ghép PDF, Album HTML"
          @click="showBatchTools = true"
        >
          📦 Hàng loạt
        </button>

        <div class="divider divider-horizontal mx-0.5 h-4"></div>

        <!-- Quick actions -->
        <button
          class="btn btn-xs"
          :class="isSlideshow ? 'btn-primary' : 'btn-ghost'"
          title="Trình chiếu Slideshow (Space)"
          @click="toggleSlideshow"
        >
          {{ isSlideshow ? '⏸' : '▶' }}
        </button>
        <button
          class="btn btn-xs btn-ghost"
          :disabled="isSettingWallpaper || !currentFilePath"
          title="Đặt làm hình nền Windows"
          @click="applyDesktopWallpaper"
        >
          🖼
        </button>
        <button
          class="btn btn-xs"
          :class="showInfoPanel ? 'btn-primary' : 'btn-ghost'"
          title="Thông tin EXIF ảnh (I)"
          @click="toggleInfoPanel"
        >
          ℹ
        </button>
        <button
          class="btn btn-xs btn-ghost hover:btn-error"
          title="Chuyển ảnh vào Thùng rác (Delete)"
          @click="trashCurrentFile"
        >
          🗑
        </button>
        <button class="btn btn-xs btn-primary btn-outline" @click="openLibrary">
          Thư viện
        </button>

        <div class="divider divider-horizontal mx-0.5 h-4"></div>

        <button class="btn btn-xs btn-ghost" title="Thu nhỏ cửa sổ" @click="minimizeWindow">─</button>
        <button class="btn btn-xs btn-ghost" title="Phóng to / Khôi phục" @click="toggleMaximize">☐</button>
        <button class="btn btn-xs btn-ghost hover:btn-error" title="Đóng (Esc)" @click="closeWindow">✕</button>
      </div>
    </div>

    <!-- Contextual Sub-Toolbar for Active Tool -->
    <div
      v-if="activeTool"
      class="px-4 py-2 bg-base-200/90 border-b border-base-content/10 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0"
    >
      <!-- Annotate toolbar -->
      <template v-if="activeTool === 'annotate'">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-semibold text-primary">Chú thích nhanh:</span>
          <button
            v-for="t in annotateTools"
            :key="t.id"
            class="btn btn-xs"
            :class="annotateMode === t.id ? 'btn-primary' : 'btn-ghost'"
            @click="annotateMode = t.id"
          >
            {{ t.label }}
          </button>
          <div class="flex items-center gap-1 ml-1">
            <button
              v-for="c in annotateColors"
              :key="c"
              class="w-4 h-4 rounded-full border-2 cursor-pointer"
              :class="annotateColor === c ? 'border-white scale-110' : 'border-transparent'"
              :style="{ backgroundColor: c }"
              @click="annotateColor = c"
            ></button>
          </div>
          <button class="btn btn-xs btn-ghost" :disabled="annotateHistory.length === 0" @click="undoAnnotation">↩ Hoàn tác</button>
          <button class="btn btn-xs btn-ghost" :disabled="annotateHistory.length === 0" @click="clearAnnotations">Xóa nét</button>
        </div>
        <div class="flex items-center gap-2">
          <button class="btn btn-xs btn-primary" @click="copyAnnotatedToClipboard">📋 Copy dán Zalo/Word</button>
          <button class="btn btn-xs btn-outline" @click="saveAnnotatedFile">💾 Lưu thành ảnh mới</button>
          <button class="btn btn-xs btn-ghost" @click="activeTool = null">Đóng</button>
        </div>
      </template>

      <!-- Cutout toolbar -->
      <template v-else-if="activeTool === 'cutout'">
        <div class="flex flex-wrap items-center gap-3">
          <span class="font-semibold text-primary">Tách nền 1 chạm:</span>
          <label class="flex items-center gap-2">
            <span>Độ nhạy nền: {{ cutoutTolerance }}</span>
            <input v-model.number="cutoutTolerance" type="range" min="12" max="90" step="2" class="range range-xs range-primary w-32" @change="runCutout" />
          </label>
          <label class="flex items-center gap-2">
            <span>Làm mịn viền: {{ cutoutFeather }}</span>
            <input v-model.number="cutoutFeather" type="range" min="2" max="32" step="2" class="range range-xs range-primary w-24" @change="runCutout" />
          </label>
          <button class="btn btn-xs btn-ghost" @click="runCutout">↻ Chạy lại</button>
        </div>
        <div class="flex items-center gap-2">
          <button class="btn btn-xs btn-primary" :disabled="!processedDataUrl" @click="copyProcessedToClipboard">📋 Copy PNG</button>
          <button class="btn btn-xs btn-outline" :disabled="!processedDataUrl" @click="saveProcessedFile('png', '_tachnen')">💾 Lưu PNG trong suốt</button>
          <button class="btn btn-xs btn-ghost" @click="closeTool">Đóng</button>
        </div>
      </template>

      <!-- Enhance toolbar -->
      <template v-else-if="activeTool === 'enhance'">
        <div class="flex flex-wrap items-center gap-3">
          <span class="font-semibold text-primary">Nâng nét &amp; Cứu sáng:</span>
          <label class="flex items-center gap-2">
            <span>Độ nét: {{ Math.round(enhanceSharpness * 100) }}%</span>
            <input v-model.number="enhanceSharpness" type="range" min="0" max="1" step="0.05" class="range range-xs range-primary w-28" @change="runEnhance" />
          </label>
          <label class="flex items-center gap-2">
            <span>Cân bằng sáng: {{ Math.round(enhanceLight * 100) }}%</span>
            <input v-model.number="enhanceLight" type="range" min="0" max="1" step="0.05" class="range range-xs range-primary w-28" @change="runEnhance" />
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input v-model="showBeforeCompare" type="checkbox" class="checkbox checkbox-xs checkbox-primary" />
            <span>Xem ảnh gốc (So sánh)</span>
          </label>
        </div>
        <div class="flex items-center gap-2">
          <button class="btn btn-xs btn-primary" :disabled="!processedDataUrl" @click="copyProcessedToClipboard">📋 Copy ảnh</button>
          <button class="btn btn-xs btn-outline" :disabled="!processedDataUrl" @click="saveProcessedFile('jpg', '_nangnet')">💾 Lưu ảnh mới</button>
          <button class="btn btn-xs btn-ghost" @click="closeTool">Đóng</button>
        </div>
      </template>
    </div>

    <!-- Main workspace: Stage + optional EXIF panel -->
    <div class="flex-1 flex min-h-0 overflow-hidden">
      <!-- Image Stage -->
      <div
        class="relative flex-1 flex items-center justify-center overflow-hidden"
        :class="activeTool === 'cutout' ? 'checkerboard-bg' : 'bg-black/95'"
        @wheel.prevent="handleWheel"
        @mousedown="startDrag"
        @mousemove="onDrag"
        @mouseup="endDrag"
        @mouseleave="endDrag"
        @dblclick="resetView"
      >
        <!-- Annotate interactive canvas -->
        <canvas
          v-if="activeTool === 'annotate'"
          ref="annotateCanvasRef"
          class="max-w-full max-h-full object-contain cursor-crosshair shadow-2xl"
          @mousedown.stop="startAnnotateDraw"
          @mousemove.stop="moveAnnotateDraw"
          @mouseup.stop="endAnnotateDraw"
          @mouseleave.stop="endAnnotateDraw"
        ></canvas>

        <!-- Cutout / Enhance preview -->
        <template v-else-if="(activeTool === 'cutout' || activeTool === 'enhance') && processedDataUrl">
          <img
            :src="showBeforeCompare && activeTool === 'enhance' ? currentSrc : processedDataUrl"
            :alt="currentFileName"
            class="max-w-full max-h-full object-contain transition-transform duration-100 ease-out"
            :style="imageStyle"
            draggable="false"
          />
          <div v-if="isToolProcessing" class="absolute inset-0 bg-black/40 flex items-center justify-center">
            <span class="loading loading-spinner loading-lg text-primary"></span>
          </div>
        </template>

        <!-- Default viewer image -->
        <img
          v-else-if="currentSrc"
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
          v-if="files.length > 1 && !activeTool"
          class="btn btn-circle btn-sm bg-base-100/75 hover:bg-base-100 border-0 absolute left-4 top-1/2 -translate-y-1/2"
          title="Ảnh trước (←)"
          @click.stop="prevImage"
        >
          ❮
        </button>
        <button
          v-if="files.length > 1 && !activeTool"
          class="btn btn-circle btn-sm bg-base-100/75 hover:bg-base-100 border-0 absolute right-4 top-1/2 -translate-y-1/2"
          title="Ảnh tiếp theo (→)"
          @click.stop="nextImage"
        >
          ❯
        </button>
      </div>

      <!-- EXIF / File Info Side Panel -->
      <aside
        v-if="showInfoPanel"
        class="w-72 shrink-0 bg-base-200 border-l border-base-content/10 p-4 overflow-y-auto text-xs space-y-3"
      >
        <div class="flex items-center justify-between border-b border-base-content/10 pb-2">
          <span class="font-semibold text-sm">Thông tin tệp &amp; EXIF</span>
          <button class="btn btn-xs btn-ghost" @click="showInfoPanel = false">✕</button>
        </div>
        <div v-if="imageMeta" class="space-y-2.5">
          <div>
            <div class="text-base-content/50">Tên tệp</div>
            <div class="font-medium break-all">{{ imageMeta.file_name }}</div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <div class="text-base-content/50">Kích thước</div>
              <div class="font-medium">{{ imageMeta.width && imageMeta.height ? `${imageMeta.width} × ${imageMeta.height}` : '—' }}</div>
            </div>
            <div>
              <div class="text-base-content/50">Dung lượng</div>
              <div class="font-medium">{{ formatBytes(imageMeta.file_size) }}</div>
            </div>
          </div>
          <div v-if="imageMeta.date_taken || imageMeta.modified_at">
            <div class="text-base-content/50">{{ imageMeta.date_taken ? 'Ngày chụp' : 'Ngày sửa' }}</div>
            <div class="font-medium">{{ imageMeta.date_taken || imageMeta.modified_at }}</div>
          </div>
          <div v-if="imageMeta.camera_model">
            <div class="text-base-content/50">Máy ảnh</div>
            <div class="font-medium">{{ imageMeta.camera_model }}</div>
          </div>
          <div v-if="imageMeta.lens_model">
            <div class="text-base-content/50">Ống kính</div>
            <div class="font-medium">{{ imageMeta.lens_model }}</div>
          </div>
          <div v-if="imageMeta.iso || imageMeta.f_number || imageMeta.exposure_time" class="grid grid-cols-3 gap-1 pt-1">
            <div class="p-1.5 rounded bg-base-300/70 text-center">
              <div class="text-[10px] text-base-content/50">ISO</div>
              <div class="font-medium">{{ imageMeta.iso || '—' }}</div>
            </div>
            <div class="p-1.5 rounded bg-base-300/70 text-center">
              <div class="text-[10px] text-base-content/50">Khẩu độ</div>
              <div class="font-medium">{{ imageMeta.f_number || '—' }}</div>
            </div>
            <div class="p-1.5 rounded bg-base-300/70 text-center">
              <div class="text-[10px] text-base-content/50">Tốc độ</div>
              <div class="font-medium">{{ imageMeta.exposure_time || '—' }}</div>
            </div>
          </div>
          <div>
            <div class="text-base-content/50">Đường dẫn</div>
            <div class="text-[11px] text-base-content/75 break-all select-text">{{ imageMeta.file_path }}</div>
          </div>
        </div>
        <div v-else class="text-base-content/50">Đang đọc thông tin...</div>
      </aside>
    </div>

    <!-- Bottom Filmstrip (Sliding Window for low RAM on large folders) -->
    <div
      v-if="showFilmstrip && files.length > 1"
      ref="filmstripRef"
      class="h-20 px-3 py-1.5 bg-base-200/95 border-t border-base-content/10 flex items-center gap-2 overflow-x-auto shrink-0"
    >
      <span v-if="filmstripWindow.start > 0" class="text-[11px] text-base-content/50 px-1 shrink-0">
        … +{{ filmstripWindow.start }}
      </span>
      <button
        v-for="item in filmstripWindow.items"
        :key="item.path"
        :data-film-idx="item.index"
        class="h-16 w-20 shrink-0 rounded-lg overflow-hidden border-2 transition-all cursor-pointer bg-base-300"
        :class="item.index === currentIndex ? 'border-primary scale-105 shadow-md' : 'border-transparent opacity-65 hover:opacity-100'"
        :title="item.name"
        @click="selectIndex(item.index)"
      >
        <img :src="getAssetSrc(item.path)" class="w-full h-full object-cover" loading="lazy" decoding="async" draggable="false" />
      </button>
      <span v-if="filmstripWindow.end < files.length" class="text-[11px] text-base-content/50 px-1 shrink-0">
        +{{ files.length - filmstripWindow.end }} …
      </span>
    </div>

    <!-- OCR Result Dialog -->
    <div v-if="showOcrDialog" class="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4" @mousedown.self="showOcrDialog = false">
      <div class="w-full max-w-xl rounded-2xl bg-base-200 border border-base-content/15 shadow-2xl p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="font-semibold text-base">🔤 Văn bản trích xuất từ ảnh (OCR Offline)</h3>
          <button class="btn btn-xs btn-circle btn-ghost" @click="showOcrDialog = false">✕</button>
        </div>
        <textarea
          v-model="ocrText"
          rows="10"
          class="textarea textarea-bordered w-full text-sm font-normal select-text"
          placeholder="Không phát hiện văn bản trong ảnh..."
        ></textarea>
        <div class="flex justify-end gap-2">
          <button class="btn btn-sm btn-ghost" @click="showOcrDialog = false">Đóng</button>
          <button class="btn btn-sm btn-primary" :disabled="!ocrText" @click="copyOcrText">📋 Sao chép toàn bộ</button>
        </div>
      </div>
    </div>

    <!-- Batch Tools Modal -->
    <BatchToolsModal
      v-if="showBatchTools"
      :initial-files="files"
      @close="showBatchTools = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { save } from '@tauri-apps/plugin-dialog';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { getAssetSrc } from '@/common/utils';
import { setDesktopWallpaper } from '@/common/api';
import { useToast } from '@/common/toast';
import { useConfigStore } from '@/stores/configStore';
import {
  enhanceAndSharpenImage,
  loadImageElement,
  removeBackgroundSmart,
} from '@/common/ictcTools';
import BatchToolsModal from '@/components/BatchToolsModal.vue';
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
const showFilmstrip = ref(true);
const showInfoPanel = ref(false);
const showBatchTools = ref(false);
const filmstripRef = ref<HTMLElement | null>(null);
const imageMeta = ref<any>(null);

// OCR state
const isOcrRunning = ref(false);
const showOcrDialog = ref(false);
const ocrText = ref('');

// Active quick tool: annotate | cutout | enhance | null
const activeTool = ref<'annotate' | 'cutout' | 'enhance' | null>(null);
const isToolProcessing = ref(false);
const processedDataUrl = ref('');
const cutoutTolerance = ref(36);
const cutoutFeather = ref(14);
const enhanceSharpness = ref(0.65);
const enhanceLight = ref(0.6);
const showBeforeCompare = ref(false);

// Annotate state
const annotateCanvasRef = ref<HTMLCanvasElement | null>(null);
const annotateTools = [
  { id: 'arrow', label: '➜ Mũi tên' },
  { id: 'rect', label: '▭ Khoanh vùng' },
  { id: 'pen', label: '✎ Bút vẽ' },
  { id: 'blur', label: '▦ Làm mờ che thông tin' },
] as const;
const annotateColors = ['#ef4444', '#facc15', '#38bdf8', '#22c55e', '#ffffff'];
const annotateMode = ref<'arrow' | 'rect' | 'pen' | 'blur'>('arrow');
const annotateColor = ref('#ef4444');
const annotateHistory = ref<ImageData[]>([]);
let isAnnotating = false;
let annStartX = 0;
let annStartY = 0;
let annSnapshot: ImageData | null = null;
let slideshowTimer: number | null = null;
let unlistenExternalOpen: (() => void) | null = null;

const currentFilePath = computed(() => files.value[currentIndex.value] || '');
const currentFileName = computed(() => {
  const path = currentFilePath.value;
  if (!path) return '';
  return path.split(/[\\/]/).pop() || path;
});
const currentSrc = computed(() => (currentFilePath.value ? getAssetSrc(currentFilePath.value) : ''));

const FILMSTRIP_RADIUS = 20;
const filmstripWindow = computed(() => {
  const total = files.value.length;
  const start = Math.max(0, currentIndex.value - FILMSTRIP_RADIUS);
  const end = Math.min(total, currentIndex.value + FILMSTRIP_RADIUS + 1);
  const items = [];
  for (let i = start; i < end; i++) {
    const path = files.value[i];
    items.push({ index: i, path, name: path.split(/[\\/]/).pop() || path });
  }
  return { start, end, items };
});

const imageStyle = computed(() => ({
  transform: `translate(${translateX.value}px, ${translateY.value}px) scale(${scale.value}) rotate(${rotation.value}deg)`,
  cursor: scale.value > 1 ? (isDragging.value ? 'grabbing' : 'grab') : 'default',
}));

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx > 0 ? 1 : 0)} ${units[idx]}`;
}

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
  if (activeTool.value === 'annotate') return;
  if (event.deltaY < 0) zoomIn();
  else zoomOut();
}

function startDrag(event: MouseEvent) {
  if (activeTool.value === 'annotate' || scale.value <= 1) return;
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

function closeTool() {
  activeTool.value = null;
  processedDataUrl.value = '';
  showBeforeCompare.value = false;
  annotateHistory.value = [];
  annSnapshot = null;
}

function selectIndex(idx: number) {
  closeTool();
  currentIndex.value = idx;
  resetView();
}

function prevImage() {
  if (files.value.length <= 1) return;
  closeTool();
  currentIndex.value = (currentIndex.value - 1 + files.value.length) % files.value.length;
  resetView();
}

function nextImage() {
  if (files.value.length <= 1) return;
  closeTool();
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
  closeTool();
  isSlideshow.value = true;
  const intervalMs = Math.max(1, Number(config.settings.slideShowInterval || 3)) * 1000;
  slideshowTimer = window.setInterval(() => {
    nextImage();
  }, intervalMs);
}

async function toggleInfoPanel() {
  showInfoPanel.value = !showInfoPanel.value;
  if (showInfoPanel.value) await loadCurrentMeta();
}

async function loadCurrentMeta() {
  if (!currentFilePath.value) return;
  try {
    imageMeta.value = await invoke('get_quick_image_meta', { filePath: currentFilePath.value });
  } catch (error) {
    console.error('Failed to read quick image meta:', error);
    imageMeta.value = null;
  }
}

async function trashCurrentFile() {
  if (!currentFilePath.value) return;
  try {
    await invoke('trash_quick_file', { filePath: currentFilePath.value });
    toast.success('Đã chuyển ảnh vào Thùng rác');
    files.value.splice(currentIndex.value, 1);
    if (files.value.length === 0) {
      openLibrary();
      return;
    }
    if (currentIndex.value >= files.value.length) {
      currentIndex.value = files.value.length - 1;
    }
    closeTool();
    resetView();
  } catch (error: any) {
    toast.error(`Không thể xóa tệp: ${error?.message || error}`);
  }
}

async function copyCurrentToClipboard() {
  if (!currentSrc.value) return;
  try {
    const img = await loadImageElement(currentSrc.value);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0);
    await invoke('copy_png_base64_to_clipboard', { dataBase64: canvas.toDataURL('image/png') });
    toast.success('Đã sao chép ảnh vào Clipboard — dán trực tiếp vào Zalo/Word!');
  } catch (error: any) {
    toast.error(`Lỗi sao chép ảnh: ${error?.message || error}`);
  }
}

async function runOcr() {
  if (!currentFilePath.value || isOcrRunning.value) return;
  isOcrRunning.value = true;
  try {
    const text = await invoke<string>('ocr_image_text', { filePath: currentFilePath.value });
    ocrText.value = text || '';
    showOcrDialog.value = true;
    if (!text) toast.info('Không tìm thấy văn bản rõ nét trong ảnh.');
  } catch (error: any) {
    toast.error(`Lỗi OCR: ${error?.message || error}`);
  } finally {
    isOcrRunning.value = false;
  }
}

async function copyOcrText() {
  try {
    await navigator.clipboard.writeText(ocrText.value);
    toast.success('Đã sao chép toàn bộ văn bản OCR!');
  } catch {
    toast.error('Không thể sao chép văn bản');
  }
}

async function toggleTool(tool: 'annotate' | 'cutout' | 'enhance') {
  if (activeTool.value === tool) {
    closeTool();
    return;
  }
  stopSlideshow();
  activeTool.value = tool;
  processedDataUrl.value = '';
  showBeforeCompare.value = false;
  resetView();

  if (tool === 'annotate') {
    await nextTick();
    await initAnnotateCanvas();
  } else if (tool === 'cutout') {
    await runCutout();
  } else if (tool === 'enhance') {
    await runEnhance();
  }
}

async function initAnnotateCanvas() {
  const canvas = annotateCanvasRef.value;
  if (!canvas || !currentSrc.value) return;
  const img = await loadImageElement(currentSrc.value);
  const maxDim = 2048;
  const sc = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  canvas.width = Math.max(1, Math.round((img.naturalWidth || img.width) * sc));
  canvas.height = Math.max(1, Math.round((img.naturalHeight || img.height) * sc));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  annotateHistory.value = [];
}

function canvasPoint(event: MouseEvent): { x: number; y: number } {
  const canvas = annotateCanvasRef.value!;
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, lw: number) {
  const headLen = Math.max(18, lw * 4.2);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function applyPixelate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, blockSize: number) {
  const sx = Math.max(0, Math.floor(Math.min(x, x + w)));
  const sy = Math.max(0, Math.floor(Math.min(y, y + h)));
  const rw = Math.min(ctx.canvas.width - sx, Math.abs(Math.round(w)));
  const rh = Math.min(ctx.canvas.height - sy, Math.abs(Math.round(h)));
  if (rw < 4 || rh < 4) return;

  const imgData = ctx.getImageData(sx, sy, rw, rh);
  const d = imgData.data;
  const bs = Math.max(8, blockSize);
  for (let by = 0; by < rh; by += bs) {
    for (let bx = 0; bx < rw; bx += bs) {
      const i = (by * rw + bx) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      for (let yy = by; yy < Math.min(rh, by + bs); yy++) {
        for (let xx = bx; xx < Math.min(rw, bx + bs); xx++) {
          const j = (yy * rw + xx) * 4;
          d[j] = r;
          d[j + 1] = g;
          d[j + 2] = b;
        }
      }
    }
  }
  ctx.putImageData(imgData, sx, sy);
}

function startAnnotateDraw(event: MouseEvent) {
  const canvas = annotateCanvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  isAnnotating = true;
  const pt = canvasPoint(event);
  annStartX = pt.x;
  annStartY = pt.y;
  annSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
  annotateHistory.value.push(annSnapshot);
  if (annotateHistory.value.length > 20) annotateHistory.value.shift();

  if (annotateMode.value === 'pen') {
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = annotateColor.value;
    ctx.lineWidth = Math.max(4, Math.round(Math.min(canvas.width, canvas.height) * 0.005));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }
}

function moveAnnotateDraw(event: MouseEvent) {
  if (!isAnnotating) return;
  const canvas = annotateCanvasRef.value;
  if (!canvas || !annSnapshot) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const pt = canvasPoint(event);
  const lw = Math.max(4, Math.round(Math.min(canvas.width, canvas.height) * 0.005));

  if (annotateMode.value === 'pen') {
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    return;
  }

  ctx.putImageData(annSnapshot, 0, 0);
  if (annotateMode.value === 'arrow') {
    drawArrow(ctx, annStartX, annStartY, pt.x, pt.y, annotateColor.value, lw);
  } else if (annotateMode.value === 'rect') {
    ctx.strokeStyle = annotateColor.value;
    ctx.lineWidth = lw;
    ctx.strokeRect(annStartX, annStartY, pt.x - annStartX, pt.y - annStartY);
  } else if (annotateMode.value === 'blur') {
    const bs = Math.max(12, Math.round(Math.min(canvas.width, canvas.height) * 0.018));
    applyPixelate(ctx, annStartX, annStartY, pt.x - annStartX, pt.y - annStartY, bs);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(annStartX, annStartY, pt.x - annStartX, pt.y - annStartY);
    ctx.setLineDash([]);
  }
}

function endAnnotateDraw(event: MouseEvent) {
  if (!isAnnotating) return;
  const canvas = annotateCanvasRef.value;
  if (canvas && annSnapshot && annotateMode.value === 'blur') {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const pt = canvasPoint(event);
      ctx.putImageData(annSnapshot, 0, 0);
      const bs = Math.max(12, Math.round(Math.min(canvas.width, canvas.height) * 0.018));
      applyPixelate(ctx, annStartX, annStartY, pt.x - annStartX, pt.y - annStartY, bs);
    }
  }
  isAnnotating = false;
  annSnapshot = null;
}

function undoAnnotation() {
  const canvas = annotateCanvasRef.value;
  if (!canvas || annotateHistory.value.length === 0) return;
  const prev = annotateHistory.value.pop()!;
  canvas.getContext('2d')?.putImageData(prev, 0, 0);
}

async function clearAnnotations() {
  await initAnnotateCanvas();
}

async function copyAnnotatedToClipboard() {
  const canvas = annotateCanvasRef.value;
  if (!canvas) return;
  try {
    await invoke('copy_png_base64_to_clipboard', { dataBase64: canvas.toDataURL('image/png') });
    toast.success('Đã sao chép ảnh chú thích — dán ngay vào Zalo/Word!');
  } catch (error: any) {
    toast.error(`Lỗi copy: ${error?.message || error}`);
  }
}

async function saveAnnotatedFile() {
  const canvas = annotateCanvasRef.value;
  if (!canvas) return;
  const base = currentFileName.value.replace(/\.[^.]+$/, '');
  const dest = await save({
    title: 'Lưu ảnh đã chú thích',
    defaultPath: `${base}_chuthich.png`,
    filters: [{ name: 'PNG Image', extensions: ['png'] }],
  });
  if (!dest) return;
  await invoke('save_base64_file', { destPath: dest, dataBase64: canvas.toDataURL('image/png') });
  toast.success('Đã lưu ảnh chú thích thành công!');
}

async function runCutout() {
  if (!currentSrc.value) return;
  isToolProcessing.value = true;
  try {
    const img = await loadImageElement(currentSrc.value);
    processedDataUrl.value = removeBackgroundSmart(img, cutoutTolerance.value, cutoutFeather.value);
  } catch (error: any) {
    toast.error(`Lỗi tách nền: ${error?.message || error}`);
  } finally {
    isToolProcessing.value = false;
  }
}

async function runEnhance() {
  if (!currentSrc.value) return;
  isToolProcessing.value = true;
  try {
    const img = await loadImageElement(currentSrc.value);
    processedDataUrl.value = enhanceAndSharpenImage(img, enhanceSharpness.value, enhanceLight.value);
  } catch (error: any) {
    toast.error(`Lỗi nâng nét: ${error?.message || error}`);
  } finally {
    isToolProcessing.value = false;
  }
}

async function copyProcessedToClipboard() {
  if (!processedDataUrl.value) return;
  try {
    await invoke('copy_png_base64_to_clipboard', { dataBase64: processedDataUrl.value });
    toast.success('Đã sao chép ảnh vào Clipboard!');
  } catch (error: any) {
    toast.error(`Lỗi copy: ${error?.message || error}`);
  }
}

async function saveProcessedFile(ext: 'png' | 'jpg', suffix: string) {
  if (!processedDataUrl.value) return;
  const base = currentFileName.value.replace(/\.[^.]+$/, '');
  const dest = await save({
    title: 'Lưu ảnh kết quả',
    defaultPath: `${base}${suffix}.${ext}`,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (!dest) return;
  await invoke('save_base64_file', { destPath: dest, dataBase64: processedDataUrl.value });
  toast.success('Đã lưu ảnh thành công!');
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

async function loadImageListForPath(path: string) {
  if (!path) return;
  closeTool();
  resetView();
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
}

watch(currentFilePath, () => {
  if (showInfoPanel.value) void loadCurrentMeta();
  // Preload adjacent images for instant Prev/Next navigation
  const total = files.value.length;
  if (total > 1) {
    const preloadIndices = [
      (currentIndex.value + 1) % total,
      (currentIndex.value - 1 + total) % total,
    ];
    for (const idx of preloadIndices) {
      const fp = files.value[idx];
      if (fp) {
        const img = new Image();
        img.decoding = 'async';
        img.src = getAssetSrc(fp);
      }
    }
  }
  void nextTick(() => {
    const activeBtn = filmstripRef.value?.querySelector(`[data-film-idx="${currentIndex.value}"]`) as HTMLElement | null;
    activeBtn?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  });
});

function handleKeyDown(event: KeyboardEvent) {
  if (showOcrDialog.value || showBatchTools.value) return;

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
    event.preventDefault();
    if (activeTool.value === 'annotate') void copyAnnotatedToClipboard();
    else if (processedDataUrl.value) void copyProcessedToClipboard();
    else void copyCurrentToClipboard();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && activeTool.value === 'annotate') {
    event.preventDefault();
    undoAnnotation();
    return;
  }

  if (event.key === 'ArrowRight') {
    event.preventDefault();
    nextImage();
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    prevImage();
  } else if (event.key === 'Home') {
    event.preventDefault();
    if (files.value.length > 0) selectIndex(0);
  } else if (event.key === 'End') {
    event.preventDefault();
    if (files.value.length > 0) selectIndex(files.value.length - 1);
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
  } else if (event.key === 'i' || event.key === 'I') {
    event.preventDefault();
    void toggleInfoPanel();
  } else if (event.key === 'f' || event.key === 'F') {
    event.preventDefault();
    showFilmstrip.value = !showFilmstrip.value;
  } else if (event.key === 'a' || event.key === 'A') {
    event.preventDefault();
    void toggleTool('annotate');
  } else if (event.key === 'Delete') {
    event.preventDefault();
    void trashCurrentFile();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    if (activeTool.value) closeTool();
    else if (isSlideshow.value) stopSlideshow();
    else closeWindow();
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleKeyDown);
  unlistenExternalOpen = await listen<string>('open-external-file', (event) => {
    if (typeof event.payload === 'string' && event.payload.length > 0) {
      void loadImageListForPath(event.payload);
    }
  });
  const path = String(route.query.path || '');
  if (!path) {
    void router.replace('/');
    return;
  }
  await loadImageListForPath(path);
});

onUnmounted(() => {
  stopSlideshow();
  unlistenExternalOpen?.();
  window.removeEventListener('keydown', handleKeyDown);
});
</script>

<style scoped>
.checkerboard-bg {
  background-color: #1e293b;
  background-image:
    linear-gradient(45deg, #334155 25%, transparent 25%),
    linear-gradient(-45deg, #334155 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #334155 75%),
    linear-gradient(-45deg, transparent 75%, #334155 75%);
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0;
}
</style>
