// Neither bpmn-js-bpmnlint nor bpmnlint ships type declarations.
declare module 'bpmn-js-bpmnlint' {
  const lintModule: { __init__: string[]; [key: string]: unknown };
  export default lintModule;
}

declare module 'bpmnlint/rules/*' {
  const rule: (config?: unknown) => unknown;
  export default rule;
}

declare module 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';
