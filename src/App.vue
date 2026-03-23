<script setup lang="ts">
import { ref } from 'vue';
import NcFileViewer from './components/NcFileViewer.vue'
import ProductList from './components/ProductList.vue'
import type { NcProInfoSimp, NcDataset, NcDimInfo } from './utils/h5Process/types';

const fileInfo = ref<NcProInfoSimp | null>(null);
const dsKeys = ref<string[]>([]);
const varMap = ref<Record<string, NcDataset>>({});
const varDimMap = ref<Record<number, NcDimInfo>>({});
const selectedDataset = ref<NcDataset | null>(null);

const handleFileInfoUpdate = (info: {
  fileInfo: NcProInfoSimp | null;
  dsKeys: string[];
  varMap: Record<string, NcDataset>;
  varDimMap: Record<number, NcDimInfo>;
}) => {
  fileInfo.value = info.fileInfo;
  dsKeys.value = info.dsKeys;
  varMap.value = info.varMap;
  varDimMap.value = info.varDimMap;
};

const handleSelectDataset = (ds: NcDataset) => {
  selectedDataset.value = ds;
  console.log('选中的数据集:', ds);
};

const handleSelectDim = (dim: NcDimInfo) => {
  console.log('选中的维度:', dim);
};
</script>

<template>
  <div class="app-container">
    <NcFileViewer @update:fileInfo="handleFileInfoUpdate" />
    <ProductList 
      :fileInfo="fileInfo"
      :dsKeys="dsKeys"
      :varMap="varMap"
      :varDimMap="varDimMap"
      @selectDataset="handleSelectDataset"
      @selectDim="handleSelectDim"
    />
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
  background: #f5f5f5;
}

.app-container {
  min-height: 100vh;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
</style>
