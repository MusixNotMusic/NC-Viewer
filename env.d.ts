/// <reference types="vite/client" />

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

type QcConfig = {
  disable: boolean;
  qcId: string;
  name: string;
  ename: string;
  cn: string;
  devLanguage: string;
  type: number;
  paramsCfg: number[];
};

declare global {
  interface Window {
    _ywH5WasmModIns: any;
  }
}
