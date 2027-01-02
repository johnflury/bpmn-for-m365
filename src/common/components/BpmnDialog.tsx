import * as React from 'react';
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  FluentProvider,
  IdPrefixProvider,
  MessageBar,
  MessageBarBody,
  Spinner,
  webDarkTheme,
  webLightTheme
} from '@fluentui/react-components';
import { ArrowLeftRegular, CommentRegular, DocumentPdfRegular, DismissRegular, EditRegular, SaveRegular, SubtractRegular, AddRegular, ZoomFitRegular } from '@fluentui/react-icons';

import * as strings from 'BpmnCommonStrings';
import type { BpmnService, IElementComment } from '../services/BpmnService';
import { normalizeProcessName } from './callActivityLinks';
import type { CalledFileResolver, ICalledFile } from './callActivityLinks';
import type { IZoomHandle } from './IBpmnViewerProps';
import BpmnViewer from './BpmnViewer';
import BpmnModeler from './BpmnModeler';
import ElementPanel from './ElementPanel';
import type { ILinksAdapter, IElementLink } from './elementLinks';
import type { ElementLabelResolver, IElementSelection } from './elementDetails';

// Loaded on demand so dmn-js is only fetched when a decision is opened from a diagram.
const DmnDiagram = React.lazy(() => import(/* webpackChunkName: 'dmn-diagram' */ './DmnDiagram'));

export interface IBpmnDialogProps {
  service: BpmnService;
  fileUrl: string;
  fileName: string;
  mode: 'view' | 'edit';
  isDarkTheme: boolean;
  backgroundColor: string;
  textColor: string;
  onClose: () => void;
}

const HISTORY_MARKER: string = 'bpmnDialog';

export default function BpmnDialog(props: IBpmnDialogProps): React.ReactElement<IBpmnDialogProps> {
  const { service, fileUrl: initialUrl, fileName: initialName, mode: initialMode, isDarkTheme, backgroundColor, textColor, onClose } = props;
  const theme = isDarkTheme ? webDarkTheme : webLightTheme;

  const [current, setCurrent] = React.useState<ICalledFile>({ url: initialUrl, name: initialName });
  const [history, setHistory] = React.useState<ICalledFile[]>([]);
  const [linkResolver, setLinkResolver] = React.useState<CalledFileResolver | undefined>();
  const [decisionResolver, setDecisionResolver] = React.useState<CalledFileResolver | undefined>();
  const [exporting, setExporting] = React.useState<boolean>(false);
  const [exportError, setExportError] = React.useState<string | undefined>();
  const [zoomSupported, setZoomSupported] = React.useState<boolean>(true);
  const pendingActionRef: React.MutableRefObject<(() => void) | undefined> = React.useRef();
  const fileUrl: string = current.url;
  const isDmn: boolean = /\.dmn$/i.test(current.name);
  const [mode, setMode] = React.useState<'view' | 'edit'>(initialMode);
  const saveHandleRef: React.MutableRefObject<(() => Promise<boolean>) | undefined> = React.useRef();
  const zoomHandleRef: React.MutableRefObject<IZoomHandle | undefined> = React.useRef();
  const [saving, setSaving] = React.useState<boolean>(false);
  const [liveValidation, setLiveValidation] = React.useState<boolean>(true);
  const [dirty, setDirty] = React.useState<boolean>(false);
  const [confirmOpen, setConfirmOpen] = React.useState<boolean>(false);
  const dirtyRef: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  dirtyRef.current = dirty;
  const closedRef: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  const [comments, setComments] = React.useState<IElementComment[]>([]);
  const [commentsLoading, setCommentsLoading] = React.useState<boolean>(false);
  const [commentsError, setCommentsError] = React.useState<string | undefined>();
  const [commentsOpen, setCommentsOpen] = React.useState<boolean>(false);
  const [selection, setSelection] = React.useState<IElementSelection | undefined>();
  const labelResolverRef: React.MutableRefObject<ElementLabelResolver | undefined> = React.useRef();
  const linksHandleRef: React.MutableRefObject<ILinksAdapter | undefined> = React.useRef();
  const [, setLinksVersion] = React.useState<number>(0);
  const commentsRef: React.MutableRefObject<IElementComment[]> = React.useRef<IElementComment[]>([]);
  commentsRef.current = comments;

  const commentCounts: Map<string, number> = React.useMemo(() => {
    const counts: Map<string, number> = new Map();
    comments.forEach(c => counts.set(c.elementId, (counts.get(c.elementId) ?? 0) + 1));
    return counts;
  }, [comments]);

  const commentErrorText: (e: unknown) => string = e =>
    strings.CommentsError.replace('{0}', (e as { message?: string })?.message ?? String(e));

  const loadComments: () => Promise<void> = React.useCallback(async () => {
    try {
      setComments(await service.getElementComments(fileUrl));
      setCommentsError(undefined);
    } catch (e) {
      setCommentsError(commentErrorText(e));
    }
  }, [service, fileUrl]);

  // Comments belong to the file, so they are reloaded (and the selection cleared) when another file opens.
  React.useEffect(() => {
    let cancelled: boolean = false;
    setComments([]);
    setSelection(undefined);
    setCommentsLoading(true);
    loadComments()
      .catch(() => { /* reported through commentsError */ })
      .finally(() => { if (!cancelled) { setCommentsLoading(false); } });
    return () => { cancelled = true; };
  }, [loadComments]);

  const selectElement: (s: IElementSelection | undefined) => void = React.useCallback((s: IElementSelection | undefined) => {
    setSelection(s);
    if (s && (commentsRef.current.some(c => c.elementId === s.id) || (linksHandleRef.current?.getLinks(s.id).length ?? 0) > 0)) {
      setCommentsOpen(true);
    }
  }, []);

  const exportPdf: () => void = () => {
    setExporting(true);
    setExportError(undefined);
    zoomHandleRef.current?.getSvg?.()
      .then(async svg => {
        if (svg) {
          const { exportSvgAsPdf } = await import(/* webpackChunkName: 'pdf-export' */ './exportPdf');
          await exportSvgAsPdf(svg, current.name);
        }
      })
      .catch(e => setExportError(strings.ExportPdfError.replace('{0}', (e as { message?: string })?.message ?? String(e))))
      .finally(() => setExporting(false));
  };

  const addComment: (elementId: string, text: string) => Promise<void> = async (elementId, text) => {
    try {
      await service.addElementComment(fileUrl, elementId, text);
      await loadComments();
    } catch (e) {
      setCommentsError(commentErrorText(e));
      throw e;
    }
  };

  const deleteComment: (id: string) => Promise<void> = async id => {
    try {
      await service.deleteElementComment(fileUrl, id);
      await loadComments();
    } catch (e) {
      setCommentsError(commentErrorText(e));
      throw e;
    }
  };

  const commentProps = {
    commentCounts,
    badgeTitle: (n: number) => strings.CommentBadgeTitle.replace('{0}', String(n)),
    onSelectElement: selectElement,
    labelResolverRef,
    linksHandleRef,
    linkBadgeTitle: (n: number) => strings.LinkBadgeTitle.replace('{0}', String(n)),
    onLinksChanged: () => setLinksVersion(v => v + 1)
  };

  const setElementLinks: (elementId: string, links: IElementLink[]) => void = (elementId, links) => {
    linksHandleRef.current?.setLinks(elementId, links);
    setLinksVersion(v => v + 1);
  };

  const close: (poppedAlready: boolean) => void = React.useCallback((poppedAlready: boolean) => {
    if (closedRef.current) {
      return;
    }
    closedRef.current = true;
    // Remove the history entry added on open, unless the user already navigated back past it.
    if (!poppedAlready && (window.history.state as Record<string, unknown> | null)?.[HISTORY_MARKER]) {
      window.history.back();
    }
    onClose();
  }, [onClose]);

  // Runs the action right away, or after the user confirmed discarding unsaved changes.
  const runUnlessDirty: (action: () => void) => void = React.useCallback((action: () => void) => {
    if (dirtyRef.current) {
      pendingActionRef.current = action;
      setConfirmOpen(true);
    } else {
      action();
    }
  }, []);

  const switchFile: (file: ICalledFile) => void = (file: ICalledFile) => {
    setCurrent(file);
    setMode('view');
    setDirty(false);
    dirtyRef.current = false;
  };

  const openCalledFile: (file: ICalledFile) => void = (file: ICalledFile) => {
    runUnlessDirty(() => {
      setHistory(h => [...h, current]);
      switchFile(file);
    });
  };

  const goBack: () => void = () => {
    const previous: ICalledFile | undefined = history[history.length - 1];
    if (previous) {
      runUnlessDirty(() => {
        setHistory(h => h.slice(0, -1));
        switchFile(previous);
      });
    }
  };

  // Offer an open button on call activities (.bpmn) and business rule tasks (.dmn) whose name matches a file in the same folder.
  React.useEffect(() => {
    let cancelled: boolean = false;
    setLinkResolver(undefined);
    setDecisionResolver(undefined);
    const folder: string = fileUrl.substring(0, fileUrl.lastIndexOf('/'));
    service.getFolderFiles(folder)
      .then(files => {
        if (cancelled) {
          return;
        }
        if (isDmn) {
          return;
        }
        const byName: Map<string, ICalledFile> = new Map();
        const decisionsByName: Map<string, ICalledFile> = new Map();
        files
          .filter(f => /\.bpmn$/i.test(f.name) && f.serverRelativeUrl !== fileUrl)
          .forEach(f => byName.set(normalizeProcessName(f.name.replace(/\.bpmn$/i, '')), { url: f.serverRelativeUrl, name: f.name }));
        files
          .filter(f => /\.dmn$/i.test(f.name))
          .forEach(f => decisionsByName.set(normalizeProcessName(f.name.replace(/\.dmn$/i, '')), { url: f.serverRelativeUrl, name: f.name }));
        setLinkResolver(() => (activityName: string) => byName.get(normalizeProcessName(activityName)));
        setDecisionResolver(() => (taskName: string) => decisionsByName.get(normalizeProcessName(taskName)));
      })
      .catch(() => { /* links are optional */ });
    return () => { cancelled = true; };
  }, [service, fileUrl, isDmn]);

  const requestClose: () => void = React.useCallback(() => {
    runUnlessDirty(() => close(false));
  }, [close, runUnlessDirty]);

  // Browser Back must not leave a dialog with unsaved edits lingering over another view.
  React.useEffect(() => {
    window.history.pushState({ [HISTORY_MARKER]: true }, '');
    const onPopState: () => void = () => {
      if (closedRef.current) {
        return;
      }
      if (dirtyRef.current) {
        window.history.pushState({ [HISTORY_MARKER]: true }, '');
        pendingActionRef.current = () => close(false);
        setConfirmOpen(true);
      } else {
        close(true);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [close]);

  const title: string = current.name;

  return (
    // SharePoint runs its own Fluent provider; a unique prefix avoids colliding style-tag ids.
    <IdPrefixProvider value="bpmn-dialog-">
    <FluentProvider theme={theme} style={{ background: 'transparent' }}>
      <Dialog
        open
        modalType="modal"
        onOpenChange={(_, data) => {
          if (!data.open) {
            requestClose();
          }
        }}
      >
        <DialogSurface style={{ width: '96vw', maxWidth: '96vw', height: '94vh', maxHeight: '94vh', background: backgroundColor, color: textColor,
          borderRadius: 8, overflow: 'hidden', boxSizing: 'border-box', padding: 24,
          boxShadow: '0 32px 64px rgba(0,0,0,0.28), 0 0 8px rgba(0,0,0,0.2)' }}>
          <DialogBody style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8, flex: '0 0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                {history.length > 0 && (
                  <Button size="small" appearance="subtle" icon={<ArrowLeftRegular />}
                    title={history[history.length - 1].name} onClick={goBack}>
                    {strings.BackButton}
                  </Button>
                )}
                <DialogTitle as="h2" style={{ margin: 0 }}>{title}</DialogTitle>
                {mode === 'edit' && (
                  <Button
                    size="small"
                    appearance="primary"
                    icon={<SaveRegular />}
                    disabled={saving}
                    onClick={() => {
                      setSaving(true);
                      (dirtyRef.current ? (saveHandleRef.current?.() ?? Promise.resolve(false)) : Promise.resolve(true))
                        .then(ok => {
                          if (ok) {
                            setDirty(false);
                            dirtyRef.current = false;
                            setMode('view');
                          }
                        })
                        .catch(() => { /* errors are shown by the modeler */ })
                        .finally(() => setSaving(false));
                    }}
                  >
                    {strings.SaveButton}
                  </Button>
                )}
                {mode === 'view' && (
                  <Button size="small" icon={<EditRegular />} onClick={() => setMode('edit')}>{strings.EditButton}</Button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 4, visibility: !isDmn || zoomSupported ? 'visible' : 'hidden' }} role="toolbar">
                <Button appearance="subtle" aria-label={strings.ZoomOutButton} title={strings.ZoomOutButton}
                  icon={<SubtractRegular />} onClick={() => zoomHandleRef.current?.zoomOut()} />
                <Button appearance="subtle" aria-label={strings.ZoomFitButton} title={strings.ZoomFitButton}
                  icon={<ZoomFitRegular />} onClick={() => zoomHandleRef.current?.fit()} />
                <Button appearance="subtle" aria-label={strings.ZoomInButton} title={strings.ZoomInButton}
                  icon={<AddRegular />} onClick={() => zoomHandleRef.current?.zoomIn()} />
              </div>
              <div style={{ justifySelf: 'end', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Button size="small" appearance="subtle" icon={<DocumentPdfRegular />}
                  disabled={exporting || (isDmn && !zoomSupported)} onClick={exportPdf}>
                  {strings.ExportPdfButton}
                </Button>
                <Button size="small" appearance={commentsOpen ? 'primary' : 'subtle'} icon={<CommentRegular />}
                  onClick={() => setCommentsOpen(o => !o)}>
                  {comments.length > 0 ? `${strings.DetailsButton} (${comments.length})` : strings.DetailsButton}
                </Button>
                {mode === 'edit' && !isDmn && (
                  <Checkbox
                    label={strings.LiveValidation}
                    checked={liveValidation}
                    onChange={(_, data) => setLiveValidation(!!data.checked)}
                  />
                )}
                <Button
                  appearance="subtle"
                  aria-label={strings.CloseButton}
                  icon={<DismissRegular />}
                  onClick={requestClose}
                />
              </div>
            </div>
            {exportError && (
              <MessageBar intent="error"><MessageBarBody>{exportError}</MessageBarBody></MessageBar>
            )}
            <DialogContent style={{ flex: '1 1 auto', minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'row' }}>
              <div style={{ flex: '1 1 auto', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {isDmn ? (
                <React.Suspense fallback={<Spinner />}>
                  <DmnDiagram
                    key={`${fileUrl}|${mode}`}
                    service={service}
                    fileUrl={fileUrl}
                    editable={mode === 'edit'}
                    isDarkTheme={isDarkTheme}
                    borderColor={textColor}
                    onDirtyChange={setDirty}
                    onZoomSupportedChange={setZoomSupported}
                    saveHandleRef={saveHandleRef}
                    zoomHandleRef={zoomHandleRef}
                    {...commentProps}
                  />
                </React.Suspense>
              ) : mode === 'edit' ? (
                <BpmnModeler
                  service={service}
                  fileUrl={fileUrl}
                  isDarkTheme={isDarkTheme}
                  backgroundColor={backgroundColor}
                  textColor={textColor}
                  fill
                  liveValidation={liveValidation}
                  linkResolver={linkResolver}
                  decisionResolver={decisionResolver}
                  onOpenLink={openCalledFile}
                  onDirtyChange={setDirty}
                  saveHandleRef={saveHandleRef}
                  zoomHandleRef={zoomHandleRef}
                  {...commentProps}
                />
              ) : (
                <BpmnViewer
                  service={service}
                  fileUrl={fileUrl}
                  fullPage={false}
                  fill
                  isDarkTheme={isDarkTheme}
                  backgroundColor={backgroundColor}
                  textColor={textColor}
                  zoomHandleRef={zoomHandleRef}
                  linkResolver={linkResolver}
                  decisionResolver={decisionResolver}
                  onOpenLink={openCalledFile}
                  {...commentProps}
                />
              )}
              </div>
              {commentsOpen && (
                <ElementPanel
                  links={selection ? (linksHandleRef.current?.getLinks(selection.id) ?? []) : []}
                  canEditLinks={mode === 'edit'}
                  service={service}
                  fileUrl={fileUrl}
                  onSetLinks={setElementLinks}
                  onOpenDiagram={openCalledFile}
                  comments={comments}
                  loading={commentsLoading}
                  error={commentsError}
                  selection={selection}
                  getLabel={labelResolverRef.current}
                  onAdd={addComment}
                  onDelete={deleteComment}
                  onShowAll={() => setSelection(undefined)}
                  onClose={() => setCommentsOpen(false)}
                />
              )}
            </DialogContent>
            <Dialog
              open={confirmOpen}
              modalType="alert"
              onOpenChange={(_, data) => { setConfirmOpen(data.open); if (!data.open) { pendingActionRef.current = undefined; } }}
            >
              <DialogSurface>
                <DialogBody>
                  <DialogTitle>{strings.DiscardTitle}</DialogTitle>
                  <DialogContent>{strings.DiscardMessage}</DialogContent>
                  <DialogActions>
                    <Button appearance="primary" onClick={() => setConfirmOpen(false)}>
                      {strings.KeepEditingButton}
                    </Button>
                    <Button
                      onClick={() => {
                        const action: (() => void) | undefined = pendingActionRef.current;
                        pendingActionRef.current = undefined;
                        setConfirmOpen(false);
                        action?.();
                      }}
                    >
                      {strings.DiscardButton}
                    </Button>
                  </DialogActions>
                </DialogBody>
              </DialogSurface>
            </Dialog>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </FluentProvider>
    </IdPrefixProvider>
  );
}
