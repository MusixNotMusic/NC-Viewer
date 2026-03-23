<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { H5Pro } from '../utils/h5Process/h5Pro';
import type { NcProInfoSimp, NcDataset, NcAttrInfo, DsProCateInfo, NcDimInfo } from '../utils/h5Process/types';

const emit = defineEmits<{
  (e: 'update:fileInfo', info: {
    fileInfo: NcProInfoSimp | null;
    dsKeys: string[];
    varMap: Record<string, NcDataset>;
    varDimMap: Record<number, NcDimInfo>;
  }): void;
}>()

const h5Pro = new H5Pro();
const isDragging = ref(false);
const isLoading = ref(false);
const errorMsg = ref('');
const fileInfo = ref<NcProInfoSimp | null>(null);
const selectedDataset = ref<NcDataset | null>(null);
const datasetAttrs = ref<NcAttrInfo[]>([]);
const fileAttrs = ref<NcAttrInfo[]>([]);
const datasetData = ref<any>(null);
const showProductTypeModal = ref(false);
const selectedProductType = ref<DsProCateInfo | null>(null);

// 拖拽计数器，用于处理子元素拖拽事件
let dragCounter = 0;

// 处理拖拽进入 - 全局
const handleDragEnter = (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
  dragCounter++;
  if (e.dataTransfer?.types.includes('Files')) {
    isDragging.value = true;
  }
};

// 处理拖拽悬停 - 全局
const handleDragOver = (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

// 处理拖拽离开 - 全局
const handleDragLeave = (e: DragEvent) => {
  e.preventDefault();
  e.stopPropagation();
  dragCounter--;
  if (dragCounter === 0) {
    isDragging.value = false;
  }
};

// 处理文件放置 - 全局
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
  emit('update:fileInfo', { fileInfo: null, dsKeys: [], varMap: {}, varDimMap: {} });
});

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
      emit('update:fileInfo', { fileInfo: null, dsKeys: [], varMap: {}, varDimMap: {} });
      return;
    }

    fileInfo.value = h5Pro.getInfo();
    emit('update:fileInfo', {
      fileInfo: fileInfo.value,
      dsKeys: h5Pro._dsKeys || [],
      varMap: h5Pro._varMap || {},
      varDimMap: h5Pro._varDimMap || {}
    });

    // 获取文件属性
    const fileAttrsResult = h5Pro.getFileAttrs();
    if (fileAttrsResult.status) {
      fileAttrs.value = fileAttrsResult.attrs;
    }

    console.log('instance ==>', h5Pro);
  } catch (err: any) {
    errorMsg.value = err.message || '解析失败';
    emit('update:fileInfo', { fileInfo: null, dsKeys: [], varMap: {}, varDimMap: {} });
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

// 打开产品类型弹窗
const openProductTypeModal = (cate: DsProCateInfo) => {
  selectedProductType.value = cate;
  showProductTypeModal.value = true;
};

// 关闭产品类型弹窗
const closeProductTypeModal = () => {
  showProductTypeModal.value = false;
  selectedProductType.value = null;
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
</script>

<template>
  <div class="nc-viewer">
    <h1>NC 文件查看器</h1>

    <!-- 全局拖拽遮罩 -->
    <div v-if="isDragging" class="drag-overlay">
      <div class="drag-overlay-content">
        <div class="drop-icon">📁</div>
        <p>释放以上传文件</p>
      </div>
    </div>

    <!-- 拖拽区域 -->
    <div class="drop-zone" :class="{ loading: isLoading }">
      <div v-if="isLoading" class="loading-text">
        正在解析文件...
      </div>
      <div v-else class="drop-content">
        <div class="drop-icon">📁</div>
        <p>拖拽 NC/HDF5 文件到页面任意位置</p>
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

    <!-- 产品类型列表 -->
    <div v-if="fileInfo && fileInfo.dsProCates.length > 0" class="product-types-section">
      <h2>🏷️ 产品类型 ({{ fileInfo.dsProCates.length }} 种)</h2>
      <div class="product-types-grid">
        <div
          v-for="cate in fileInfo.dsProCates"
          :key="cate.label"
          class="product-type-card"
          @click="openProductTypeModal(cate)"
        >
          <div class="product-type-name">{{ cate.label }}</div>
          <div class="product-type-info">
            <span class="product-id">ID: {{ cate.pid }}</span>
            <span class="dataset-count">{{ cate.options.length }} 个数据集</span>
          </div>
          <div class="view-details">点击查看详情 →</div>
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
          <div class="category-header">
            <h3>{{ cate.label }} (产品ID: {{ cate.pid }})</h3>
            <button class="view-type-btn" @click="openProductTypeModal(cate)">查看产品类型</button>
          </div>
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

    <!-- 产品类型详情弹窗 -->
    <div v-if="showProductTypeModal && selectedProductType" class="modal-overlay" @click="closeProductTypeModal">
      <div class="modal-content" @click.stop>
        <div class="modal-header">
          <h2>🏷️ 产品类型详情</h2>
          <button class="close-btn" @click="closeProductTypeModal">×</button>
        </div>
        <div class="modal-body">
          <div class="product-type-detail">
            <div class="detail-row">
              <span class="detail-label">产品名称:</span>
              <span class="detail-value">{{ selectedProductType.label }}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">产品ID:</span>
              <span class="detail-value product-id-tag">{{ selectedProductType.pid }}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">数据集数量:</span>
              <span class="detail-value">{{ selectedProductType.options.length }} 个</span>
            </div>
          </div>

          <h3 class="subsection-title">包含的数据集</h3>
          <div class="dataset-table-container">
            <table class="dataset-table">
              <thead>
                <tr>
                  <th>名称</th>
                  <th>长名称</th>
                  <th>数据类型</th>
                  <th>维度</th>
                  <th>形状</th>
                  <th>单位</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ds in selectedProductType.options" :key="ds.name" :class="{ 'default-row': ds.isDefault }">
                  <td class="name-cell">{{ ds.name }}</td>
                  <td>{{ ds.long_name }}</td>
                  <td><span class="type-badge">{{ ds.dataType }}</span></td>
                  <td>{{ ds.dimCnt }}</td>
                  <td>[{{ ds.shape.join(', ') }}]</td>
                  <td>{{ ds.units || '-' }}</td>
                  <td>
                    <button class="view-btn" @click="selectDataset(ds); closeProductTypeModal()">查看</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-if="selectedProductType.options.some(ds => ds.isDefault)" class="default-note">
            <span class="note-icon">⭐</span>
            <span>标记为默认的数据集是该产品类型的主要数据集</span>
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

/* 全局拖拽遮罩 */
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

.drop-zone:hover {
  border-color: #42b883;
  background: #f5f5f5;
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

/* 产品类型部分 */
.product-types-section {
  margin-top: 30px;
}

.product-types-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 15px;
  margin-top: 15px;
}

.product-type-card {
  padding: 20px;
  background: white;
  border: 2px solid #e0e0e0;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.3s ease;
}

.product-type-card:hover {
  border-color: #42b883;
  box-shadow: 0 4px 12px rgba(66, 184, 131, 0.2);
  transform: translateY(-2px);
}

.product-type-name {
  font-size: 18px;
  font-weight: 600;
  color: #333;
  margin-bottom: 10px;
}

.product-type-info {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
}

.product-id {
  background: #42b883;
  color: white;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.dataset-count {
  color: #666;
  font-size: 13px;
}

.view-details {
  color: #42b883;
  font-size: 13px;
  font-weight: 500;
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

.category-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.category-header h3 {
  margin: 0;
  color: #42b883;
  font-size: 16px;
}

.view-type-btn {
  padding: 6px 12px;
  background: #42b883;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.2s;
}

.view-type-btn:hover {
  background: #3aa876;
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

/* 弹窗样式 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.6);
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  animation: fadeIn 0.2s ease;
}

.modal-content {
  background: white;
  border-radius: 12px;
  width: 100%;
  max-width: 900px;
  max-height: 85vh;
  overflow: hidden;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  animation: slideUp 0.3s ease;
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateY(30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 24px;
  border-bottom: 1px solid #e0e0e0;
  background: #f9f9f9;
}

.modal-header h2 {
  margin: 0;
  font-size: 20px;
  color: #333;
  border: none;
}

.close-btn {
  width: 32px;
  height: 32px;
  border: none;
  background: #e0e0e0;
  border-radius: 50%;
  font-size: 20px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.close-btn:hover {
  background: #ff5252;
  color: white;
}

.modal-body {
  padding: 24px;
  overflow-y: auto;
  max-height: calc(85vh - 80px);
}

.product-type-detail {
  background: #f5f5f5;
  padding: 16px;
  border-radius: 8px;
  margin-bottom: 20px;
}

.detail-row {
  display: flex;
  padding: 8px 0;
  border-bottom: 1px solid #e0e0e0;
}

.detail-row:last-child {
  border-bottom: none;
}

.detail-label {
  width: 120px;
  font-weight: 600;
  color: #666;
}

.detail-value {
  flex: 1;
  color: #333;
}

.product-id-tag {
  background: #42b883;
  color: white;
  padding: 2px 10px;
  border-radius: 4px;
  font-weight: 600;
  display: inline-block;
}

.subsection-title {
  font-size: 16px;
  color: #555;
  margin: 20px 0 12px;
  padding-bottom: 8px;
  border-bottom: 2px solid #e0e0e0;
}

.dataset-table-container {
  overflow-x: auto;
}

.dataset-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.dataset-table th,
.dataset-table td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #e0e0e0;
}

.dataset-table th {
  background: #f0f0f0;
  font-weight: 600;
  color: #555;
  white-space: nowrap;
}

.dataset-table tr:hover {
  background: #f9f9f9;
}

.dataset-table .default-row {
  background: #f0fff4;
}

.dataset-table .default-row:hover {
  background: #e0f7e9;
}

.name-cell {
  font-weight: 600;
  color: #333;
}

.type-badge {
  background: #e3f2fd;
  color: #1976d2;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  white-space: nowrap;
}

.view-btn {
  padding: 4px 12px;
  background: #42b883;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.2s;
}

.view-btn:hover {
  background: #3aa876;
}

.default-note {
  margin-top: 16px;
  padding: 12px;
  background: #fff9e6;
  border: 1px solid #ffe082;
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #f57c00;
}

.note-icon {
  font-size: 16px;
}
</style>
