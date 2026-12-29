<template>
  <div class="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4" @mousedown.self="$emit('close')">
    <div class="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-base-200 border border-base-content/15 shadow-2xl overflow-hidden text-base-content">
      <!-- Header -->
      <div class="px-5 py-3.5 flex items-center justify-between border-b border-base-content/10 bg-base-300/60">
        <div class="flex items-center gap-2.5">
          <img :src="iconLogo" alt="ICTC" class="w-6 h-6 rounded-md" />
          <div>
            <h2 class="text-base font-semibold leading-tight">Công cụ Xử lý Hàng loạt — ICTC Studio</h2>
            <p class="text-xs text-base-content/60">Đóng dấu bản quyền · Chuyển đổi &amp; Ghép PDF · Xuất Album Sự kiện</p>
          </div>
        </div>
        <button class="btn btn-sm btn-circle btn-ghost" @click="$emit('close')">✕</button>
      </div>

      <!-- Tabs -->
      <div class="px-5 pt-3 flex gap-2 border-b border-base-content/10 bg-base-200">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          class="px-3.5 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors cursor-pointer"
          :class="activeTab === tab.id ? 'border-primary text-primary bg-base-100/40' : 'border-transparent text-base-content/65 hover:text-base-content'"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Body -->
      <div class="flex-1 overflow-y-auto p-5 space-y-4">
        <!-- File selector strip -->
        <div class="p-3.5 rounded-xl bg-base-300/60 border border-base-content/10 flex flex-wrap items-center justify-between gap-3">
          <div class="text-sm">
            <span class="font-medium">Ảnh nguồn:</span>
            <span class="ml-1.5 badge badge-primary badge-sm">{{ selectedFiles.length }} ảnh</span>
            <span v-if="selectedFiles.length === 0" class="ml-2 text-xs text-base-content/60">Chưa chọn ảnh nào</span>
          </div>
          <div class="flex items-center gap-2">
            <button class="btn btn-xs btn-primary btn-outline" :disabled="isRunning" @click="pickImages">
              + Chọn ảnh...
            </button>
            <button v-if="selectedFiles.length > 0" class="btn btn-xs btn-ghost" :disabled="isRunning" @click="selectedFiles = []">
              Xóa danh sách
            </button>
          </div>
        </div>

        <!-- TAB 1: Watermark & Resize -->
        <div v-if="activeTab === 'watermark'" class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label class="form-control">
            <span class="label-text text-xs mb-1">Nội dung đóng dấu (Watermark)</span>
            <input v-model="wmText" type="text" class="input input-sm input-bordered" placeholder="© ICTC Photo" />
          </label>

          <label class="form-control">
            <span class="label-text text-xs mb-1">Vị trí đóng dấu</span>
            <select v-model="wmPosition" class="select select-sm select-bordered">
              <option value="bottom-right">Góc dưới bên phải</option>
              <option value="bottom-left">Góc dưới bên trái</option>
              <option value="top-right">Góc trên bên phải</option>
              <option value="center">Chính giữa ảnh</option>
              <option value="tile">Lặp chéo toàn ảnh (Chống sao chép)</option>
            </select>
          </label>

          <label class="form-control">
            <span class="label-text text-xs mb-1">Giới hạn kích thước (Nén gửi Zalo/Web)</span>
            <select v-model.number="wmMaxDim" class="select select-sm select-bordered">
              <option :value="0">Giữ kích thước gốc</option>
              <option :value="2560">2560 px (2K sắc nét)</option>
              <option :value="1920">1920 px (Full HD — khuyên dùng)</option>
              <option :value="1280">1280 px (Nhẹ — gửi Zalo/Web)</option>
            </select>
          </label>

          <label class="form-control">
            <span class="label-text text-xs mb-1">Định dạng xuất</span>
            <select v-model="wmFormat" class="select select-sm select-bordered">
              <option value="image/jpeg">JPEG (.jpg)</option>
              <option value="image/png">PNG (.png)</option>
              <option value="image/webp">WebP (.webp)</option>
            </select>
          </label>

          <label class="form-control">
            <span class="label-text text-xs mb-1">Độ rõ nét chữ/logo: {{ Math.round(wmOpacity * 100) }}%</span>
            <input v-model.number="wmOpacity" type="range" min="0.15" max="1" step="0.05" class="range range-xs range-primary" />
          </label>

          <label class="flex items-center gap-2.5 pt-4 cursor-pointer">
            <input v-model="wmIncludeLogo" type="checkbox" class="checkbox checkbox-sm checkbox-primary" />
            <span class="text-sm">Kèm biểu tượng logo ICTC</span>
          </label>
        </div>

        <!-- TAB 2: Convert & Merge PDF -->
        <div v-if="activeTab === 'convert'" class="space-y-4">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label class="form-control">
              <span class="label-text text-xs mb-1">Chế độ xuất</span>
              <select v-model="convertMode" class="select select-sm select-bordered">
                <option value="pdf">Ghép tất cả thành 1 tệp PDF báo cáo (Khổ A4)</option>
                <option value="image/jpeg">Chuyển hàng loạt sang JPEG (.jpg)</option>
                <option value="image/png">Chuyển hàng loạt sang PNG (.png)</option>
                <option value="image/webp">Chuyển hàng loạt sang WebP (.webp)</option>
              </select>
            </label>

            <label class="form-control">
              <span class="label-text text-xs mb-1">Kích thước tối đa mỗi ảnh</span>
              <select v-model.number="convertMaxDim" class="select select-sm select-bordered">
                <option :value="0">Giữ nguyên kích thước gốc</option>
                <option :value="2000">2000 px (Tối ưu cho PDF in ấn)</option>
                <option :value="1600">1600 px (PDF gọn nhẹ gửi email)</option>
              </select>
            </label>
          </div>
          <p class="text-xs text-base-content/65">
            Hỗ trợ chuyển nhanh từ HEIC, RAW, WebP, PNG, TIFF sang JPG/PNG/WebP hoặc gom nhiều ảnh chụp tài liệu/sự kiện thành 1 file PDF chuẩn A4 tự căn giữa theo chiều dọc/ngang.
          </p>
        </div>

        <!-- TAB 3: Event HTML Report -->
        <div v-if="activeTab === 'report'" class="space-y-4">
          <label class="form-control">
            <span class="label-text text-xs mb-1">Tiêu đề Album / Báo cáo Sự kiện</span>
            <input v-model="reportTitle" type="text" class="input input-sm input-bordered" placeholder="VD: Hội nghị Tổng kết ICTC 2026" />
          </label>
          <label class="form-control">
            <span class="label-text text-xs mb-1">Mô tả / Đơn vị thực hiện</span>
            <input v-model="reportSubtitle" type="text" class="input input-sm input-bordered" placeholder="VD: Ban Tổ chức · Tháng 12/2026" />
          </label>
          <p class="text-xs text-base-content/65">
            Xuất ra 1 tệp <code>.html</code> tự chứa duy nhất (ảnh đã được nén tối ưu nhúng sẵn bên trong), có thể gửi qua Zalo/Email và mở xem dạng thư viện đẹp trên mọi trình duyệt không cần Internet.
          </p>
        </div>

        <!-- Progress -->
        <div v-if="isRunning" class="space-y-1.5">
          <div class="flex justify-between text-xs text-base-content/75">
            <span>{{ progressText }}</span>
            <span>{{ progressPercent }}%</span>
          </div>
          <progress class="progress progress-primary w-full" :value="progressPercent" max="100"></progress>
        </div>
      </div>

      <!-- Footer -->
      <div class="px-5 py-3.5 border-t border-base-content/10 bg-base-300/40 flex items-center justify-end gap-2">
        <button class="btn btn-sm btn-ghost" :disabled="isRunning" @click="$emit('close')">Đóng</button>
        <button
          class="btn btn-sm btn-primary"
          :disabled="isRunning || selectedFiles.length === 0"
          @click="runAction"
        >
          <span v-if="isRunning" class="loading loading-spinner loading-xs"></span>
          <span>{{ actionButtonLabel }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { getAssetSrc } from '@/common/utils';
import { useToast } from '@/common/toast';
import {
  applyWatermarkAndResize,
  buildEventHtmlReport,
  buildPdfFromJpegs,
  bytesToBase64,
  dataUrlToBytes,
  loadImageElement,
} from '@/common/ictcTools';
import iconLogo from '@/assets/images/icon.png';

const props = defineProps<{
  initialFiles?: string[];
}>();

const emit = defineEmits<{
  close: [];
}>();

const toast = useToast();

const tabs = [
  { id: 'watermark', label: 'Đóng dấu & Nén ảnh' },
  { id: 'convert', label: 'Chuyển đổi & Ghép PDF' },
  { id: 'report', label: 'Album Sự kiện HTML' },
] as const;

const activeTab = ref<'watermark' | 'convert' | 'report'>('watermark');
const selectedFiles = ref<string[]>([...(props.initialFiles || [])]);
watch(() => props.initialFiles, (val) => {
  if (val && val.length > 0 && selectedFiles.value.length === 0) {
    selectedFiles.value = [...val];
  }
});

// Tab 1 state
const wmText = ref('© ICTC');
const wmPosition = ref<'bottom-right' | 'bottom-left' | 'top-right' | 'center' | 'tile'>('bottom-right');
const wmOpacity = ref(0.75);
const wmMaxDim = ref(1920);
const wmFormat = ref<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
const wmIncludeLogo = ref(true);

// Tab 2 state
const convertMode = ref<'pdf' | 'image/jpeg' | 'image/png' | 'image/webp'>('pdf');
const convertMaxDim = ref(2000);

// Tab 3 state
const reportTitle = ref('Album Sự kiện ICTC');
const reportSubtitle = ref(`Tạo bởi ICTC Photo · ${new Date().toLocaleDateString('vi-VN')}`);

const isRunning = ref(false);
const progressText = ref('');
const progressPercent = ref(0);

const actionButtonLabel = computed(() => {
  if (activeTab.value === 'watermark') return 'Chọn thư mục & Đóng dấu hàng loạt';
  if (activeTab.value === 'convert') {
    return convertMode.value === 'pdf' ? 'Xuất tệp PDF báo cáo' : 'Chọn thư mục & Chuyển đổi';
  }
  return 'Xuất tệp Album HTML';
});

function baseNameNoExt(filePath: string): string {
  const name = filePath.split(/[\\/]/).pop() || 'image';
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

function extFromMime(mime: 'image/jpeg' | 'image/png' | 'image/webp'): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

async function pickImages() {
  const picked = await open({
    multiple: true,
    title: 'Chọn các ảnh cần xử lý',
    filters: [
      {
        name: 'Hình ảnh',
        extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'tif', 'tiff', 'heic', 'heif', 'avif', 'jxl'],
      },
    ],
  });
  if (!picked) return;
  const list = Array.isArray(picked) ? picked : [picked];
  const merged = new Set([...selectedFiles.value, ...list]);
  selectedFiles.value = Array.from(merged);
}

async function runAction() {
  if (selectedFiles.value.length === 0 || isRunning.value) return;
  isRunning.value = true;
  progressPercent.value = 0;

  try {
    if (activeTab.value === 'watermark') {
      const outDir = await open({ directory: true, title: 'Chọn thư mục lưu ảnh sau khi đóng dấu' });
      if (!outDir || Array.isArray(outDir)) return;

      const logoImg = wmIncludeLogo.value ? await loadImageElement(iconLogo).catch(() => null) : null;
      const ext = extFromMime(wmFormat.value);
      let okCount = 0;

      for (let i = 0; i < selectedFiles.value.length; i++) {
        const srcPath = selectedFiles.value[i];
        progressText.value = `Đang xử lý ${i + 1}/${selectedFiles.value.length}: ${baseNameNoExt(srcPath)}`;
        progressPercent.value = Math.round(((i + 1) / selectedFiles.value.length) * 100);
        const img = await loadImageElement(getAssetSrc(srcPath));
        const { dataUrl } = applyWatermarkAndResize(img, {
          text: wmText.value,
          position: wmPosition.value,
          opacity: wmOpacity.value,
          maxDimension: wmMaxDim.value,
          format: wmFormat.value,
          quality: 0.9,
          logoImg,
        });
        const cleanDir = outDir.replace(/[\\/]+$/, '');
        const destPath = `${cleanDir}\\${baseNameNoExt(srcPath)}_ictc.${ext}`;
        await invoke('save_base64_file', { destPath, dataBase64: dataUrl });
        okCount++;
      }
      toast.success(`Đã đóng dấu & lưu thành công ${okCount} ảnh!`);
      emit('close');
      return;
    }

    if (activeTab.value === 'convert') {
      if (convertMode.value === 'pdf') {
        const destPdf = await save({
          title: 'Lưu tệp PDF báo cáo',
          defaultPath: `ICTC-Photo-Album-${new Date().toISOString().slice(0, 10)}.pdf`,
          filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
        });
        if (!destPdf) return;

        const pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }> = [];
        for (let i = 0; i < selectedFiles.value.length; i++) {
          const srcPath = selectedFiles.value[i];
          progressText.value = `Đang ghép trang ${i + 1}/${selectedFiles.value.length}...`;
          progressPercent.value = Math.round(((i + 1) / selectedFiles.value.length) * 95);
          const img = await loadImageElement(getAssetSrc(srcPath));
          const { dataUrl, width, height } = applyWatermarkAndResize(img, {
            text: '',
            position: 'bottom-right',
            opacity: 1,
            maxDimension: convertMaxDim.value,
            format: 'image/jpeg',
            quality: 0.88,
          });
          pages.push({ jpegBytes: dataUrlToBytes(dataUrl), width, height });
        }
        const pdfBytes = buildPdfFromJpegs(pages);
        await invoke('save_base64_file', {
          destPath: destPdf,
          dataBase64: bytesToBase64(pdfBytes),
        });
        progressPercent.value = 100;
        toast.success(`Đã xuất tệp PDF gồm ${pages.length} trang thành công!`);
        emit('close');
        return;
      }

      const outDir = await open({ directory: true, title: 'Chọn thư mục lưu ảnh chuyển đổi' });
      if (!outDir || Array.isArray(outDir)) return;
      const ext = extFromMime(convertMode.value);
      let okCount = 0;

      for (let i = 0; i < selectedFiles.value.length; i++) {
        const srcPath = selectedFiles.value[i];
        progressText.value = `Đang chuyển đổi ${i + 1}/${selectedFiles.value.length}...`;
        progressPercent.value = Math.round(((i + 1) / selectedFiles.value.length) * 100);
        const img = await loadImageElement(getAssetSrc(srcPath));
        const { dataUrl } = applyWatermarkAndResize(img, {
          text: '',
          position: 'bottom-right',
          opacity: 1,
          maxDimension: convertMaxDim.value,
          format: convertMode.value,
          quality: 0.92,
        });
        const cleanDir = outDir.replace(/[\\/]+$/, '');
        const destPath = `${cleanDir}\\${baseNameNoExt(srcPath)}.${ext}`;
        await invoke('save_base64_file', { destPath, dataBase64: dataUrl });
        okCount++;
      }
      toast.success(`Đã chuyển đổi thành công ${okCount} ảnh sang .${ext.toUpperCase()}!`);
      emit('close');
      return;
    }

    if (activeTab.value === 'report') {
      const destHtml = await save({
        title: 'Lưu Album Sự kiện HTML',
        defaultPath: `ICTC-Event-Album-${new Date().toISOString().slice(0, 10)}.html`,
        filters: [{ name: 'HTML Gallery', extensions: ['html'] }],
      });
      if (!destHtml) return;

      const items: Array<{ name: string; caption: string; dataUrl: string }> = [];
      for (let i = 0; i < selectedFiles.value.length; i++) {
        const srcPath = selectedFiles.value[i];
        const fileName = srcPath.split(/[\\/]/).pop() || `Ảnh ${i + 1}`;
        progressText.value = `Đang đóng gói ảnh ${i + 1}/${selectedFiles.value.length}...`;
        progressPercent.value = Math.round(((i + 1) / selectedFiles.value.length) * 95);
        const img = await loadImageElement(getAssetSrc(srcPath));
        const { dataUrl } = applyWatermarkAndResize(img, {
          text: '',
          position: 'bottom-right',
          opacity: 1,
          maxDimension: 1400,
          format: 'image/jpeg',
          quality: 0.84,
        });
        items.push({ name: fileName, caption: baseNameNoExt(srcPath), dataUrl });
      }
      const html = buildEventHtmlReport(reportTitle.value, reportSubtitle.value, items);
      await invoke('save_text_file', { destPath: destHtml, content: html });
      progressPercent.value = 100;
      toast.success(`Đã xuất Album HTML gồm ${items.length} ảnh thành công!`);
      emit('close');
    }
  } catch (error: any) {
    console.error('BatchTools error:', error);
    toast.error(`Lỗi xử lý: ${error?.message || error}`);
  } finally {
    isRunning.value = false;
  }
}
</script>
