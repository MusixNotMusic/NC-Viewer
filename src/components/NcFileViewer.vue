<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { H5Pro } from '../utils/h5Process/h5Pro';
import type { NcProInfoSimp, NcDataset, NcAttrInfo } from '../utils/h5Process/types';

const h5Pro = new H5Pro();
const isDragging = ref(false);
const isLoading = ref(false);
const errorMsg = ref('');
const fileInfo = ref<NcProInfoSimp | null>(null);
const selectedDataset = ref<NcDataset | null>(null);
const datasetAttrs = ref<NcAttrInfo[]>([]);
const fileAttrs = ref<NcAttrInfo[]>([]);
const datasetData = ref<any>(null);

// 处理拖拽进入
const handleDragEnter = (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
  isDragging.value = true;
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
  isDragging.value = false;
};

// 处理文件放置
const handleDrop = async (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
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
  selectedDataset.value = null;
  datasetAttrs.value = [];
  fileAttrs.value = [];
  datasetData.value = null;

  try {
    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);

    const result = await h5Pro.parse(uint8Array, file.name);

    if (!result.status) {
      errorMsg.value = result.msg || '解析失败';
      return;
    }

    fileInfo.value = h5Pro.getInfo();

    // 获取文件属性
    const fileAttrsResult = h5Pro.getFileAttrs();
    if (fileAttrsResult.status) {
      fileAttrs.value = fileAttrsResult.attrs;
    }
  } catch (err: any) {
    errorMsg.value = err.message || '解析失败';
    console.error(err);
  } finally {
    isLoading.value = false;
  }
};

// 选择数据集
const selectDataset = (ds: NcDataset) => {
  selectedDataset.value = ds;

  // 获取数据集属性
  const attrsResult = h5Pro.getDsAttrs(ds.name);
  if (attrsResult.status) {
    datasetAttrs.value = attrsResult.attrs;
  }

  // 获取数据集数据
  const dataResult = h5Pro.getData(ds.name);
  if (dataResult.status) {
    datasetData.value = dataResult.data;
  }
};

// 格式化数值显示
const formatValue = (val: any): string => {
  if (val === null || val === undefined) return 'N/A';
  if (typeof val === 'number') {
    return Number.isInteger(val) ? val.toString() : val.toFixed(4);
  }
  return String(val);
};

// 格式化数组数据预览
const formatDataPreview = (data: any): string => {
  if (!data) return 'N/A';
  if (Array.isArray(data)) {
    if (data.length <= 10) return JSON.stringify(data);
    return JSON.stringify(data.slice(0, 10)) + ' ... (共 ' + data.length + ' 个元素)';
  }
  if (data instanceof Float32Array || data instanceof Float64Array ||
      data instanceof Int8Array || data instanceof Int16Array || data instanceof Int32Array ||
      data instanceof Uint8Array || data instanceof Uint16Array || data instanceof Uint32Array) {
    if (data.length <= 10) return `[${Array.from(data).join(', ')}]`;
    const preview = Array.from(data.slice(0, 10)).join(', ');
    return `[${preview} ...] (共 ${data.length} 个元素)`;
  }
  return String(data);
};

onUnmounted(() => {
  h5Pro.cleanUp();
});
</script>

<template>
  <div class="nc-viewer">
    <h1>NC 文件查看器</h1>

    <!-- 拖拽区域 -->
    <div
      class="drop-zone"
      :class="{ dragging: isDragging, loading: isLoading }"
      @dragenter="handleDragEnter"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
    >
      <div v-if="isLoading" class="loading-text">
        正在解析文件...
      </div>
      <div v-else class="drop-content">
        <div class="drop-icon">📁</div>
        <p>拖拽 NC/HDF5 文件到此处</p>
        <p class="sub-text">或</p>
        <label class="file-input-label">
          <input
            type="file"
            accept=".NC,.nc,.h5,.hdf5"
            @change="handleFileSelect"
            class="file-input"
          />
          点击选择文件
        </label>
      </div>
    </div>

    <!-- 错误信息 -->
    <div v-if="errorMsg" class="error-message">
      ❌ {{ errorMsg }}
    </div>

    <!-- 文件信息 -->
    <div v-if="fileInfo" class="file-info">
      <h2>📄 文件信息</h2>
      <div class="info-grid">
        <div class="info-item">
          <span class="label">站点ID:</span>
          <span class="value">{{ fileInfo.info.station_id || 'N/A' }}</span>
        </div>
        <div class="info-item">
          <span class="label">站点名称:</span>
          <span class="value">{{ fileInfo.info.station_name || 'N/A' }}</span>
        </div>
        <div class="info-item">
          <span class="label">产品名称:</span>
          <span class="value">{{ fileInfo.info.product_name || 'N/A' }}</span>
        </div>
        <div class="info-item">
          <span class="label">产品ID:</span>
          <span class="value">{{ fileInfo.info.product_id }}</span>
        </div>
        <div class="info-item">
          <span class="label">时间:</span>
          <span class="value">{{ fileInfo.info.time ? new Date(fileInfo.info.time).toLocaleString() : 'N/A' }}</span>
        </div>
        <div class="info-item">
          <span class="label">经度:</span>
          <span class="value">{{ formatValue(fileInfo.info.lon) }}</span>
        </div>
        <div class="info-item">
          <span class="label">纬度:</span>
          <span class="value">{{ formatValue(fileInfo.info.lat) }}</span>
        </div>
        <div class="info-item">
          <span class="label">高度:</span>
          <span class="value">{{ formatValue(fileInfo.info.height) }} m</span>
        </div>
        <div class="info-item">
          <span class="label">扫描模式:</span>
          <span class="value">{{ fileInfo.info.scan_mode || 'N/A' }}</span>
        </div>
        <div class="info-item">
          <span class="label">数据集数量:</span>
          <span class="value">{{ fileInfo.info.dsCount }}</span>
        </div>
      </div>
    </div>

    <!-- 数据集列表 -->
    <div v-if="fileInfo && fileInfo.dsProCates.length > 0" class="datasets-section">
      <h2>📊 数据集列表</h2>
      <div class="dataset-categories">
        <div
          v-for="cate in fileInfo.dsProCates"
          :key="cate.label"
          class="dataset-category"
        >
          <h3>{{ cate.label }} (产品ID: {{ cate.pid }})</h3>
          <div class="dataset-list">
            <div
              v-for="ds in cate.options"
              :key="ds.name"
              class="dataset-item"
              :class="{ active: selectedDataset?.name === ds.name }"
              @click="selectDataset(ds)"
            >
              <div class="dataset-name">{{ ds.name }}</div>
              <div class="dataset-info">
                <span>类型: {{ ds.dataset_type }}</span>
                <span>维度: {{ ds.dimCnt }}</span>
                <span>形状: [{{ ds.shape.join(', ') }}]</span>
                <span v-if="ds.isDefault" class="default-badge">默认</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 选中数据集的详细信息 -->
    <div v-if="selectedDataset" class="dataset-detail">
      <h2>🔍 数据集详情: {{ selectedDataset.name }}</h2>

      <div class="detail-section">
        <h3>基本信息</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="label">长名称:</span>
            <span class="value">{{ selectedDataset.long_name }}</span>
          </div>
          <div class="info-item">
            <span class="label">短名称:</span>
            <span class="value">{{ selectedDataset.short_name }}</span>
          </div>
          <div class="info-item">
            <span class="label">数据类型:</span>
            <span class="value">{{ selectedDataset.dataType }}</span>
          </div>
          <div class="info-item">
            <span class="label">维度数:</span>
            <span class="value">{{ selectedDataset.dimCnt }}</span>
          </div>
          <div class="info-item">
            <span class="label">形状:</span>
            <span class="value">[{{ selectedDataset.shape.join(', ') }}]</span>
          </div>
          <div class="info-item">
            <span class="label">单位:</span>
            <span class="value">{{ selectedDataset.units || 'N/A' }}</span>
          </div>
          <div class="info-item">
            <span class="label">缩放因子:</span>
            <span class="value">{{ selectedDataset.scale_factor }}</span>
          </div>
          <div class="info-item">
            <span class="label">偏移量:</span>
            <span class="value">{{ selectedDataset.add_offset }}</span>
          </div>
          <div class="info-item">
            <span class="label">缺失值:</span>
            <span class="value">{{ selectedDataset.missing_value }}</span>
          </div>
          <div class="info-item">
            <span class="label">有效范围:</span>
            <span class="value">
              {{ selectedDataset.valid_min !== null ? selectedDataset.valid_min : 'N/A' }} -
              {{ selectedDataset.valid_max !== null ? selectedDataset.valid_max : 'N/A' }}
            </span>
          </div>
          <div v-if="selectedDataset.elevation !== undefined" class="info-item">
            <span class="label">仰角:</span>
            <span class="value">{{ selectedDataset.elevation }}°</span>
          </div>
          <div v-if="selectedDataset.gate_len !== undefined" class="info-item">
            <span class="label">距离库长度:</span>
            <span class="value">{{ selectedDataset.gate_len }} m</span>
          </div>
        </div>
      </div>

      <!-- 数据预览 -->
      <div v-if="datasetData" class="detail-section">
        <h3>数据预览</h3>
        <pre class="data-preview">{{ formatDataPreview(datasetData) }}</pre>
      </div>

      <!-- 数据集属性 -->
      <div v-if="datasetAttrs.length > 0" class="detail-section">
        <h3>数据集属性 ({{ datasetAttrs.length }} 个)</h3>
        <table class="attrs-table">
          <thead>
            <tr>
              <th>名称</th>
              <th>类型</th>
              <th>数组大小</th>
              <th>值</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="attr in datasetAttrs" :key="attr.name">
              <td>{{ attr.name }}</td>
              <td>{{ attr.type }}</td>
              <td>{{ attr.arraySize }}</td>
              <td class="attr-value">{{ attr.value }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 文件属性 -->
    <div v-if="fileAttrs.length > 0" class="file-attrs-section">
      <h2>📋 文件全局属性 ({{ fileAttrs.length }} 个)</h2>
      <table class="attrs-table">
        <thead>
          <tr>
            <th>名称</th>
            <th>类型</th>
            <th>数组大小</th>
            <th>值</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="attr in fileAttrs" :key="attr.name">
            <td>{{ attr.name }}</td>
            <td>{{ attr.type }}</td>
            <td>{{ attr.arraySize }}</td>
            <td class="attr-value">{{ attr.value }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.nc-viewer {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

h1 {
  text-align: center;
  color: #333;
  margin-bottom: 30px;
}

h2 {
  color: #444;
  border-bottom: 2px solid #e0e0e0;
  padding-bottom: 10px;
  margin-top: 30px;
}

h3 {
  color: #555;
  margin-top: 20px;
}

/* 拖拽区域 */
.drop-zone {
  border: 3px dashed #ccc;
  border-radius: 12px;
  padding: 60px 20px;
  text-align: center;
  background: #f9f9f9;
  transition: all 0.3s ease;
  cursor: pointer;
}

.drop-zone.dragging {
  border-color: #42b883;
  background: #f0fff4;
}

.drop-zone.loading {
  border-color: #3498db;
  background: #f0f8ff;
}

.drop-icon {
  font-size: 48px;
  margin-bottom: 15px;
}

.drop-content p {
  margin: 10px 0;
  color: #666;
  font-size: 16px;
}

.sub-text {
  color: #999;
  font-size: 14px !important;
}

.file-input {
  display: none;
}

.file-input-label {
  display: inline-block;
  padding: 10px 24px;
  background: #42b883;
  color: white;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  transition: background 0.2s;
}

.file-input-label:hover {
  background: #3aa876;
}

.loading-text {
  color: #3498db;
  font-size: 18px;
}

/* 错误信息 */
.error-message {
  margin-top: 20px;
  padding: 15px;
  background: #fee;
  border: 1px solid #fcc;
  border-radius: 8px;
  color: #c33;
}

/* 信息网格 */
.info-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
  margin-top: 15px;
}

.info-item {
  display: flex;
  padding: 10px;
  background: #f5f5f5;
  border-radius: 6px;
}

.info-item .label {
  font-weight: 600;
  color: #666;
  min-width: 100px;
}

.info-item .value {
  color: #333;
  word-break: break-all;
}

/* 数据集部分 */
.datasets-section {
  margin-top: 30px;
}

.dataset-category {
  margin-bottom: 20px;
  padding: 15px;
  background: #fafafa;
  border-radius: 8px;
}

.dataset-category h3 {
  margin-top: 0;
  color: #42b883;
  font-size: 16px;
}

.dataset-list {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
}

.dataset-item {
  padding: 12px 16px;
  background: white;
  border: 2px solid #e0e0e0;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  min-width: 200px;
}

.dataset-item:hover {
  border-color: #42b883;
  box-shadow: 0 2px 8px rgba(66, 184, 131, 0.2);
}

.dataset-item.active {
  border-color: #42b883;
  background: #f0fff4;
}

.dataset-name {
  font-weight: 600;
  color: #333;
  margin-bottom: 5px;
}

.dataset-info {
  font-size: 12px;
  color: #666;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.default-badge {
  background: #42b883;
  color: white;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 11px;
}

/* 数据集详情 */
.dataset-detail {
  margin-top: 30px;
  padding: 20px;
  background: #fafafa;
  border-radius: 8px;
}

.detail-section {
  margin-top: 20px;
}

.data-preview {
  background: #2d2d2d;
  color: #f8f8f2;
  padding: 15px;
  border-radius: 6px;
  overflow-x: auto;
  font-size: 13px;
  line-height: 1.5;
  max-height: 300px;
  overflow-y: auto;
}

/* 属性表格 */
.attrs-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 10px;
  font-size: 13px;
}

.attrs-table th,
.attrs-table td {
  padding: 10px;
  text-align: left;
  border-bottom: 1px solid #e0e0e0;
}

.attrs-table th {
  background: #f0f0f0;
  font-weight: 600;
  color: #555;
}

.attrs-table tr:hover {
  background: #f9f9f9;
}

.attr-value {
  max-width: 400px;
  word-break: break-all;
  font-family: monospace;
  font-size: 12px;
}

/* 文件属性部分 */
.file-attrs-section {
  margin-top: 30px;
}
</style>
