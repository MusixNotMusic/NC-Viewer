<script setup lang="ts">
import type { NcProInfoSimp, NcAttrInfo, NcDataset } from '../utils/h5Process/types';

const props = defineProps<{
  fileInfo: NcProInfoSimp | null;
  fileAttrs: NcAttrInfo[];
  selectedDataset: NcDataset | null;
}>();

const formatValue = (val: any): string => {
  if (val === null || val === undefined) return 'N/A';
  if (typeof val === 'number') {
    return Number.isInteger(val) ? val.toString() : val.toFixed(4);
  }
  return String(val);
};

const formatDate = (dateStr: string): string => {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleString('zh-CN');
  } catch {
    return dateStr;
  }
};
</script>

<template>
  <div class="file-info-panel">
    <!-- 空状态 -->
    <div v-if="!fileInfo" class="empty-state">
      <div class="empty-icon">📂</div>
      <h3>暂无文件数据</h3>
      <p>请从顶部导航栏选择或拖拽 NC/HDF5 文件</p>
    </div>

    <template v-else>
      <!-- 文件基本信息 -->
      <div class="panel-section">
        <h2 class="section-title">
          <span class="icon">📄</span>
          文件信息
        </h2>
        <div class="info-grid">
          <div class="info-item">
            <span class="label">产品名称</span>
            <span class="value">{{ fileInfo.info.product_name || 'N/A' }}</span>
          </div>
          <div class="info-item">
            <span class="label">产品ID</span>
            <span class="value id-tag">{{ fileInfo.info.product_id }}</span>
          </div>
          <div class="info-item">
            <span class="label">站点ID</span>
            <span class="value">{{ fileInfo.info.station_id || 'N/A' }}</span>
          </div>
          <div class="info-item">
            <span class="label">站点名称</span>
            <span class="value">{{ fileInfo.info.station_name || 'N/A' }}</span>
          </div>
          <div class="info-item">
            <span class="label">时间</span>
            <span class="value">{{ formatDate(fileInfo.info.time) }}</span>
          </div>
          <div class="info-item">
            <span class="label">扫描模式</span>
            <span class="value mode-tag">{{ fileInfo.info.scan_mode || 'N/A' }}</span>
          </div>
          <div class="info-item">
            <span class="label">经度</span>
            <span class="value">{{ formatValue(fileInfo.info.lon) }}°</span>
          </div>
          <div class="info-item">
            <span class="label">纬度</span>
            <span class="value">{{ formatValue(fileInfo.info.lat) }}°</span>
          </div>
          <div class="info-item">
            <span class="label">高度</span>
            <span class="value">{{ formatValue(fileInfo.info.height) }} m</span>
          </div>
          <div class="info-item">
            <span class="label">数据集数量</span>
            <span class="value count-tag">{{ fileInfo.info.dsCount }}</span>
          </div>
        </div>
      </div>

      <!-- 选中的数据集详情 -->
      <div v-if="selectedDataset" class="panel-section dataset-detail">
        <h2 class="section-title">
          <span class="icon">🔍</span>
          选中数据集详情
        </h2>
        <div class="detail-card">
          <div class="detail-header">
            <span class="dataset-name">{{ selectedDataset.name }}</span>
            <span v-if="selectedDataset.isDefault" class="default-badge">默认</span>
            <span class="type-badge" :class="'type-' + selectedDataset.dataset_type.toLowerCase()">
              {{ selectedDataset.dataset_type }}
            </span>
          </div>
          <div class="detail-grid">
            <div class="detail-item">
              <span class="label">长名称</span>
              <span class="value">{{ selectedDataset.long_name }}</span>
            </div>
            <div class="detail-item">
              <span class="label">数据类型</span>
              <span class="value">{{ selectedDataset.dataType }}</span>
            </div>
            <div class="detail-item">
              <span class="label">形状</span>
              <span class="value shape">[{{ selectedDataset.shape.join(', ') }}]</span>
            </div>
            <div class="detail-item">
              <span class="label">单位</span>
              <span class="value">{{ selectedDataset.units || 'N/A' }}</span>
            </div>
            <div class="detail-item">
              <span class="label">缩放因子</span>
              <span class="value">{{ formatValue(selectedDataset.scale_factor) }}</span>
            </div>
            <div class="detail-item">
              <span class="label">偏移量</span>
              <span class="value">{{ formatValue(selectedDataset.add_offset) }}</span>
            </div>
            <div class="detail-item">
              <span class="label">缺失值</span>
              <span class="value">{{ formatValue(selectedDataset.missing_value) }}</span>
            </div>
            <div class="detail-item">
              <span class="label">有效范围</span>
              <span class="value">
                {{ formatValue(selectedDataset.valid_min) }} ~ {{ formatValue(selectedDataset.valid_max) }}
              </span>
            </div>
            <div v-if="selectedDataset.elevation !== undefined && selectedDataset.elevation !== 0" class="detail-item">
              <span class="label">仰角</span>
              <span class="value">{{ selectedDataset.elevation }}°</span>
            </div>
            <div v-if="selectedDataset.gate_len !== undefined && selectedDataset.gate_len !== 0" class="detail-item">
              <span class="label">距离库</span>
              <span class="value">{{ selectedDataset.gate_len }}m × {{ selectedDataset.gates_num }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 文件全局属性 -->
      <div v-if="fileAttrs.length > 0" class="panel-section attrs-section">
        <h2 class="section-title">
          <span class="icon">📋</span>
          文件全局属性
          <span class="count">({{ fileAttrs.length }})</span>
        </h2>
        <div class="attrs-table-wrapper">
          <table class="attrs-table">
            <thead>
              <tr>
                <th class="col-name">名称</th>
                <th class="col-type">类型</th>
                <th class="col-value">值</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="attr in fileAttrs" :key="attr.name">
                <td class="col-name" :title="attr.name">{{ attr.name }}</td>
                <td class="col-type">{{ attr.type }}</td>
                <td class="col-value" :title="attr.value">{{ attr.value }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.file-info-panel {
  background: white;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  height: 100%;
  overflow-y: auto;
  padding: 20px;
}

/* 空状态 */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  text-align: center;
  color: #999;
  padding: 40px;
}

.empty-icon {
  font-size: 64px;
  margin-bottom: 16px;
  opacity: 0.5;
}

.empty-state h3 {
  margin: 0 0 8px;
  font-size: 18px;
  color: #666;
}

.empty-state p {
  margin: 0;
  font-size: 14px;
}

/* 面板区块 */
.panel-section {
  margin-bottom: 24px;
}

.panel-section:last-child {
  margin-bottom: 0;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 16px;
  padding-bottom: 12px;
  border-bottom: 2px solid #f0f0f0;
  font-size: 16px;
  color: #333;
}

.section-title .icon {
  font-size: 18px;
}

.section-title .count {
  font-size: 13px;
  color: #999;
  font-weight: normal;
}

/* 信息网格 */
.info-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 12px;
}

.info-item {
  display: flex;
  flex-direction: column;
  padding: 12px;
  background: #f8f9fa;
  border-radius: 8px;
}

.info-item .label {
  font-size: 12px;
  color: #666;
  margin-bottom: 4px;
}

.info-item .value {
  font-size: 14px;
  color: #333;
  font-weight: 500;
}

.id-tag {
  display: inline-block;
  background: #42b883;
  color: white;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  width: fit-content;
}

.mode-tag {
  display: inline-block;
  background: #e3f2fd;
  color: #1976d2;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  width: fit-content;
}

.count-tag {
  display: inline-block;
  background: #f3e5f5;
  color: #7b1fa2;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  width: fit-content;
}

/* 数据集详情卡片 */
.dataset-detail {
  margin-top: 8px;
}

.detail-card {
  background: #f8f9fa;
  border-radius: 10px;
  padding: 16px;
  border-left: 4px solid #42b883;
}

.detail-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e0e0e0;
}

.dataset-name {
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 15px;
  font-weight: 600;
  color: #333;
}

.default-badge {
  background: #42b883;
  color: white;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 4px;
}

.type-badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 4px;
  background: #e0e0e0;
  color: #666;
}

.type-radial {
  background: #e3f2fd;
  color: #1976d2;
}

.type-grid {
  background: #e8f5e9;
  color: #388e3c;
}

.type-json {
  background: #fff3e0;
  color: #f57c00;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}

.detail-item {
  display: flex;
  flex-direction: column;
}

.detail-item .label {
  font-size: 11px;
  color: #888;
  margin-bottom: 2px;
}

.detail-item .value {
  font-size: 13px;
  color: #333;
}

.detail-item .shape {
  font-family: monospace;
  background: white;
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 12px;
}

/* 属性表格 */
.attrs-section {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.attrs-table-wrapper {
  flex: 1;
  overflow: auto;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
}

.attrs-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.attrs-table th,
.attrs-table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid #e0e0e0;
}

.attrs-table th {
  background: #f5f5f5;
  font-weight: 600;
  color: #555;
  position: sticky;
  top: 0;
  z-index: 1;
}

.attrs-table tbody tr:hover {
  background: #f9f9f9;
}

.attrs-table tbody tr:last-child td {
  border-bottom: none;
}

.col-name {
  width: 30%;
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.col-type {
  width: 15%;
  color: #666;
  font-size: 12px;
}

.col-value {
  width: 55%;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: monospace;
  font-size: 12px;
  color: #333;
}

/* 滚动条样式 */
.file-info-panel::-webkit-scrollbar {
  width: 6px;
}

.file-info-panel::-webkit-scrollbar-track {
  background: transparent;
}

.file-info-panel::-webkit-scrollbar-thumb {
  background: #ddd;
  border-radius: 3px;
}

.file-info-panel::-webkit-scrollbar-thumb:hover {
  background: #bbb;
}

.attrs-table-wrapper::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.attrs-table-wrapper::-webkit-scrollbar-thumb {
  background: #ddd;
  border-radius: 3px;
}

.attrs-table-wrapper::-webkit-scrollbar-thumb:hover {
  background: #bbb;
}
</style>
