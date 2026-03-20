# NC Viewer

一个基于 Vue 3 + TypeScript 的 NetCDF/HDF5 文件可视化查看器，支持拖拽上传、文件解析和数据预览。

## 功能特性

- 📁 **拖拽上传** - 支持拖拽 NC/HDF5 文件到页面进行解析
- 📊 **文件解析** - 基于 `@cdyw/h5wasm` 解析 NetCDF/HDF5 文件
- 🔍 **数据浏览** - 查看文件元数据、数据集列表和属性
- 📈 **数据预览** - 查看数据集的内容预览
- 🎯 **类型支持** - 完整 TypeScript 类型定义

## 技术栈

- **框架**: Vue 3.4 + Composition API
- **语言**: TypeScript 5.x
- **构建工具**: Vite 5.x
- **HDF5 解析**: @cdyw/h5wasm
- **文件名解析**: @cdyw/file-name-parse

## 快速开始

### 安装依赖

```bash
npm install
```

### 启动开发服务器

```bash
npm run dev
```

访问 http://localhost:5173

### 构建生产版本

```bash
npm run build
```

## 使用方法

1. **拖拽上传**: 将 NC 或 HDF5 文件拖拽到页面中央区域
2. **文件选择**: 点击"选择文件"按钮从本地选择文件
3. **查看信息**: 文件解析后会显示文件元数据（站点、产品、时间等）
4. **浏览数据集**: 点击数据集卡片查看详细信息和数据预览

## 支持的文件格式

- `.NC`, `.nc` - NetCDF 文件
- `.h5`, `.hdf5` - HDF5 文件

## 项目结构

```
nc-viewer/
├── public/                 # 静态资源
│   ├── favicon.ico
│   └── data/              # 示例数据文件
├── src/
│   ├── components/
│   │   └── NcFileViewer.vue    # 主页面组件
│   ├── utils/
│   │   └── h5Process/
│   │       ├── h5Pro.ts        # H5Pro 解析类
│   │       ├── h5ProParseBase.ts
│   │       └── types/          # 类型定义
│   ├── App.vue
│   └── main.ts
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 核心类说明

### H5Pro

文件解析主类，继承自 `H5ProParseBase`。

```typescript
import { H5Pro } from './utils/h5Process/h5Pro';

const h5Pro = new H5Pro();

// 解析文件
const result = await h5Pro.parse(uint8Array, filename);

// 获取文件信息
const info = h5Pro.getInfo();

// 获取数据集
const dataset = h5Pro.getDataSet('dataset_name');

// 获取数据
const data = h5Pro.getData('dataset_name');

// 释放资源
h5Pro.cleanUp();
```

## 类型定义

### NcProInfo

文件基本信息

```typescript
interface NcProInfo {
  hasData: boolean;
  station_id: string;
  station_name: string;
  product_id: number;
  time: string;
  tm: number;
  lon: number;
  lat: number;
  height: number;
  scan_mode: string;
  dsCount: number;
  // ...
}
```

### NcDataset

数据集信息

```typescript
interface NcDataset {
  name: string;
  dataset_type: 'Radial' | 'Grid' | 'Json' | 'None';
  product_id: number;
  units: string;
  dimCnt: number;
  shape: number[];
  dataType: string;
  // ...
}
```

## 开发

### 代码规范

项目使用 oxlint 进行代码检查：

```bash
npm run lint
```

### 类型检查

```bash
npx vue-tsc --noEmit
```

## 浏览器支持

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

需要支持 WebAssembly 的浏览器。

## 许可证

MIT

## 相关依赖

- [@cdyw/h5wasm](https://www.npmjs.com/package/@cdyw/h5wasm) - HDF5 WebAssembly 库
- [@cdyw/file-name-parse](https://www.npmjs.com/package/@cdyw/file-name-parse) - 气象文件名解析

---

Made with ❤️ for meteorological data visualization
