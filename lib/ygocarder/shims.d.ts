// Type-only declarations for upstream YGO Carder modules that the proxy
// renderer imports but does not use at runtime (crop UI, gradient editor).
declare namespace ReactCrop {
  type Crop = any;
  type PercentCrop = any;
}
declare module "react-linear-gradient-picker" {
  export type ColorPoint = any;
  export const GradientPicker: any;
}
declare module "three/examples/jsm/postprocessing/EffectComposer" {
  export class EffectComposer { constructor(...args: any[]); [key: string]: any; }
}
declare module "three/examples/jsm/postprocessing/RenderPass" {
  export class RenderPass { constructor(...args: any[]); [key: string]: any; }
}
declare module "three/examples/jsm/postprocessing/ShaderPass" {
  export class ShaderPass { constructor(...args: any[]); [key: string]: any; }
}
