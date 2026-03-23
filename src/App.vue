<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { H5Pro } from './utils/h5Process/h5Pro';
import type { NcProInfoSimp, NcDataset, NcAttrInfo, NcDimInfo } from './utils/h5Process/types';
import ProductList from './components/ProductList.vue';
import FileInfoPanel from './components/FileInfoPanel.vue';

const h5Pro = new H5Pro();
const isDragging = ref(false);
const isLoading = ref(false);
const errorMsg = ref('');

const fileInfo = ref<NcProInfoSimp | null>(null);
const dsKeys = ref<string[]>([]);
const varMap = ref<Record<string, NcDataset>>({});
const varDimMap = ref<Record<number, NcDimInfo>>({});
const fileAttrs = ref<NcAttrInfo[]>([]);
const selectedDataset = ref<NcDataset | null>(null);

// 拖拽计数器
let dragCounter = 0;

// 处理拖拽进入
const handleDragEnter = (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
  dragCounter++;
  if (e.dataTransfer?.types.includes('Files')) {
    isDragging.value = true;
  }
};

// 处理拖拽悬停
const handleDragOver = (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

// 处理拖拽离开
const handleDragLeave = (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
  dragCounter--;
  if (dragCounter === 0) {
    isDragging.value = false;
  }
};

// 处理文件放置
const handleDrop = async (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
  dragCounter = 0;
  isDragging.value = false;

  const files = e.dataTransfer?.files;
  if (!files || files.length === 0) return;

  const file = files[0];
  if (!file.name.endsWith('.NC') && !file.name.endsWith('.nc') && !file.name.endsWith('.h5') && !file.name.endsWith('.hdf5')) {
    errorMsg.value = '请上传 NC 或 HDF5 文件';
    return;
  }

  await parseFile(file);
};

// 处理文件选择
const handleFileSelect = async (e: Event) => {
  const target = e.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;
  await parseFile(file);
};

// 解析文件
const parseFile = async (file: File) => {
  isLoading.value = true;
  errorMsg.value = '';
  fileInfo.value = null;
  fileAttrs.value = [];
  selectedDataset.value = null;

  try {
    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);

    const result = await h5Pro.parse(uint8Array, file.name);

    if (!result.status) {
      errorMsg.value = result.msg || '解析失败';
      return;
    }

    fileInfo.value = h5Pro.getInfo();
    dsKeys.value = h5Pro._dsKeys || [];
    varMap.value = h5Pro._varMap || {};
    varDimMap.value = h5Pro._varDimMap || {};

    // 获取文件属性
    const fileAttrsResult = h5Pro.getFileAttrs();
    if (fileAttrsResult.status) {
      fileAttrs.value = fileAttrsResult.attrs;
    }

    console.log('文件解析成功:', h5Pro);
  } catch (err: any) {
    errorMsg.value = err.message || '解析失败';
    console.error(err);
  } finally {
    isLoading.value = false;
  }
};

// 选择数据集
const handleSelectDataset = (ds: NcDataset) => {
  selectedDataset.value = ds;
  console.log('选中的数据集:', ds);
};

// 选择维度
const handleSelectDim = (dim: NcDimInfo) => {
  console.log('选中的维度:', dim);
};

// 绑定全局拖拽事件
onMounted(() => {
  document.addEventListener('dragenter', handleDragEnter);
  document.addEventListener('dragover', handleDragOver);
  document.addEventListener('dragleave', handleDragLeave);
  document.addEventListener('drop', handleDrop);
});

onUnmounted(() => {
  document.removeEventListener('dragenter', handleDragEnter);
  document.removeEventListener('dragover', handleDragOver);
  document.removeEventListener('dragleave', handleDragLeave);
  document.removeEventListener('drop', handleDrop);
  h5Pro.cleanUp();
});
</script>

<template>
  <div class="app-container">
    <!-- 全局拖拽遮罩 -->
    <div v-if="isDragging" class="drag-overlay">
      <div class="drag-overlay-content">
        <div class="drop-icon">📁</div>
        <p>释放以上传文件</p>
      </div>
    </div>

    <!-- 顶部导航栏 -->
    <header class="top-navbar">
      <div class="navbar-brand">
        <span class="logo">📡</span>
        <span class="title">NC Viewer</span>
      </div>
      
      <div class="navbar-center">
        <div v-if="isLoading" class="loading-status">
          <span class="spinner"></span>
          <span>正在解析文件...</span>
        </div>
        <div v-else-if="fileInfo" class="file-status">
          <span class="status-icon">✓</span>
          <span class="filename">{{ fileInfo.info.product_name || '已加载' }}</span>
          <span class="file-meta">{{ fileInfo.info.dsCount }} 个数据集</span>
        </div>
        <div v-else class="file-status empty">
          <span>请加载 NC/HDF5 文件</span>
        </div>
      </div>

      <div class="navbar-actions">
        <label class="file-input-label" :class="{ loading: isLoading }">
          <input
            type="file"
            accept=".NC,.nc,.h5,.hdf5"
            @change="handleFileSelect"
            class="file-input"
            :disabled="isLoading"
          />
          <span class="btn-text">{{ isLoading ? '解析中...' : '选择文件' }}</span>
        </label>
      </div>
    </header>

    <!-- 错误提示 -->
    <div v-if="errorMsg" class="error-bar">
      <span class="error-icon">⚠️</span>
      <span>{{ errorMsg }}</span>
      <button class="close-error" @click="errorMsg = ''">×</button>
    </div>

    <!-- 主内容区 -->
    <main class="main-content" :class="{ 'has-error': errorMsg }">
      <!-- 左侧：产品列表 -->
      <aside class="left-sidebar">
        <ProductList 
          :fileInfo="fileInfo"
          :dsKeys="dsKeys"
          :varMap="varMap"
          :varDimMap="varDimMap"
          :getDatasetData="h5Pro.getData.bind(h5Pro)"
          @selectDataset="handleSelectDataset"
          @selectDim="handleSelectDim"
        />
      </aside>

      <!-- 右侧：文件信息面板 -->
      <section class="right-panel">
        <FileInfoPanel 
          :fileInfo="fileInfo"
          :fileAttrs="fileAttrs"
          :selectedDataset="selectedDataset"
        />
      </section>
    </main>
  </div>
</template>

<style>
* {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  height: 100%;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background: #f0f2f5;
  overflow: hidden;
}

.app-container {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

/* 拖拽遮罩 */
.drag-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(66, 184, 131, 0.9);
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  animation: fadeIn 0.2s ease;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

.drag-overlay-content {
  text-align: center;
  color: white;
}

.drag-overlay-content .drop-icon {
  font-size: 80px;
  margin-bottom: 20px;
}

.drag-overlay-content p {
  font-size: 24px;
  font-weight: 600;
  margin: 0;
}

/* 顶部导航栏 */
.top-navbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 20px;
  background: white;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
  z-index: 100;
  flex-shrink: 0;
}

.navbar-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.navbar-brand .logo {
  font-size: 24px;
}

.navbar-brand .title {
  font-size: 18px;
  font-weight: 600;
  color: #333;
}

.navbar-center {
  flex: 1;
  display: flex;
  justify-content: center;
  align-items: center;
}

.loading-status {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #42b883;
  font-size: 14px;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid #e0e0e0;
  border-top-color: #42b883;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.file-status {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  background: #f0fff4;
  border-radius: 20px;
  font-size: 14px;
}

.file-status.empty {
  background: #f5f5f5;
  color: #999;
}

.file-status .status-icon {
  color: #42b883;
  font-weight: bold;
}

.file-status .filename {
  font-weight: 500;
  color: #333;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-status .file-meta {
  color: #666;
  font-size: 12px;
  padding-left: 8px;
  border-left: 1px solid #e0e0e0;
}

.navbar-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.file-input-label {
  display: flex;
  align-items: center;
  padding: 8px 16px;
  background: #42b883;
  color: white;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.2s;
}

.file-input-label:hover {
  background: #3aa876;
}

.file-input-label.loading {
  background: #ccc;
  cursor: not-allowed;
}

.file-input {
  display: none;
}

/* 错误提示条 */
.error-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 20px;
  background: #fff2f0;
  border-bottom: 1px solid #ffccc7;
  color: #cf1322;
  font-size: 14px;
  flex-shrink: 0;
}

.error-bar .close-error {
  margin-left: auto;
  background: none;
  border: none;
  font-size: 18px;
  cursor: pointer;
  color: #cf1322;
  padding: 0 4px;
}

/* 主内容区 */
.main-content {
  display: flex;
  flex: 1;
  overflow: hidden;
  gap: 12px;
  padding: 12px;
}

.main-content.has-error {
  padding-top: 6px;
}

/* 左侧边栏 */
.left-sidebar {
  flex: 1;
  width: 65%;
  min-width: 400px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* 右侧面板 */
.right-panel {
  width: 380px;
  min-width: 320px;
  max-width: 450px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

/* 响应式 */
@media (max-width: 1024px) {
  .left-sidebar {
    width: 60%;
  }
  .right-panel {
    width: 320px;
    min-width: 280px;
  }
}

@media (max-width: 768px) {
  .main-content {
    flex-direction: column;
    gap: 8px;
    padding: 8px;
  }
  
  .left-sidebar {
    width: 100%;
    height: 60%;
  }
  
  .right-panel {
    width: 100%;
    max-width: none;
    height: 40%;
  }
}
</style>
