import * as React from 'react';
import {
  Button,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  Spinner
} from '@fluentui/react-components';
import DmnModeler from 'dmn-js/lib/Modeler';
import DmnNavigatedViewer from 'dmn-js/lib/NavigatedViewer';
import 'dmn-js/dist/assets/diagram-js.css';
import 'dmn-js/dist/assets/dmn-js-shared.css';
import 'dmn-js/dist/assets/dmn-js-drd.css';
import 'dmn-js/dist/assets/dmn-js-decision-table.css';
import 'dmn-js/dist/assets/dmn-js-decision-table-controls.css';
import 'dmn-js/dist/assets/dmn-js-literal-expression.css';
import 'dmn-js/dist/assets/dmn-js-boxed-expression.css';
import 'dmn-js/dist/assets/dmn-js-boxed-expression-controls.css';
import './dmn-font.css';

import * as strings from 'BpmnCommonStrings';
import styles from './DmnDiagram.module.scss';
import type { IDmnDiagramProps } from './IDmnDiagramProps';
import { BpmnConflictError } from '../services/BpmnService';
import { fitViewport } from './fitViewport';
import { installElementDetails } from './elementDetails';
import { LINKS_PREFIX, linksModdleDescriptor } from './linksModdle';

function getErrorMessage(error: unknown): string {
  const e: { message?: string } = (error ?? {}) as { message?: string };
  return e.message || String(error);
}

type ICanvas = { zoom: (v?: number | string) => number };

// Shows a DMN file (DRD, decision tables, literal expressions) read-only or editable.
export default function DmnDiagram(props: IDmnDiagramProps): React.ReactElement<IDmnDiagramProps> {
  const { service, fileUrl, editable, borderColor, onDirtyChange, onZoomSupportedChange, zoomHandleRef, saveHandleRef, commentCounts, badgeTitle, onSelectElement, labelResolverRef, linksHandleRef, linkBadgeTitle, onLinksChanged } = props;

  const containerRef: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const dmnRef: React.MutableRefObject<DmnModeler | undefined> = React.useRef<DmnModeler | undefined>();
  const [xml, setXml] = React.useState<string | undefined>();
  const [loading, setLoading] = React.useState<boolean>(false);
  const [loadError, setLoadError] = React.useState<string | undefined>();
  const [saveError, setSaveError] = React.useState<string | undefined>();
  const [dirty, setDirty] = React.useState<boolean>(false);
  const [conflict, setConflict] = React.useState<boolean>(false);
  const [savedCopyName, setSavedCopyName] = React.useState<string | undefined>();
  const [reloadKey, setReloadKey] = React.useState<number>(0);
  const etagRef: React.MutableRefObject<string | undefined> = React.useRef<string | undefined>();
  const dirtyRef: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  dirtyRef.current = dirty;
  const commentCountsRef = React.useRef(commentCounts);
  commentCountsRef.current = commentCounts;
  const selectRef = React.useRef(onSelectElement);
  selectRef.current = onSelectElement;
  const badgeTitleRef = React.useRef(badgeTitle);
  badgeTitleRef.current = badgeTitle;
  const linkBadgeTitleRef = React.useRef(linkBadgeTitle);
  linkBadgeTitleRef.current = linkBadgeTitle;
  const linksChangedRef = React.useRef(onLinksChanged);
  linksChangedRef.current = onLinksChanged;
  const refreshCommentsRef: React.MutableRefObject<(() => void) | undefined> = React.useRef();

  React.useEffect(() => { refreshCommentsRef.current?.(); }, [commentCounts]);

  React.useEffect(() => {
    if (onDirtyChange) {
      onDirtyChange(dirty);
    }
  }, [dirty, onDirtyChange]);

  React.useEffect(() => {
    setXml(undefined);
    setLoadError(undefined);
    setSaveError(undefined);
    setDirty(false);
    setConflict(false);
    setSavedCopyName(undefined);
    if (!fileUrl) {
      setLoading(false);
      return;
    }

    let cancelled: boolean = false;
    setLoading(true);
    service.getFile(fileUrl)
      .then(({ text, etag }) => {
        if (!cancelled) {
          etagRef.current = etag;
          setXml(text);
          setLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadError(strings.LoadFileError.replace('{0}', getErrorMessage(e)));
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [service, fileUrl, reloadKey]);

  // (Re)create the dmn-js instance for the loaded XML.
  React.useEffect(() => {
    const container: HTMLDivElement | null = containerRef.current;
    if (!container || xml === undefined) {
      return;
    }

    let cancelled: boolean = false;
    const dmn: DmnModeler = editable
      ? new DmnModeler({ container, moddleExtensions: { [LINKS_PREFIX]: linksModdleDescriptor } })
      : new DmnNavigatedViewer({ container, moddleExtensions: { [LINKS_PREFIX]: linksModdleDescriptor } });
    dmnRef.current = dmn;

    const activeCanvas: () => ICanvas | undefined = () =>
      dmn.getActiveView()?.type === 'drd'
        ? dmn.getActiveViewer()?.get('canvas') as ICanvas | undefined
        : undefined;
    const fitCanvas: () => void = () => {
      const c: ICanvas | undefined = activeCanvas();
      if (c) {
        fitViewport(c as never);
      }
    };

    if (zoomHandleRef) {
      zoomHandleRef.current = {
        zoomIn: () => { const c: ICanvas | undefined = activeCanvas(); c?.zoom(c.zoom() * 1.25); },
        zoomOut: () => { const c: ICanvas | undefined = activeCanvas(); c?.zoom(c.zoom() / 1.25); },
        fit: () => fitCanvas(),
        getSvg: async () => {
          const viewer: unknown = dmn.getActiveView()?.type === 'drd' ? dmn.getActiveViewer() : undefined;
          return viewer ? (await (viewer as { saveSVG: () => Promise<{ svg: string }> }).saveSVG()).svg : undefined;
        }
      };
    }

    dmn.on('viewer.created', ({ viewer }) => {
      viewer?.on('commandStack.changed', () => setDirty(true));
      // The event's own `type` is the event name, so the DRD viewer is recognised by its diagram-js overlays.
      if (viewer && viewer.get('overlays', false)) {
        const comments = installElementDetails(viewer as never, 'dmn', {
          getCommentCounts: () => commentCountsRef.current ?? new Map(),
          getSelect: () => selectRef.current,
          getCommentBadgeTitle: () => badgeTitleRef.current,
          getLinkBadgeTitle: () => linkBadgeTitleRef.current,
          getOnLinksChanged: () => linksChangedRef.current
        });
        refreshCommentsRef.current = comments.refresh;
        if (labelResolverRef) {
          labelResolverRef.current = comments.getLabel;
        }
        if (linksHandleRef) {
          linksHandleRef.current = comments.links;
        }
      }
    });
    dmn.on('views.changed', () => {
      onZoomSupportedChange?.(dmn.getActiveView()?.type === 'drd');
    });

    dmn.importXML(xml)
      .then(() => {
        if (!cancelled) {
          setLoadError(undefined);
          onZoomSupportedChange?.(dmn.getActiveView()?.type === 'drd');
          fitCanvas();
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadError(strings.InvalidDmnError.replace('{0}', getErrorMessage(e)));
        }
      });

    return () => {
      cancelled = true;
      dmnRef.current = undefined;
      refreshCommentsRef.current = undefined;
      dmn.destroy();
    };
  }, [xml, editable]);

  const save: () => Promise<boolean> = React.useCallback(async () => {
    const dmn: DmnModeler | undefined = dmnRef.current;
    if (!dmn || !fileUrl) {
      return false;
    }
    let ok: boolean = false;
    setSaveError(undefined);
    setConflict(false);
    try {
      const { xml: out } = await dmn.saveXML({ format: true });
      const newEtag: string = await service.saveFileText(fileUrl, out ?? '', etagRef.current);
      // eslint-disable-next-line require-atomic-updates
      etagRef.current = newEtag;
      setDirty(false);
      setSavedCopyName(undefined);
      ok = true;
    } catch (e) {
      if (e instanceof BpmnConflictError) {
        setConflict(true);
      } else {
        setSaveError(strings.SaveError.replace('{0}', getErrorMessage(e)));
      }
    }
    return ok;
  }, [service, fileUrl]);

  if (saveHandleRef) {
    saveHandleRef.current = save;
  }

  const saveCopy: () => Promise<void> = React.useCallback(async () => {
    const dmn: DmnModeler | undefined = dmnRef.current;
    if (!dmn || !fileUrl) {
      return;
    }
    setSaveError(undefined);
    try {
      const { xml: out } = await dmn.saveXML({ format: true });
      const name: string = await service.saveCopy(fileUrl, out ?? '');
      setConflict(false);
      setSavedCopyName(name);
    } catch (e) {
      setSaveError(strings.SaveError.replace('{0}', getErrorMessage(e)));
    }
  }, [service, fileUrl]);

  // Warn before leaving with unsaved changes; Ctrl/Cmd+S saves.
  React.useEffect(() => {
    if (!editable) {
      return;
    }
    const onBeforeUnload: (e: BeforeUnloadEvent) => void = e => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const onKeyDown: (e: KeyboardEvent) => void = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && dmnRef.current) {
        e.preventDefault();
        save().catch(() => { /* handled in save */ });
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [save, editable]);

  let status: React.ReactElement | undefined;
  if (loadError) {
    status = (
      <MessageBar intent="error">
        <MessageBarBody>
          <MessageBarTitle>{strings.ErrorTitle}</MessageBarTitle>
          {loadError}
        </MessageBarBody>
      </MessageBar>
    );
  } else if (loading) {
    status = <Spinner label={strings.Loading} />;
  }

  const showCanvas: boolean = xml !== undefined && !loadError;

  return (
    <section className={styles.dmnDiagram}>
      {status && <div className={styles.status}>{status}</div>}
      {conflict && (
        <MessageBar intent="warning">
          <MessageBarBody>{strings.ConflictError}</MessageBarBody>
          <MessageBarActions>
            <Button onClick={() => { saveCopy().catch(() => { /* handled in saveCopy */ }); }}>
              {strings.SaveCopyButton}
            </Button>
            <Button onClick={() => setReloadKey(k => k + 1)}>{strings.ReloadButton}</Button>
          </MessageBarActions>
        </MessageBar>
      )}
      {savedCopyName && (
        <MessageBar intent="success">
          <MessageBarBody>{strings.SavedCopy.replace('{0}', savedCopyName)}</MessageBarBody>
        </MessageBar>
      )}
      {saveError && (
        <MessageBar intent="error">
          <MessageBarBody>{saveError}</MessageBarBody>
        </MessageBar>
      )}
      <div
        ref={containerRef}
        className={styles.canvas}
        tabIndex={-1}
        style={{ display: showCanvas ? 'block' : 'none', borderColor: editable ? borderColor : 'transparent' }}
      />
    </section>
  );
}
