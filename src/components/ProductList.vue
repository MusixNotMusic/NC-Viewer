<script setup lang="ts">
import { ref, computed, nextTick } from 'vue';
import { DynamicScroller, DynamicScrollerItem, RecycleScroller } from 'vue-virtual-scroller';
import 'vue-virtual-scroller/dist/vue-virtual-scroller.css';
import type { NcProInfoSimp, NcDataset, NcDimInfo } from '../utils/h5Process/types';

type DsKeysItem = {
  key: string;
  index: number;
  type: 'dataset' | 'dim' | 'crs' | 'other';
  ds: NcDataset | null;
  dim: NcDimInfo | null;
  id: string;
};

const props = defineProps<{
  fileInfo: NcProInfoSimp | null;
  /** h5Pro 的 _dsKeys 字段 - 数据集键名列表 */
  dsKeys?: string[];
  /** h5Pro 的 _varMap 字段 - 数据集名称到 NcDataset 的映射 */
  varMap?: Record<string, NcDataset>;
  /** h5Pro 的 _varDimMap 字段 - 维度ID到 NcDimInfo 的映射 */
  varDimMap?: Record<number, NcDimInfo>;
}>();

const emit = defineEmits<{
  (e: 'selectDataset', ds: NcDataset): void;
  (e: 'selectDim', dim: NcDimInfo): void;
}>();

// 搜索关键词
const searchKeyword = ref('');
// 当前选中的项
const selectedKey = ref<string>('');
// 视图模式: 'cate' = 按产品分类, 'keys' = 按 _dsKeys 原始列表
const viewMode = ref<'cate' | 'keys'>('keys');
// 是否显示维度values的详情
const showDimValues = ref<Record<string, boolean>>({});
// 虚拟列表引用
const scrollerRef = ref<InstanceType<typeof DynamicScroller> | null>(null);

// 根据 _varDimMap 查找维度信息（通过名称）
const findDimByName = (name: string): NcDimInfo | null => {
  if (!props.varDimMap) return null;
  for (const dimId in props.varDimMap) {
    const dim = props.varDimMap[dimId];
    if (dim.name === name) return dim;
  }
  return null;
};

// 构建 _dsKeys 完整信息列表
const dsKeysItems = computed((): DsKeysItem[] => {
  const result: DsKeysItem[] = [];
  
  if (!props.dsKeys) return result;
  
  props.dsKeys.forEach((key, index) => {
    // 1. 检查是否是数据集（在 varMap 中）
    const ds = props.varMap?.[key] || null;
    if (ds) {
      result.push({ key, index, type: 'dataset', ds, dim: null, id: `ds-${key}` });
      return;
    }
    
    // 2. 检查是否是维度变量（在 varDimMap 中）
    const dim = findDimByName(key);
    if (dim) {
      result.push({ key, index, type: 'dim', ds: null, dim, id: `dim-${key}` });
      return;
    }
    
    // 3. 检查是否是 CRS
    if (key === 'crs') {
      result.push({ key, index, type: 'crs', ds: null, dim: null, id: `crs-${key}` });
      return;
    }
    
    // 4. 其他类型
    result.push({ key, index, type: 'other', ds: null, dim: null, id: `other-${key}` });
  });
  
  return result;
});

// 过滤后的 _dsKeys 列表
const filteredDsKeys = computed(() => {
  if (!searchKeyword.value) return dsKeysItems.value;
  
  const keyword = searchKeyword.value.toLowerCase();
  return dsKeysItems.value.filter(item => {
    // 匹配键名
    if (item.key.toLowerCase().includes(keyword)) return true;
    // 匹配数据集信息
    if (item.ds) {
      return (
        item.ds.long_name?.toLowerCase().includes(keyword) ||
        item.ds.short_name?.toLowerCase().includes(keyword) ||
        item.ds.product_id?.toString().includes(keyword)
      );
    }
    // 匹配维度信息
    if (item.dim) {
      return (
        item.dim.long_name?.toLowerCase().includes(keyword) ||
        item.dim.short_name?.toLowerCase().includes(keyword) ||
        item.dim.units?.toLowerCase().includes(keyword)
      );
    }
    return false;
  });
});

// 过滤后的产品分类列表
const filteredCates = computed(() => {
  if (!props.fileInfo) return [];
  if (!searchKeyword.value) return props.fileInfo.dsProCates;
  
  const keyword = searchKeyword.value.toLowerCase();
  return props.fileInfo.dsProCates.filter(cate => 
    cate.label.toLowerCase().includes(keyword) ||
    cate.pid.toString().includes(keyword) ||
    cate.options.some(ds => ds.name.toLowerCase().includes(keyword))
  );
});

// 选择数据集
const selectDataset = (ds: NcDataset) => {
  selectedKey.value = ds.name;
  emit('selectDataset', ds);
};

// 选择维度变量
const selectDim = (dim: NcDimInfo) => {
  selectedKey.value = dim.name;
  emit('selectDim', dim);
};

// 切换维度 values 显示
const toggleDimValues = (item: DsKeysItem) => {
  const key = item.key;
  showDimValues.value[key] = !showDimValues.value[key];
  // 高度变化后，通知虚拟列表更新
  nextTick(() => {
    scrollerRef.value?.forceUpdate();
  });
};

// 格式化数值显示
const formatValue = (val: any): string => {
  if (val === null || val === undefined) return 'N/A';
  if (typeof val === 'number') {
    return Number.isInteger(val) ? val.toString() : val.toFixed(4);
  }
  return String(val);
};

// 格式化维度 values 预览
const formatDimValuesPreview = (values: number[]): string => {
  if (!values || values.length === 0) return '[]';
  if (values.length <= 5) return `[${values.join(', ')}]`;
  return `[${values.slice(0, 5).join(', ')}, ... +${values.length - 5} more]`;
};

// 获取数据集类型的样式
const getDatasetTypeClass = (type: string): string => {
  const typeMap: Record<string, string> = {
    'Radial': 'type-radial',
    'Grid': 'type-grid',
    'Json': 'type-json',
    'None': 'type-none'
  };
  return typeMap[type] || 'type-default';
};

// 清空搜索
const clearSearch = () => {
  searchKeyword.value = '';
};

// 切换视图模式
const switchMode = (mode: 'cate' | 'keys') => {
  viewMode.value = mode;
  // 清空选中状态
  selectedKey.value = '';
  showDimValues.value = {};
};

// 获取类型标签
const getTypeLabel = (type: string): string => {
  const labels: Record<string, string> = {
    'dataset': '数据集',
    'dim': '维度',
    'crs': '坐标系',
    'other': '其他'
  };
  return labels[type] || type;
};

// 获取类型样式
const getTypeClass = (type: string): string => {
  const classes: Record<string, string> = {
    'dataset': 'type-dataset',
    'dim': 'type-dim',
    'crs': 'type-crs',
    'other': 'type-other'
  };
  return classes[type] || '';
};
</script>

<template>
  <div class="product-list">
    <h2>📦 产品列表</h2>
    
    <!-- 视图模式切换 -->
    <div class="view-mode-tabs">
      <button 
        class="mode-btn" 
        :class="{ active: viewMode === 'keys' }"
        @click="switchMode('keys')"
      >
        按 _dsKeys ({{ dsKeys?.length || 0 }})
      </button>
      <button 
        class="mode-btn" 
        :class="{ active: viewMode === 'cate' }"
        @click="switchMode('cate')"
      >
        按产品分类
      </button>
    </div>
    
    <!-- 搜索栏 -->
    <div class="search-bar">
      <input
        v-model="searchKeyword"
        type="text"
        placeholder="搜索名称、ID..."
        class="search-input"
      />
      <button v-if="searchKeyword" class="clear-btn" @click="clearSearch">×</button>
    </div>

    <!-- 统计信息 -->
    <div v-if="dsKeys || fileInfo" class="stats-info">
      <template v-if="viewMode === 'keys' && dsKeys">
        <span class="stat-item">
          <strong>{{ dsKeys.length }}</strong> 个 _dsKeys
        </span>
        <span class="stat-item">
          <strong>{{ Object.keys(varMap || {}).length }}</strong> 个数据集
        </span>
        <span class="stat-item">
          <strong>{{ Object.keys(varDimMap || {}).length }}</strong> 个维度
        </span>
        <span v-if="filteredDsKeys.length !== dsKeys.length" class="stat-item filter-info">
          显示 {{ filteredDsKeys.length }} 个
        </span>
      </template>
      <template v-if="viewMode === 'cate' && fileInfo">
        <span class="stat-item">
          <strong>{{ fileInfo.dsProCates.length }}</strong> 种产品类型
        </span>
        <span class="stat-item">
          <strong>{{ fileInfo.info.dsCount }}</strong> 个数据集
        </span>
      </template>
    </div>

    <!-- ===== 按 _dsKeys 视图（虚拟列表） ===== -->
    <div v-if="viewMode === 'keys'" class="dskeys-view">
      <div v-if="dsKeys && dsKeys.length > 0" class="dskeys-section">
        <!-- 虚拟滚动列表 -->
        <DynamicScroller
          ref="scrollerRef"
          :items="filteredDsKeys"
          :min-item-size="60"
          key-field="id"
          class="dskeys-scroller"
        >
          <template #default="{ item, index, active }">
            <DynamicScrollerItem
              :item="item"
              :active="active"
              :size-dependencies="[
                item.key,
                showDimValues[item.key],
                item.dim?.values?.length
              ]"
              :data-index="index"
            >
              <div
                class="dskey-item"
                :class="{ 
                  'is-selected': selectedKey === item.key,
                  [`type-${item.type}`]: true
                }"
              >
                <!-- 头部信息 -->
                <div 
                  class="dskey-header" 
                  @click="item.ds ? selectDataset(item.ds) : (item.dim ? selectDim(item.dim) : null)"
                >
                  <span class="dskey-index">{{ item.index + 1 }}</span>
                  <code class="dskey-name">{{ item.key }}</code>
                  <span class="dskey-type" :class="getTypeClass(item.type)">
                    {{ getTypeLabel(item.type) }}
                  </span>
                  
                  <!-- 数据集标签 -->
                  <template v-if="item.ds">
                    <span v-if="item.ds.isDefault" class="badge default">默认</span>
                    <span class="badge pid">PID:{{ item.ds.product_id }}</span>
                  </template>
                  
                  <!-- 维度标签 -->
                  <template v-if="item.dim">
                    <span class="badge dim">ID:{{ item.dim.id }}</span>
                    <span class="badge count">{{ item.dim.values?.length || 0 }} 值</span>
                  </template>
                </div>
                
                <!-- 数据集详情 -->
                <div v-if="item.ds" class="dskey-detail dataset-detail">
                  <div class="detail-row">
                    <span class="detail-label">长名称:</span>
                    <span class="detail-value">{{ item.ds.long_name }}</span>
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">数据类型:</span>
                    <span class="detail-value">
                      <span class="type-tag" :class="getDatasetTypeClass(item.ds.dataset_type)">
                        {{ item.ds.dataset_type }}
                      </span>
                      {{ item.ds.dataType }}
                    </span>
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">形状:</span>
                    <span class="detail-value shape">[{{ item.ds.shape.join(', ') }}]</span>
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">单位:</span>
                    <span class="detail-value">{{ item.ds.units || 'N/A' }}</span>
                  </div>
                </div>
                
                <!-- 维度详情 - 显示 values -->
                <div v-if="item.dim" class="dskey-detail dim-detail">
                  <div class="detail-row">
                    <span class="detail-label">长名称:</span>
                    <span class="detail-value">{{ item.dim.long_name }}</span>
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">单位:</span>
                    <span class="detail-value">{{ item.dim.units || 'N/A' }}</span>
                  </div>
                  <div class="detail-row">
                    <span class="detail-label">短名称:</span>
                    <span class="detail-value">{{ item.dim.short_name }}</span>
                  </div>
                  
                  <!-- values 显示 -->
                  <div class="detail-row values-row">
                    <span class="detail-label">Values:</span>
                    <div class="values-content">
                      <code class="values-preview">{{ formatDimValuesPreview(item.dim.values) }}</code>
                      <button 
                        class="toggle-btn"
                        @click.stop="toggleDimValues(item)"
                      >
                        {{ showDimValues[item.key] ? '收起' : '展开' }}
                      </button>
                    </div>
                  </div>
                  
                  <!-- 完整 values 表格（虚拟列表） -->
                  <div v-if="showDimValues[item.key] && item.dim.values" class="values-full">
                    <div class="values-table-header">
                      <span class="header-cell idx">索引</span>
                      <span class="header-cell val">Value ({{ item.dim.values.length }} 个)</span>
                    </div>
                    <RecycleScroller
                      class="values-scroller"
                      :items="Array.from(item.dim.values).map((v, i) => ({ id: i, value: v, index: i }))"
                      :item-size="32"
                      key-field="id"
                      v-slot="{ item: valItem }"
                    >
                      <div class="values-table-row">
                        <span class="row-cell idx">{{ valItem.index }}</span>
                        <span class="row-cell val">{{ formatValue(valItem.value) }}</span>
                      </div>
                    </RecycleScroller>
                  </div>
                </div>
                
                <!-- CRS 详情 -->
                <div v-if="item.type === 'crs'" class="dskey-detail crs-detail">
                  <div class="detail-row">
                    <span class="detail-label">说明:</span>
                    <span class="detail-value">坐标参考系 (Coordinate Reference System)</span>
                  </div>
                </div>
              </div>
            </DynamicScrollerItem>
          </template>
        </DynamicScroller>
      </div>

      <!-- 搜索无结果提示 -->
      <div v-else-if="dsKeys && dsKeys.length > 0 && filteredDsKeys.length === 0" class="no-data">
        <p>没有找到匹配的 _dsKeys</p>
        <p class="sub-hint">请尝试其他搜索关键词</p>
      </div>

      <!-- 无 dsKeys 提示 -->
      <div v-else-if="!dsKeys || dsKeys.length === 0" class="no-data">
        <p>暂无 _dsKeys 数据</p>
        <p class="sub-hint">当前文件没有可显示的数据集键名</p>
      </div>
    </div>

    <!-- ===== 按产品分类视图 ===== -->
    <div v-else-if="viewMode === 'cate'" class="cate-view">
      <div v-if="fileInfo && filteredCates.length > 0" class="cate-list">
        <div
          v-for="cate in filteredCates"
          :key="cate.label"
          class="cate-section"
        >
          <div class="cate-header">
            <div class="cate-title">
              <span class="cate-name">{{ cate.label }}</span>
              <span class="cate-pid">ID: {{ cate.pid }}</span>
            </div>
            <span class="cate-count">{{ cate.options.length }} 个数据集</span>
          </div>
          
          <div class="datasets-grid">
            <div
              v-for="ds in cate.options"
              :key="ds.name"
              class="dataset-card"
              :class="{ 
                active: selectedKey === ds.name,
                'is-default': ds.isDefault 
              }"
              @click="selectDataset(ds)"
            >
              <div class="card-header">
                <span class="ds-name">{{ ds.name }}</span>
                <span class="ds-type-badge" :class="getDatasetTypeClass(ds.dataset_type)">
                  {{ ds.dataset_type }}
                </span>
                <span v-if="ds.isDefault" class="default-tag">默认</span>
              </div>
              
              <div class="card-body">
                <div class="info-row">
                  <span class="info-label">长名称:</span>
                  <span class="info-value" :title="ds.long_name">{{ ds.long_name }}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">数据类型:</span>
                  <span class="info-value">{{ ds.dataType }}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">形状:</span>
                  <span class="info-value shape-value">[{{ ds.shape.join(', ') }}]</span>
                </div>
                <div class="info-row">
                  <span class="info-label">单位:</span>
                  <span class="info-value">{{ ds.units || 'N/A' }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 搜索无结果提示 -->
      <div v-else-if="fileInfo && fileInfo.dsProCates.length > 0 && filteredCates.length === 0" class="no-data">
        <p>没有找到匹配的产品</p>
        <p class="sub-hint">请尝试其他搜索关键词</p>
      </div>

      <!-- 无产品数据提示 -->
      <div v-else-if="fileInfo && fileInfo.dsProCates.length === 0" class="no-data">
        <p>暂无产品数据</p>
        <p class="sub-hint">当前文件没有可显示的产品分类</p>
      </div>
    </div>

    <!-- 未加载文件提示 -->
    <div v-if="!fileInfo && !dsKeys" class="no-file">
      <p>📂 请先加载 NC/HDF5 文件</p>
      <p class="sub-hint">拖拽文件到页面或点击选择文件</p>
    </div>
    
    <!-- 加载中提示（有fileInfo但无dsKeys，可能是旧数据） -->
    <div v-else-if="fileInfo && (!dsKeys || dsKeys.length === 0) && viewMode === 'keys'" class="no-data">
      <p>⏳ 数据加载中...</p>
    </div>
  </div>
</template>

<style scoped>
.product-list {
  background: white;
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.product-list h2 {
  margin: 0 0 12px;
  color: #333;
  font-size: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

/* 视图模式切换 */
.view-mode-tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
  padding: 3px;
  background: #f5f5f5;
  border-radius: 6px;
  flex-shrink: 0;
}

.mode-btn {
  flex: 1;
  padding: 8px 12px;
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
  color: #666;
  transition: all 0.2s;
}

.mode-btn:hover {
  background: rgba(255, 255, 255, 0.5);
}

.mode-btn.active {
  background: white;
  color: #42b883;
  font-weight: 600;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

/* 搜索栏 */
.search-bar {
  position: relative;
  margin-bottom: 12px;
  flex-shrink: 0;
}

.search-input {
  width: 100%;
  padding: 10px 36px 10px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  font-size: 13px;
  transition: border-color 0.2s;
  box-sizing: border-box;
}

.search-input:focus {
  outline: none;
  border-color: #42b883;
}

.clear-btn {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  background: #e0e0e0;
  border: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #666;
  transition: all 0.2s;
}

.clear-btn:hover {
  background: #ff5252;
  color: white;
}

/* 统计信息 */
.stats-info {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  padding: 8px 12px;
  background: #f8f9fa;
  border-radius: 6px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.stat-item {
  color: #666;
  font-size: 12px;
}

.stat-item strong {
  color: #42b883;
  font-size: 14px;
  margin-right: 2px;
}

.stat-item.filter-info {
  color: #ff9800;
  margin-left: auto;
}

/* ===== _dsKeys 视图样式（虚拟列表） ===== */
.dskeys-view {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.dskeys-section {
  flex: 1;
  min-height: 0;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.dskeys-scroller {
  flex: 1;
}

.dskey-item {
  border-bottom: 1px solid #e0e0e0;
  transition: all 0.2s;
}

.dskey-item:last-child {
  border-bottom: none;
}

.dskey-item:hover {
  background: rgba(66, 184, 131, 0.03);
}

.dskey-item.is-selected {
  background: #e8f5e9;
  border-left: 3px solid #42b883;
}

.dskey-item.type-dim {
  background: #fafafa;
}

.dskey-item.type-dim:hover {
  background: #f3e5f5;
}

.dskey-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  cursor: pointer;
  transition: background 0.2s;
}

.dskey-header:hover {
  background: rgba(66, 184, 131, 0.05);
}

.dskey-index {
  color: #999;
  font-size: 12px;
  min-width: 30px;
  text-align: right;
}

.dskey-name {
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 13px;
  color: #333;
  background: #f5f5f5;
  padding: 4px 8px;
  border-radius: 4px;
  flex: 1;
}

.dskey-type {
  font-size: 11px;
  padding: 3px 10px;
  border-radius: 12px;
  font-weight: 500;
}

.type-dataset {
  background: #e3f2fd;
  color: #1976d2;
}

.type-dim {
  background: #f3e5f5;
  color: #7b1fa2;
}

.type-crs {
  background: #fff3e0;
  color: #f57c00;
}

.type-other {
  background: #f5f5f5;
  color: #666;
}

.badge {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
}

.badge.default {
  background: #42b883;
  color: white;
}

.badge.pid {
  background: #e0e0e0;
  color: #666;
}

.badge.dim {
  background: #ce93d8;
  color: white;
}

.badge.count {
  background: #e0e0e0;
  color: #666;
}

/* 详情区域 */
.dskey-detail {
  padding: 12px 16px 16px 58px;
  border-top: 1px dashed #e0e0e0;
  background: rgba(0, 0, 0, 0.02);
}

.detail-row {
  display: flex;
  padding: 4px 0;
  font-size: 13px;
}

.detail-label {
  color: #666;
  min-width: 80px;
  flex-shrink: 0;
}

.detail-value {
  color: #333;
  flex: 1;
  word-break: break-word;
}

.detail-value.shape {
  font-family: monospace;
  background: #f0f0f0;
  padding: 2px 6px;
  border-radius: 3px;
  display: inline-block;
}

.type-tag {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 3px;
  background: #e0e0e0;
  color: #666;
  margin-right: 6px;
}

/* Values 显示 */
.values-row {
  align-items: flex-start;
}

.values-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.values-preview {
  font-family: monospace;
  font-size: 12px;
  background: #f5f5f5;
  padding: 8px 12px;
  border-radius: 4px;
  color: #333;
  word-break: break-word;
}

.toggle-btn {
  align-self: flex-start;
  padding: 4px 12px;
  background: transparent;
  border: 1px solid #42b883;
  color: #42b883;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.toggle-btn:hover {
  background: #42b883;
  color: white;
}

.values-full {
  margin-top: 12px;
  height: 300px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  background: white;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.values-table-header {
  display: flex;
  padding: 10px 12px;
  background: #f5f5f5;
  font-weight: 600;
  color: #555;
  font-size: 12px;
  border-bottom: 1px solid #e0e0e0;
  flex-shrink: 0;
}

.values-scroller {
  flex: 1;
  overflow-y: auto;
}

.values-scroller :deep(.vue-recycle-scroller__item-wrapper) {
  overflow-x: hidden;
}

.values-table-row {
  display: flex;
  padding: 0 12px;
  height: 32px;
  align-items: center;
  font-size: 12px;
  border-bottom: 1px solid #f0f0f0;
  box-sizing: border-box;
}

.values-table-row:hover {
  background: #f9f9f9;
}

.header-cell,
.row-cell {
  font-family: 'Consolas', 'Monaco', monospace;
}

.header-cell.idx,
.row-cell.idx {
  width: 60px;
  color: #888;
  flex-shrink: 0;
}

.header-cell.val,
.row-cell.val {
  flex: 1;
  color: #333;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ===== 按产品分类样式 ===== */
.cate-view {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.cate-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
  animation: fadeIn 0.3s ease;
}

.cate-section {
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  overflow: hidden;
}

.cate-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: linear-gradient(135deg, #42b883 0%, #3aa876 100%);
  color: white;
}

.cate-title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.cate-name {
  font-weight: 600;
  font-size: 16px;
}

.cate-pid {
  font-size: 12px;
  background: rgba(255, 255, 255, 0.2);
  padding: 2px 10px;
  border-radius: 12px;
}

.cate-count {
  font-size: 13px;
  opacity: 0.9;
}

.datasets-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
  padding: 12px;
  background: #fafafa;
}

.dataset-card {
  background: white;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  padding: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.dataset-card:hover {
  border-color: #42b883;
  box-shadow: 0 4px 12px rgba(66, 184, 131, 0.15);
  transform: translateY(-2px);
}

.dataset-card.active {
  border-color: #42b883;
  background: #f0fff4;
}

.dataset-card.is-default {
  border-left: 4px solid #42b883;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.ds-name {
  font-weight: 600;
  color: #333;
  font-size: 13px;
  word-break: break-all;
}

.ds-type-badge {
  font-size: 10px;
  padding: 2px 6px;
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

.type-none {
  background: #f5f5f5;
  color: #9e9e9e;
}

.default-tag {
  font-size: 10px;
  padding: 2px 6px;
  background: #42b883;
  color: white;
  border-radius: 4px;
}

.card-body {
  margin-bottom: 0;
}

.info-row {
  display: flex;
  padding: 3px 0;
  font-size: 12px;
}

.info-label {
  color: #666;
  min-width: 60px;
}

.info-value {
  color: #333;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shape-value {
  font-family: monospace;
  background: #f0f0f0;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 11px;
}

/* 无数据提示 */
.no-data,
.no-file {
  text-align: center;
  padding: 40px 20px;
  color: #888;
  flex-shrink: 0;
}

.no-data p,
.no-file p {
  margin: 0;
  font-size: 14px;
}

.no-data .sub-hint,
.no-file .sub-hint {
  margin-top: 8px;
  font-size: 12px;
  color: #bbb;
}

.no-file {
  background: #f9f9f9;
  border-radius: 8px;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 虚拟列表样式覆盖 */
:deep(.vue-recycle-scroller) {
  height: 100%;
}

:deep(.vue-recycle-scroller__item-wrapper) {
  overflow-x: hidden;
}

:deep(.vue-recycle-scroller.direction-vertical) {
  height: 100% !important;
}

:deep(.vue-recycle-scroller__slot) {
  flex-shrink: 0;
}
</style>
