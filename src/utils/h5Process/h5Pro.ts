// @ts-nocheck
import { H5ProParseBase, defConst } from './h5ProParseBase';
import { parseFileName } from '@cdyw/file-name-parse';
import type { OutputData } from '@cdyw/h5wasm/src/hdf5_hl';
import type {
  NcProInfo,
  NcDimInfo,
  NcDataset,
  NcVarCrs,
  NcAttrInfo,
  DsProCateInfo,
} from './types/index';
import { Group } from '@cdyw/h5wasm';
import type { NcProInfoSimp } from './types/index';

export class H5Pro extends H5ProParseBase {
  _info: NcProInfo;

  /** 映射数据 */
  _dataMap: { [key: string]: OutputData };

  /** 存储每个产品的缩放因子和偏移值 */
  _scaleFactor: { [key: number]: { scale: number; offset: number } };

  /** 存储每个变量的维度信息 */
  _varDimMap: { [key: number]: NcDimInfo };

  /** 数据集映射， key为数据集名字， value为NcDataset */
  _varMap: { [key: string]: NcDataset };

  /** 变量的坐标参考系 */
  _varCrs: NcVarCrs;

  /** 当前绘制产品层索引，用于网格绘制 */
  _layerIdx: number;

  _infoSimp: NcProInfoSimp | null = null;

  constructor() {
    super();

    this._info = {
      hasData: false,
      station_id: '',
      product_id: -1,
      dsCount: 0,
    } as NcProInfo;

    this._dataMap = {};

    this._scaleFactor = {};
    this._varDimMap = {};
    this._varMap = {};

    this._varCrs = {} as NcVarCrs;

    this._layerIdx = -1;
  }

  #releaseRes() {
    this._varDimMap = {};
    this._varMap = {};
    this._varCrs = {} as NcVarCrs;
    this._dataMap = {};
  }

  /**
   *
   * @param {{signed: boolean, size: number, type: number}} metadata
   *
   * @returns {string}
   */
  getDataType(metadata) {
    const { signed, size, type } = metadata;

    switch (type) {
      case 0: // Integer
        switch (size) {
          case 1:
            return signed === true ? 'int8' : 'uint8';
          case 2:
            return signed === true ? 'int16' : 'uint16';
          case 4:
            return signed === true ? 'int32' : 'uint32';
          case 8:
            return signed === true ? 'int64' : 'uint64';
          default:
            break;
        }
        break;
      case 1: // Float
        return size === 4 ? 'float32' : 'float64';
      case 2: // Time Date
        return 'time';
      case 3: // String
        return 'string';
      case 4: //H5T_BITFIELD
        return 'bitfield';
      case 5: // Opaque
        return 'opaque';
      case 6: // Compound
        return 'compound';
      case 7: // Reference
        return 'reference';
      case 8: // Enum
        return 'enum';
      case 9: // Vlen
        return 'vlen';
      case 10: //H5T_ARRAY
        return 'array';
    }

    return 'no_class';
  }

  /**
   *
   * @param {Uint8Array} pData
   * @param {string} fileName
   */
  async parse(pData, fileName) {
    try {
      this.#releaseRes();

      await this.loadData(fileName, pData);

      if (this._f === null) {
        throw new Error('parse H5 file error');
      }

      this._info.station_id = this.att('station_id') ?? '';
      this._info.station_name = this.att('station_name') ?? '';
      this._info.product_name = this.att('productName') ?? '';
      this._info.product_id = this._proId;
      this._info.time = this.att('time');
      this._info.tm = Number(this.att('tm')) * 1000;
      this._info.lon = this.att('lon') ?? 0;
      this._info.lat = this.att('lat') ?? 0;
      this._info.height = this.att('height') ?? 0;
      this._info.maxDis = this.att('max_dis') ?? 0;
      this._info.beam_H = this.att('beam_H') ?? 0;
      this._info.beam_V = this.att('beam_V') ?? 0;
      this._info.cut_num = this.att('cut_num') ?? 0;
      this._info.scan_mode = this.att('scan_mode') ?? '';

      this._info.ds_default = this.att('ds_default') ?? '';
      const ds_helper = this.att('ds_helper') ?? '';
      this._info.ds_helper = ds_helper.split(',');
      this._info.formatName = this.att('orgi_data_format_name') ?? '';

      /** 数据变量个数 */
      let varCnt = 0;

      for (const name of this._dsKeys) {
        /** @type {Dataset} */
        const ds = this._f.get(name);
        if (ds && ds.type === 'Dataset') {
          const isDefault = name === this._info.ds_default;
          const attrs = ds.attrs;
          const shape = ds.shape;

          // dim var
          const dimId = this.dsAtt(attrs, '_Netcdf4Dimid') ?? -1;
          if (dimId !== -1) {
            /** @type {NcDimInfo} */
            const v = {
              name: name,
              id: dimId,
              units: this.dsAtt(attrs, 'units'),
              long_name: this.dsAtt(attrs, 'long_name') ?? name,
              short_name: this.dsAtt(attrs, 'short_name') ?? name,
              ds,
              values: ds.value,
            };

            this._varDimMap[dimId] = v;
            continue;
          }

          // crs var
          if (name === 'crs') {
            this._varCrs = {
              name,
              EPSG_code: this.dsAtt(attrs, 'EPSG_code'),
              grid_mapping_name: this.dsAtt(attrs, 'grid_mapping_name'),
              inverse_flattening: this.dsAtt(attrs, 'inverse_flattening'),
              longitude_of_prime_meridian: this.dsAtt(attrs, 'longitude_of_prime_meridian'),
              semi_major_axis: this.dsAtt(attrs, 'semi_major_axis'),
            };

            continue;
          }

          const v = {
            name,
            path: ds.path,
            isDefault,
            isHelper: !isDefault,
            helperIdx: this._info.ds_helper.indexOf(name),
            dataset_type: this.dsAtt(attrs, 'dataset_type'),

            product_id: this.dsAtt(attrs, 'product_id'),
            units: this.dsAtt(attrs, 'units'),

            missing_value: this.dsAtt(attrs, 'missing_value') ?? 0,
            scale_factor: this.dsAtt(attrs, 'scale_factor') ?? 1,
            add_offset: this.dsAtt(attrs, 'add_offset') ?? 0,

            valid_min: this.dsAtt(attrs, 'valid_min') ?? null,
            valid_max: this.dsAtt(attrs, 'valid_max') ?? null,
            fuzzyVal: this.dsAtt(attrs, 'fuzzy_value') ?? this.dsAtt(attrs, 'fuzzyVal') ?? null,

            dimCnt: shape.length,
            shape: shape,

            dimVals: [],

            gate_len: this.dsAtt(attrs, 'gate_len') ?? 0,
            gates_num: this.dsAtt(attrs, 'gates_num') ?? 0,
            radial_num: this.dsAtt(attrs, 'radial_num') ?? 0,
            elevation: this.dsAtt(attrs, 'elevation') ?? 0,

            long_name: this.dsAtt(attrs, 'long_name') ?? name,
            short_name: this.dsAtt(attrs, 'short_name') ?? name,
            color_table: this.dsAtt(attrs, 'color_table') ?? null,

            byteLen: ds._metadata.size,
            dataType: this.getDataType(ds._metadata),
            ds,
          } as NcDataset;

          if (v.elevation < 0 || v.elevation > 90) {
            v.elevation = 0;
            console.warn('invalid elevation', v.elevation);
          }

          if (v.product_id === -1 && v.isDefault === true) {
            v.product_id = this._proId;
          }

          const coords = this.dsAtt(attrs, '_Netcdf4Coordinates');
          if (coords) {
            v.coords = coords;
          }

          if (v.product_id === -1) {
            if (v.name.indexOf('height') !== -1) {
              v.product_id = 6;
            }
          }

          this._varMap[name] = v;
          varCnt++;
        }
      }

      // 检测 确定产品ID
      if (this._info.product_id === defConst.INVALID_PROID) {
        const par = parseFileName(fileName);
        if (par.status === true) {
          this._info.product_id = this._proId = par.pid;
          this._info.tm = par.tm;
          this._info.time = new Date(par.tm).toISOString();
          this._info.station_id = par.originator;
        } else {
          return { status: false, msg: 'parse file error not find product_id' };
        }
      }

      // 检测维度
      for (const name in this._varMap) {
        const v = this._varMap[name];

        if (varCnt === 1 && this._info.ds_default === '') {
          this._info.ds_default = name;
          v.isDefault = true;
          v.product_id = this._info.product_id;
        }

        if (v.coords) {
          if (Array.isArray(v.coords) === false) {
            v.dimVals.push(this._varDimMap[v.coords].values);
          } else {
            for (const dimId of v.coords) {
              v.dimVals.push(this._varDimMap[dimId].values);
            }
          }
        }

        if (v.dataset_type === undefined) {
          // 老的没法确定属性
          v.dataset_type = 'None';
        }
      }

      // 检测是否有指控信息
      this._info.qcItems = [];
      const gQc = this._f.get('quality_control') as Group | null;
      if (gQc) {
        for (const name in gQc.attrs) {
          this._info.qcItems.push({ name, val: this.groupAtt(gQc, name) });
        }
      }

      this._infoSimp = this.#genInfo();

      return { status: true, msg: 'parse success' };
    } catch (err: any) {
      console.error(err);
      this.releaseResource();
      return { status: false, msg: err.message };
    }
  }

  getClrTheme() {
    switch (this._info?.formatName) {
      case 'CMAKA':
        return this._info.formatName;
      default:
        return 'default';
    }
  }

  /**
   *
   * @param {number} pid
   * @returns
   */
  getClrKey(pid) {
    return `${this.getClrTheme()}_${pid}`;
  }

  /**
   *
   * @returns {NcProInfoSimp}
   */
  getInfo() {
    return this._infoSimp ?? this.#genInfo();
  }

  /**
   *
   * @returns {NcProInfoSimp}
   */
  #genInfo() {
    const d23Map = {} as { [key: string]: NcDataset[] };
    let dsCount = 0;
    for (const it in this._varMap) {
      const ds = this._varMap[it] as NcDataset;
      if (ds.dataset_type && ds.dataset_type !== 'None') {
        switch (ds.dimCnt) {
          case 1:
          case 2:
          case 3:
            {
              const m = d23Map[ds.long_name];
              if (m) {
                m.push(ds);
              } else {
                d23Map[ds.long_name] = [ds];
              }
              dsCount++;
            }
            break;
        }
      }
    }

    this._info.dsCount = dsCount;
    const dsProCates = [] as DsProCateInfo[];
    for (const it in d23Map) {
      const ds = d23Map[it];
      if (ds.length > 0) {
        dsProCates.push({
          label: it,
          pid: ds[0].product_id,
          options: ds,
        });
      }
    }

    return {
      info: this._info,
      vars: this._varMap,
      crs: this._varCrs,
      dims: this._varDimMap,
      dsProCates,
    };
  }

  /** 获取缺省数据集 */
  getDataSet(): NcDataset | null;

  /**
   * 获取指定索引的数据集
   * @param varIdx 变量索引
   * @returns {NcDataset | null}
   */
  getDataSet(varIdx: number): NcDataset | null;

  /**
   * 获取指定名称数据集
   * @param varName 数据集名
   */
  getDataSet(varName: string): NcDataset | null;

  /**
   * 获取数据集
   *
   * @param {string|'default'|number} varName 变量名
   *    - string 就是变量名，不跟使用缺省数据集 ds_default
   *    - number 就是 ds_helper 数组的索引，使用对应的数据集
   * @returns {NcDataset | null}
   */
  getDataSet(varName: string | 'default' | number = 'default'): NcDataset | null {
    if (varName === 'default') {
      varName = this._info.ds_default;
    }

    if (Number.isInteger(varName)) {
      const idx = Number(varName);
      if (idx >= 0 && idx < this._info.ds_helper.length) {
        varName = this._info.ds_helper[varName];
      }
    }

    return this._varMap[varName] ?? null;
  }

  /**
   * 根据产品ID和分类索引获取数据集
   * @param proId 产品ID
   * @param cateIdx 分类索引
   * @returns {NcDataset | null}
   */
  getDatasetByProId(proId: number, cateIdx: number = 0): NcDataset | null {
    const dsProCates = this.getInfo().dsProCates;
    for (const pro of dsProCates) {
      if (pro.pid === proId) {
        if (cateIdx >= 0 && cateIdx < pro.options.length) {
          const ds = pro.options[cateIdx];
          return this._varMap[ds.name] ?? null;
        }
      }
    }

    return null;
  }

  cleanUp() {
    this._dataMap = {};
    this.releaseResource(true);
  }

  /**
   * 获取指定数据集数据
   * @param {string} dsName 数据集名称
   */
  getData(dsName: string): {
    status: boolean;
    msg?: string;
    data?:
      | Float32Array
      | Uint8Array
      | Int8Array
      | Uint16Array
      | Int16Array
      | Uint32Array
      | Int32Array
      | string
      | any;
    units?: string;
  } {
    const ds = this._varMap[dsName];
    if (!ds) {
      return { status: false, msg: `ds not found: ${dsName}` };
    }

    let units = '';
    try {
      units = this.dsAtt(ds.ds.attrs, 'units') ?? '';
    } catch (e) {
      console.error(e);
    }

    let data = ds.ds.value;
    if (data && ds.dataset_type === 'Json') {
      // @ts-ignore
      data = data.join('');
    }

    return { status: true, data, units };
  }

  getAttrsInfo(attrs: any): NcAttrInfo[] {
    const attrsRet = [] as NcAttrInfo[];
    for (const v in attrs) {
      const attr = attrs[v];
      const val = {
        name: v,
        type: this.getDataType(attr.metadata),
        arraySize: '0', //attr?.value?.length,
        value: '', //attr.value
      } as NcAttrInfo;

      let bAdd = true;
      switch (val.type) {
        case 'string':
          val.arraySize = 'scalar';
          val.value = attr.value === null ? 'NULL' : attr.value.toString();
          break;
        case 'int8':
        case 'uint8':
        case 'int16':
        case 'uint16':
        case 'int32':
        case 'uint32':
        case 'int64':
        case 'uint64':
        case 'float32':
        case 'float64':
          {
            if (ArrayBuffer.isView(attr.value) && attr.value.length > 0) {
              val.arraySize = attr.value.length.toString();
              const len = attr.value.length > 6 ? 6 : attr.value.length;
              const vals = attr.value.slice(0, len);

              if (val.type === 'float32' || val.type === 'float64') {
                // @ts-ignore
                const szVals = [] as string[];
                for (let i = 0; i < len; i++) {
                  szVals.push(vals[i].toFixed(4));
                }

                val.value = szVals.join(',');
              } else {
                val.value = vals.join(',');
              }

              if (len > 6) {
                val.value = `[${val.value} ...]`;
              } else if (len > 1) {
                val.value = `[${val.value}]`;
              }
            }
          }
          break;
        default:
          bAdd = false;
          break;
      }

      if (bAdd) {
        attrsRet.push(val);
      }
    }

    attrsRet.sort((a, b) => {
      if (a.name < b.name) {
        return -1;
      }
      if (a.name > b.name) {
        return 1;
      }
      return 0;
    });

    return attrsRet;
  }

  getDsAttrs(dsName: string): { status: boolean; attrs: NcAttrInfo[] } {
    const ds = this._varMap[dsName];
    if (!ds) {
      return { status: false, attrs: [] as NcAttrInfo[] };
    }

    const attrsInfo = this.getAttrsInfo(ds.ds.attrs);
    return { status: true, attrs: attrsInfo };
  }

  getFileAttrs(): { status: boolean; attrs: NcAttrInfo[] } {
    if (!this._f?.attrs) {
      return { status: false, attrs: [] as NcAttrInfo[] };
    }

    const attrsInfo = this.getAttrsInfo(this._f?.attrs);
    return { status: true, attrs: attrsInfo };
  }
}
