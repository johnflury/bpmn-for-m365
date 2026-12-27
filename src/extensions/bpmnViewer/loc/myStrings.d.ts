declare interface IBpmnViewerCommandSetStrings {
  OpenInViewer: string;
  OpenDmnInViewer: string;
}

declare module 'BpmnViewerCommandSetStrings' {
  const strings: IBpmnViewerCommandSetStrings;
  export = strings;
}
