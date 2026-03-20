// @ts-nocheck
import h5wasm from '@cdyw/h5wasm';
import type { File as H5File, Group as H5Group, Dataset } from '@cdyw/h5wasm';

export const defConst = {
  /** 无效产品ID编号 */
  INVALID_PROID: -1000,
};

/**
 * 解析文件名
 * @param {string} url 文件路径
 */
function parseFileName(url) {
  const name = url.split('/').pop();
  const ext = name.split('.').pop();
  return { name, ext };
}

export class H5ProParseBase {
  /** 文件名称 */
  _fileName: string;

  /** 文件扩展 */
  _fileExt: string;

  _f: H5File | null;

  _atts: Record<string, any>;

  /** 数据集名称 */
  _dsKeys: string[];

  _proId: number;

  constructor() {
    this._fileName = '';
    this._fileExt = '';

    this._f = null;
    this._atts = {};
    this._dsKeys = [];

    this._proId = -1;
  }

  async initModule() {
    if (!window._ywH5WasmModIns) {
      const Module = await h5wasm.ready;
      Module.register_zstd_filter();
      window._ywH5WasmModIns = Module;
    }
  }

  get fs() {
    if (!window._ywH5WasmModIns) {
      throw new Error('H5Wasm module not loaded');
    }
    return window._ywH5WasmModIns.FS;
  }

  /**
   * 释放资源
   * @param {boolean} bDelFile 是否删除文件
   */
  releaseResource(bDelFile = true) {
    if (this._fileName.length > 0) {
      if (this.hasData(this._fileName) === true && bDelFile === true) {
        this.fs.unlink(this._fileName);
      }
      this._fileName = '';
      this._fileExt = '';
      this._atts = {};
    }

    if (this._f !== null) {
      this._f.close();
      this._f = null;
    }
  }

  /**
   *
   * @param {string} name 文件名
   * @param {Uint8Array} u8Data 数据缓存
   */
  async loadData(name, u8Data) {
    await this.initModule();

    const ret = parseFileName(name);
    if (this.hasData(ret.name) === false) {
      if (this._f !== null) {
        this.releaseResource();
      }
      if (u8Data[0] !== 0x89 || u8Data[1] !== 0x48 || u8Data[2] !== 0x44 || u8Data[3] !== 0x46) {
        throw new Error('Not a valid HDF5 file');
      }

      this.fs.writeFile(ret.name, u8Data);
    } else {
      this.releaseResource(false);
    }

    this._fileName = ret.name;
    this._fileExt = ret.ext ?? '';

    const f = new h5wasm.File(this._fileName, 'r') as H5File;
    this._f = f;
    //g_h5.fs.unlink(this._fileName)

    try {
      const proId = f.get_attribute('product_id', true) as number[];
      this._proId = proId[0] ?? defConst.INVALID_PROID;
      this._atts = f.attrs;
      this._dsKeys = f.keys();
    } catch (e) {
      this.releaseResource();
      throw new Error('Not find att: product_id');
    }
  }

  /** 是否已经此数据了
   * @param {string} fileName 文件名
   * @returns {boolean} 是否已经此数据了
   *
   */
  hasData(fileName) {
    try {
      this.fs.stat(fileName, true);
      return true;
    } catch (e) {
      return false;
    }
  }

  att(name) {
    return this.dsAtt(this._atts, name);

    // const v = this._atts[name]
    // if (v) {
    //   const v = this._f.get_attribute(name)
    //   if (typeof v.value === 'string') {
    //     return v
    //   }

    //   if (v === null) {
    //     return null
    //   }

    //   return v[0]
    // }

    // return undefined
  }

  groupAtt(g: H5Group, name: string) {
    const v = g.get_attribute(name, true) as any[] | string;
    if (typeof v === 'string') {
      return v;
    }

    if (v === null) {
      return null;
    }

    return v[0];
  }

  dsAtt(attrs, name: string): any {
    const v = attrs[name];
    if (v) {
      if (typeof v.value === 'string') {
        return v.value;
      }

      if (v.value === null) {
        return null;
      }

      if (Array.isArray(v.json_value)) {
        if (v.json_value.length === 1) {
          return v.json_value[0];
        }

        return v.json_value;
      }

      return v.json_value;
    }

    return undefined;
  }

  getDataDim1(name) {
    const ret = [] as number[];
    if (this._f === null) {
      return ret;
    }

    if (this._dsKeys.indexOf(name) >= 0) {
      const ds = this._f.get(name) as Dataset;
      if (ds) {
        const v = ds.value as any[];

        for (let i = 0; i < v.length; i++) {
          ret.push(Number(v[i]));
        }

        return ret;
      }
    }

    return [];
  }
}
