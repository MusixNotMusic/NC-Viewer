// @ts-nocheck
import type { Dataset } from '@cdyw/h5wasm/src/hdf5_hl';

export interface ProNcView {
  /** 设置文件
   * @param {File} file 文件对象
   */
  setFile(file: File);

  /**
   * 设置缓存数据
   * @param {ArrayBuffer} orgiData 原始数据
   * @param {string} fileName 文件名
   */
  setData(orgiData: ArrayBuffer, fileName: string);
}

export type NcDataset = {
  name: string;
  path: string;
  isDefault: boolean;
  isHelper: boolean;
  helperIdx: number;
  dataset_type: 'Radial' | 'Grid' | 'Json' | 'None';

  product_id: number;
  units: string;

  missing_value: number;
  scale_factor: number;
  add_offset: number;

  valid_min: number;
  valid_max: number;
  fuzzyVal?: number;

  /** 维数 */
  dimCnt: number;
  shape: number[];

  dimVals: number[][];

  /** radial att */
  gate_len: number;
  gates_num: number;
  radial_num: number;
  elevation: number;

  long_name: string;
  short_name: string;

  color_table: string;

  /** 每个数据字节长度 */
  byteLen: number;

  dataType:
    | 'int8'
    | 'int16'
    | 'int32'
    | 'int64'
    | 'float32'
    | 'float64'
    | 'uint8'
    | 'uint16'
    | 'uint32'
    | 'uint64';

  coords?: number[];
  ds: Dataset;
};

export type NcVarCrs = {
  name: string;
  EPSG_code: string;
  grid_mapping_name: string;
  inverse_flattening: number;
  longitude_of_prime_meridian: number;
  semi_major_axis: number;
};

export type NcDimInfo = {
  name: string;
  id: number;
  values: number[];
  units: string;
  long_name: string;
  short_name: string;
  ds: Dataset;
};

export type NcAttrInfo = {
  name: string;
  type: string;
  arraySize: string;
  value: any;
};

export type VolQcItem = {
  name: string;
  val: number;
};

export type NcProInfo = {
  hasData: boolean;
  station_id: string;
  station_name: string;
  product_id: number;
  time: string;
  tm: number;
  lon: number;
  lat: number;
  height: number;
  maxDis?: number;
  beam_H: number;
  beam_V: number;
  cut_num: number;
  scan_mode: string;
  product_name: string;

  ds_default: string;
  ds_helper: string[];

  /** 原始产品数据格式，用于处理（缩放不一样的体扫），根据此读取不同的色标主题 */
  formatName: string;
  /** 总共数据集数量 */
  dsCount: number;
  qcItems: VolQcItem[];
};

export type DsProCateInfo = {
  label: string;
  /** 产品ID */
  pid: number;
  options: NcDataset[];
};

export type NcProInfoSimp = {
  info: NcProInfo;
  vars: { [key: string]: NcDataset };
  crs: NcVarCrs;
  dims: { [key: string]: NcDimInfo };
  dsProCates: DsProCateInfo[];
};
