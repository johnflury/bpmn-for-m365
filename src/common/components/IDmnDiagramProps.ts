import type * as React from 'react';
import type { IElementCommentsProps } from './elementComments';
import type { BpmnService } from '../services/BpmnService';
import type { IZoomHandle } from './IBpmnViewerProps';

export interface IDmnDiagramProps extends IElementCommentsProps {
  service: BpmnService;
  fileUrl: string;
  // true: dmn-js Modeler (edit); false: read-only NavigatedViewer.
  editable: boolean;
  // Light/dark follows the SharePoint theme.
  isDarkTheme: boolean;
  borderColor: string;
  onDirtyChange?: (dirty: boolean) => void;
  // Called when the active DMN view changes; zooming only applies to the DRD view.
  onZoomSupportedChange?: (supported: boolean) => void;
  // The host (dialog header) triggers saving and zooming through these handles.
  zoomHandleRef?: React.MutableRefObject<IZoomHandle | undefined>;
  saveHandleRef?: React.MutableRefObject<(() => Promise<boolean>) | undefined>;
}
