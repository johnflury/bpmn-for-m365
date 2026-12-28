// dmn-js ships no type declarations; only the small API surface used here is declared.
declare module 'dmn-js/lib/Modeler' {
  export interface IDmnView {
    type: 'drd' | 'decisionTable' | 'literalExpression' | 'boxedExpression';
  }

  export interface IDmnViewer {
    get: (name: string, strict?: boolean) => unknown;
    on: (event: string, callback: () => void) => void;
  }

  export default class DmnJS {
    public constructor(options: Record<string, unknown>);
    public importXML(xml: string): Promise<unknown>;
    public saveXML(options?: { format?: boolean }): Promise<{ xml?: string }>;
    public getActiveView(): IDmnView | undefined;
    public getActiveViewer(): IDmnViewer | undefined;
    public on(event: string, callback: (event: { viewer?: IDmnViewer; type?: string }) => void): void;
    public destroy(): void;
  }
}

declare module 'dmn-js/lib/NavigatedViewer' {
  import DmnJS from 'dmn-js/lib/Modeler';
  export default DmnJS;
}
