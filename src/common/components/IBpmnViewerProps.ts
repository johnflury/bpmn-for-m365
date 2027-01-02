import type * as React from 'react';
import type { IElementCommentsProps } from './elementDetails';
import type { CalledFileResolver, ICalledFile } from './callActivityLinks';
import type { BpmnService } from '../services/BpmnService';

export interface IZoomHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  // Returns the diagram as SVG, or undefined when the current view cannot be exported.
  getSvg?: () => Promise<string | undefined>;
}

export interface IBpmnViewerProps extends IElementCommentsProps {
  service: BpmnService;
  fileUrl: string;
  // True when the file comes from the ?file= URL parameter (full-page viewer).
  fullPage: boolean;
  // Fill the parent's height (used inside the dialog).
  fill?: boolean;
  isDarkTheme: boolean;
  backgroundColor: string;
  textColor: string;
  // Lets the host (dialog header) drive zooming.
  zoomHandleRef?: React.MutableRefObject<IZoomHandle | undefined>;
  // Resolves a call activity name to a .bpmn file; matching call activities get an open button.
  linkResolver?: CalledFileResolver;
  // Resolves a business rule task name to a .dmn file; matching tasks get an open button.
  decisionResolver?: CalledFileResolver;
  onOpenLink?: (file: ICalledFile) => void;
}
