import type * as React from 'react';
import type { IElementCommentsProps } from './elementComments';
import type { IZoomHandle } from './IBpmnViewerProps';
import type { CalledFileResolver, ICalledFile } from './callActivityLinks';
import type { BpmnService } from '../services/BpmnService';

export interface IBpmnModelerProps extends IElementCommentsProps {
  service: BpmnService;
  fileUrl: string;
  isDarkTheme: boolean;
  backgroundColor: string;
  textColor: string;
  // Fill the parent's height (used inside the dialog).
  fill?: boolean;
  // Background linting (bpmnlint); when false no linting runs at all.
  liveValidation?: boolean;
  linkResolver?: CalledFileResolver;
  // Resolves a business rule task name to a .dmn file; matching tasks get an open button.
  decisionResolver?: CalledFileResolver;
  onOpenLink?: (file: ICalledFile) => void;
  onDirtyChange?: (dirty: boolean) => void;
  // When set, the built-in toolbar is hidden and the host triggers saving via this handle.
  zoomHandleRef?: React.MutableRefObject<IZoomHandle | undefined>;
  saveHandleRef?: React.MutableRefObject<(() => Promise<boolean>) | undefined>;
}
