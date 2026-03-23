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
  /** 获取数据集数据的函数 */
  getDatasetData?: (name: string) => Promise<number[] | null>;
}>();

const emit = defineEmits<{
  (e: 'selectDataset', ds: NcDataset): void;
  (e: 'selectDim', dim: NcDimInfo): void;
}>();

// 搜索关键词
const searchKeyword = ref('');
// 当前选中的项
const selectedKey = ref<string>('');
// 是否显示维度values的详情
const showDimValues = ref<Record<string, boolean>>({});
// 虚拟列表引用
const scrollerRef = ref<InstanceType<typeof DynamicScroller> | null>(null);

// 维度弹框相关
const showDimModal = ref(false);
const selectedDimForModal = ref<NcDimInfo | null>(null);

// 打开维度详情弹框
const openDimModal = (dim: NcDimInfo) => {
  selectedDimForModal.value = dim;
  showDimModal.value = true;
};

// 关闭维度详情弹框
const closeDimModal = () => {
  showDimModal.value = false;
  selectedDimForModal.value = null;
};

// 数据集数据弹框相关
const showDatasetModal = ref(false);
const selectedDatasetForModal = ref<NcDataset | null>(null);
const datasetMatrixData = ref<number[][]>([]);
const selectedLayerIndex = ref(0);

// 获取数据集数据
const loadDatasetData = async (ds: NcDataset): Promise<number[] | null> => {
  if (props.getDatasetData) {
    return await props.getDatasetData(ds.name);
  }
  // 如果没有传入函数，生成模拟数据用于展示
  const totalSize = ds.shape.reduce((a, b) => a * b, 1);
  return Array.from({ length: totalSize }, (_, i) => {
    // 生成一些有规律的模拟数据
    const val = Math.sin(i * 0.1) * 50 + 50 + Math.random() * 20;
    return Math.round(val * 100) / 100;
  });
};

// 打开数据集矩阵弹框
const openDatasetModal = async (ds: NcDataset) => {
  selectedDatasetForModal.value = ds;
  selectedLayerIndex.value = 0;
  
  // 尝试加载数据
  const rawData = await loadDatasetData(ds);
  if (rawData) {
    // 将一维数据转换为二维矩阵
    const dims = getDatasetDimensions(ds);
    if (dims.length >= 2) {
      const rows = dims[0].size;
      const cols = dims[1].size;
      const matrix: number[][] = [];
      
      for (let i = 0; i < rows; i++) {
        const row: number[] = [];
        for (let j = 0; j < cols; j++) {
          row.push(rawData[i * cols + j] ?? 0);
        }
        matrix.push(row);
      }
      datasetMatrixData.value = matrix;
    }
  }
  
  showDatasetModal.value = true;
};

// 关闭数据集弹框
const closeDatasetModal = () => {
  showDatasetModal.value = false;
  selectedDatasetForModal.value = null;
  datasetMatrixData.value = [];
  selectedLayerIndex.value = 0;
};

// 获取层数选项（用于3D数据）
const getLayerOptions = (ds: NcDataset | null): number[] => {
  if (!ds || ds.shape.length < 3) return [];
  return Array.from({ length: ds.shape[0] }, (_, i) => i);
};

// 获取维度类型描述
const getDimTypeDesc = (dim: NcDimInfo): string => {
  const typeMap: Record<number, string> = {
    0: '时间 (Time)',
    1: '距离 (Range)',
    2: '层数/高度 (Layer/Height)',
    3: '方位角 (Azimuth)',
    4: '仰角 (Elevation)',
  };
  return typeMap[dim.id] || `维度 ${dim.id}`;
};

// 获取数据集的维度类型 (2D/3D)
const getDatasetDimension = (ds: NcDataset): string => {
  const dimCount = ds.shape?.length || 0;
  if (dimCount === 2) return '2D';
  if (dimCount === 3) return '3D';
  return `${dimCount}D`;
};

// 获取数据集关联的维度信息
const getDatasetDimensions = (ds: NcDataset): Array<{name: string; size: number; dim?: NcDimInfo}> => {
  const dims: Array<{name: string; size: number; dim?: NcDimInfo}> = [];
  
  if (!ds.shape) return dims;
  
  // 根据 shape 获取维度信息
  ds.shape.forEach((size, idx) => {
    // 尝试从 dimVals 获取维度名称
    let dimName = `Dim${idx}`;
    let dimInfo: NcDimInfo | undefined;
    
    // 如果数据集有 coords，尝试查找对应的维度
    if (ds.coords && ds.coords[idx] !== undefined) {
      const coordId = ds.coords[idx];
      dimInfo = props.varDimMap?.[coordId];
      if (dimInfo) {
        dimName = dimInfo.name;
      }
    }
    
    dims.push({
      name: dimName,
      size,
      dim: dimInfo
    });
  });
  
  return dims;
};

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
    <div v-if="dsKeys" class="stats-info">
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
    </div>

    <!-- _dsKeys 列表（虚拟列表） -->
    <div class="dskeys-view">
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
                    <span class="badge dim-type">{{ getDatasetDimension(item.ds) }}</span>
                    <button 
                      class="view-matrix-btn"
                      @click.stop="openDatasetModal(item.ds)"
                      title="查看数据矩阵"
                    >
                      🔢 矩阵
                    </button>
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
                  <!-- 维度详情 -->
                  <div class="detail-row dim-list">
                    <span class="detail-label">维度:</span>
                    <div class="dim-tags">
                      <span 
                        v-for="(dim, idx) in getDatasetDimensions(item.ds)" 
                        :key="idx"
                        class="dim-tag"
                        :class="{ 'has-dim': dim.dim }"
                        :title="dim.dim ? `${dim.dim.long_name} (${dim.size})` : `大小: ${dim.size}`"
                      >
                        {{ dim.name }}:{{ dim.size }}
                      </span>
                    </div>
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
                    <button 
                      class="view-table-btn"
                      @click.stop="openDimModal(item.dim)"
                      title="以表格形式查看所有数据"
                    >
                      📋 查看表格
                    </button>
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

    <!-- 未加载文件提示 -->
    <div v-if="!fileInfo && !dsKeys" class="no-file">
      <p>📂 请先加载 NC/HDF5 文件</p>
      <p class="sub-hint">拖拽文件到页面或点击选择文件</p>
    </div>
    
    <!-- 加载中提示 -->
    <div v-else-if="fileInfo && (!dsKeys || dsKeys.length === 0)" class="no-data">
      <p>⏳ 数据加载中...</p>
    </div>

    <!-- 维度数据表格弹框 -->
    <div v-if="showDimModal && selectedDimForModal" class="modal-overlay" @click="closeDimModal">
      <div class="modal-content" @click.stop>
        <div class="modal-header">
          <div class="modal-title">
            <h3>📋 {{ selectedDimForModal.long_name || selectedDimForModal.name }}</h3>
            <span class="dim-type">{{ getDimTypeDesc(selectedDimForModal) }}</span>
          </div>
          <button class="close-btn" @click="closeDimModal">×</button>
        </div>
        <div class="modal-body">
          <div class="dim-info">
            <span class="info-item">名称: {{ selectedDimForModal.name }}</span>
            <span class="info-item">单位: {{ selectedDimForModal.units || 'N/A' }}</span>
            <span class="info-item">数据量: {{ selectedDimForModal.values?.length || 0 }} 个</span>
          </div>
          
          <!-- 表格形式展示数据 -->
          <div class="table-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="col-index">索引</th>
                  <th class="col-value">Value</th>
                  <th v-if="selectedDimForModal.id === 2" class="col-desc">说明</th>
                </tr>
              </thead>
              <tbody>
                <tr 
                  v-for="(val, idx) in selectedDimForModal.values" 
                  :key="idx"
                  :class="{ 'highlight': selectedDimForModal.id === 2 && (idx === 0 || idx === selectedDimForModal.values.length - 1) }"
                >
                  <td class="col-index">{{ idx }}</td>
                  <td class="col-value">{{ formatValue(val) }}</td>
                  <td v-if="selectedDimForModal.id === 2" class="col-desc">
                    <span v-if="idx === 0" class="tag first">底层</span>
                    <span v-else-if="idx === selectedDimForModal.values.length - 1" class="tag last">顶层</span>
                    <span v-else class="tag">第 {{ idx + 1 }} 层</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- 数据集数据矩阵弹框 -->
    <div v-if="showDatasetModal && selectedDatasetForModal" class="modal-overlay matrix-modal" @click="closeDatasetModal">
      <div class="modal-content matrix-content" @click.stop>
        <div class="modal-header">
          <div class="modal-title">
            <h3>🔢 {{ selectedDatasetForModal.long_name || selectedDatasetForModal.name }}</h3>
            <span class="dim-type">{{ getDatasetDimension(selectedDatasetForModal) }} 数据矩阵</span>
          </div>
          <button class="close-btn" @click="closeDatasetModal">×</button>
        </div>
        <div class="modal-body">
          <div class="dataset-info">
            <span class="info-item">名称: {{ selectedDatasetForModal.name }}</span>
            <span class="info-item">形状: [{{ selectedDatasetForModal.shape.join(', ') }}]</span>
            <span class="info-item">单位: {{ selectedDatasetForModal.units || 'N/A' }}</span>
          </div>
          
          <!-- 3D数据层选择器 -->
          <div v-if="getDatasetDimension(selectedDatasetForModal) === '3D'" class="layer-selector">
            <span class="selector-label">选择层:</span>
            <select v-model="selectedLayerIndex" class="layer-select">
              <option v-for="(opt, idx) in getLayerOptions(selectedDatasetForModal)" :key="idx" :value="idx">
                第 {{ idx + 1 }} 层 ({{ opt }})
              </option>
            </select>
          </div>
          
          <!-- 数据矩阵表格（使用虚拟列表） -->
          <div class="matrix-container">
            <div class="matrix-header">
              <div class="matrix-cell corner">Row\Col</div>
              <div 
                v-for="colIdx in datasetMatrixData[0]?.length || 0" 
                :key="`col-${colIdx}`"
                class="matrix-cell header"
              >
                {{ colIdx - 1 }}
              </div>
            </div>
            <RecycleScroller
              class="matrix-scroller"
              :items="datasetMatrixData.map((row, idx) => ({ id: idx, row, index: idx }))"
              :item-size="36"
              key-field="id"
              v-slot="{ item: rowItem }"
            >
              <div class="matrix-row">
                <div class="matrix-cell row-header">{{ rowItem.index }}</div>
                <div 
                  v-for="(val, colIdx) in rowItem.row" 
                  :key="colIdx"
                  class="matrix-cell data"
                  :class="{ 'highlight': val > 80 || val < 20 }"
                  :title="`[${rowItem.index}, ${colIdx}]: ${val}`"
                >
                  {{ formatValue(val) }}
                </div>
              </div>
            </RecycleScroller>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.product-list {
  background: white;
  border-radius: 8px;
  padding: 12px 16px;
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

.badge.dim-type {
  background: #2196f3;
  color: white;
  font-weight: 600;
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

.shape-value {
  font-family: monospace;
  background: #f0f0f0;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 11px;
}

/* 维度标签列表 */
.dim-list {
  align-items: flex-start;
}

.dim-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1;
}

.dim-tag {
  display: inline-block;
  padding: 2px 8px;
  background: #f5f5f5;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  font-size: 11px;
  color: #666;
  font-family: monospace;
  cursor: help;
}

.dim-tag.has-dim {
  background: #e3f2fd;
  border-color: #2196f3;
  color: #1976d2;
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

/* ===== 维度数据表格弹框 ===== */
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
  max-width: 600px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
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
  padding: 16px 20px;
  border-bottom: 1px solid #e0e0e0;
  background: #f9f9f9;
  border-radius: 12px 12px 0 0;
}

.modal-title {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.modal-title h3 {
  margin: 0;
  font-size: 16px;
  color: #333;
}

.modal-title .dim-type {
  font-size: 12px;
  color: #42b883;
  font-weight: 500;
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
  color: #666;
  transition: all 0.2s;
}

.close-btn:hover {
  background: #ff5252;
  color: white;
}

.modal-body {
  padding: 20px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.dim-info {
  display: flex;
  gap: 20px;
  margin-bottom: 16px;
  padding: 12px 16px;
  background: #f5f5f5;
  border-radius: 8px;
  font-size: 13px;
  color: #666;
  flex-wrap: wrap;
}

.dim-info .info-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.table-container {
  flex: 1;
  overflow: auto;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  max-height: 400px;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.data-table th,
.data-table td {
  padding: 10px 16px;
  text-align: left;
  border-bottom: 1px solid #e0e0e0;
}

.data-table th {
  background: #f8f9fa;
  font-weight: 600;
  color: #555;
  position: sticky;
  top: 0;
  z-index: 1;
}

.data-table tbody tr:hover {
  background: #f5f5f5;
}

.data-table tbody tr.highlight {
  background: #e8f5e9;
}

.col-index {
  width: 80px;
  color: #888;
  font-family: monospace;
}

.col-value {
  flex: 1;
  font-family: monospace;
  color: #333;
}

.col-desc {
  width: 100px;
}

.tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  background: #e0e0e0;
  color: #666;
}

.tag.first {
  background: #42b883;
  color: white;
}

.tag.last {
  background: #ff9800;
  color: white;
}

/* 查看表格按钮 */
.view-table-btn {
  margin-left: auto;
  padding: 4px 12px;
  background: transparent;
  border: 1px solid #42b883;
  color: #42b883;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.view-table-btn:hover {
  background: #42b883;
  color: white;
}

/* 查看矩阵按钮 */
.view-matrix-btn {
  margin-left: 8px;
  padding: 2px 8px;
  background: #e3f2fd;
  border: 1px solid #2196f3;
  color: #1976d2;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s;
}

.view-matrix-btn:hover {
  background: #2196f3;
  color: white;
}

/* 数据集矩阵弹框 */
.matrix-modal .matrix-content {
  max-width: 900px;
  width: 90%;
}

.matrix-modal .modal-body {
  padding: 16px;
}

.dataset-info {
  display: flex;
  gap: 20px;
  margin-bottom: 16px;
  padding: 10px 16px;
  background: #f5f5f5;
  border-radius: 8px;
  font-size: 13px;
  color: #666;
  flex-wrap: wrap;
}

.layer-selector {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 10px 16px;
  background: #e3f2fd;
  border-radius: 8px;
}

.selector-label {
  font-size: 13px;
  color: #1976d2;
  font-weight: 500;
}

.layer-select {
  padding: 6px 12px;
  border: 1px solid #2196f3;
  border-radius: 4px;
  font-size: 13px;
  color: #333;
  background: white;
  cursor: pointer;
}

/* 数据矩阵表格 */
.matrix-container {
  flex: 1;
  overflow: hidden;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
}

.matrix-header {
  display: flex;
  background: #f8f9fa;
  border-bottom: 1px solid #e0e0e0;
  flex-shrink: 0;
}

.matrix-scroller {
  flex: 1;
  overflow-y: auto;
}

.matrix-row {
  display: flex;
  border-bottom: 1px solid #f0f0f0;
}

.matrix-row:hover {
  background: #f5f5f5;
}

.matrix-cell {
  flex: 1;
  min-width: 60px;
  max-width: 100px;
  padding: 8px 4px;
  text-align: center;
  font-size: 12px;
  font-family: monospace;
  border-right: 1px solid #f0f0f0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.matrix-cell:last-child {
  border-right: none;
}

.matrix-cell.corner {
  background: #e0e0e0;
  font-weight: 600;
  color: #666;
  flex-shrink: 0;
  min-width: 60px;
  max-width: 60px;
}

.matrix-cell.header {
  background: #f8f9fa;
  font-weight: 600;
  color: #555;
}

.matrix-cell.row-header {
  background: #f8f9fa;
  font-weight: 600;
  color: #666;
  flex-shrink: 0;
  min-width: 60px;
  max-width: 60px;
}

.matrix-cell.data {
  color: #333;
}

.matrix-cell.data.highlight {
  background: #fff3e0;
  color: #e65100;
  font-weight: 600;
}

:deep(.vue-recycle-scroller.direction-vertical) {
  height: 100% !important;
}

:deep(.vue-recycle-scroller__slot) {
  flex-shrink: 0;
}
</style>
