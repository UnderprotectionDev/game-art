// Minimal typings for the parts of pngjs the audit fixtures use (no @types/pngjs installed).
declare module "pngjs" {
  export class PNG {
    static sync: {
      write: (png: PNG, options?: { colorType?: number }) => Buffer;
    };
    constructor(options: { width: number; height: number });
    data: Buffer;
  }
}
