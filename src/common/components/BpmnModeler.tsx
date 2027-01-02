import * as React from 'react';
import {
  Button,
  FluentProvider,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  Spinner,
  Text,
  webDarkTheme,
  webLightTheme
} from '@fluentui/react-components';
import { SaveRegular } from '@fluentui/react-icons';
import Modeler from 'bpmn-js/lib/Modeler';
import lintModule from 'bpmn-js-bpmnlint';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';
import './bpmn-font.css';

import * as strings from 'BpmnCommonStrings';
import styles from './BpmnModeler.module.scss';
import type { IBpmnModelerProps } from './IBpmnModelerProps';
import { BpmnConflictError } from '../services/BpmnService';
import { bpmnlintConfig } from '../bpmnlint/lintConfig';
import { fitViewport } from './fitViewport';
import { installCallActivityLinks } from './callActivityLinks';
import { installElementDetails } from './elementDetails';
import { LINKS_PREFIX, linksModdleDescriptor } from './linksModdle';

interface ILinting {
  update: () => void;
  toggle: (active?: boolean) => boolean;
  isActive: () => boolean;
}

// bpmn-js-bpmnlint re-lints on every change even while its overlays are off, so when
// validation is disabled its update() is replaced by a no-op and no linting runs at all.
function applyLiveValidation(modeler: Modeler, enabled: boolean): void {
  const linting: ILinting = modeler.get('linting') as ILinting;
  if (enabled) {
    delete (linting as Partial<ILinting>).update;
    if (linting.isActive()) {
      linting.update();
    } else {
      linting.toggle(true);
    }
  } else {
    linting.update = () => { /* validation disabled */ };
    linting.toggle(false);
  }
}

function getErrorMessage(error: unknown): string {
  const e: { message?: string } = (error ?? {}) as { message?: string };
  return e.message || String(error);
}

export default function BpmnModeler(props: IBpmnModelerProps): React.ReactElement<IBpmnModelerProps> {
  const { service, fileUrl, isDarkTheme, backgroundColor, textColor, fill, liveValidation = true, onDirtyChange, saveHandleRef, zoomHandleRef, linkResolver, decisionResolver, onOpenLink, commentCounts, badgeTitle, onSelectElement, labelResolverRef, linksHandleRef, linkBadgeTitle, onLinksChanged } = props;
  const liveValidationRef: React.MutableRefObject<boolean> = React.useRef<boolean>(liveValidation);
  liveValidationRef.current = liveValidation;
  const resolverRef = React.useRef(linkResolver);
  resolverRef.current = linkResolver;
  const decisionResolverRef = React.useRef(decisionResolver);
  decisionResolverRef.current = decisionResolver;
  const openRef = React.useRef(onOpenLink);
  openRef.current = onOpenLink;
  const refreshLinksRef: React.MutableRefObject<(() => void) | undefined> = React.useRef();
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

  React.useEffect(() => { refreshLinksRef.current?.(); }, [linkResolver, decisionResolver]);

  const containerRef: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const modelerRef: React.MutableRefObject<Modeler | undefined> = React.useRef<Modeler | undefined>();
  const colorsRef: React.MutableRefObject<{ bg: string; fg: string }> =
    React.useRef({ bg: backgroundColor, fg: textColor });
  colorsRef.current = { bg: backgroundColor, fg: textColor };

  // workingXml is what the modeler is (re)created from; edits survive theme changes.
  const [workingXml, setWorkingXml] = React.useState<string | undefined>();
  const [themeKey, setThemeKey] = React.useState<number>(0);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [loadError, setLoadError] = React.useState<string | undefined>();
  const [saveError, setSaveError] = React.useState<string | undefined>();
  const [dirty, setDirty] = React.useState<boolean>(false);
  const [saving, setSaving] = React.useState<boolean>(false);
  const [justSaved, setJustSaved] = React.useState<boolean>(false);
  const [conflict, setConflict] = React.useState<boolean>(false);
  const [savedCopyName, setSavedCopyName] = React.useState<string | undefined>();
  const [reloadKey, setReloadKey] = React.useState<number>(0);
  const etagRef: React.MutableRefObject<string | undefined> = React.useRef<string | undefined>();
  const dirtyRef: React.MutableRefObject<boolean> = React.useRef<boolean>(false);
  dirtyRef.current = dirty;

  React.useEffect(() => {
    if (onDirtyChange) {
      onDirtyChange(dirty);
    }
  }, [dirty, onDirtyChange]);

  React.useEffect(() => {
    setWorkingXml(undefined);
    setLoadError(undefined);
    setSaveError(undefined);
    setDirty(false);
    setJustSaved(false);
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
          setWorkingXml(text);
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

  // Create the modeler for the current XML / theme generation.
  React.useEffect(() => {
    const container: HTMLDivElement | null = containerRef.current;
    if (!container || workingXml === undefined) {
      return;
    }

    let cancelled: boolean = false;
    const modeler: Modeler = new Modeler({
      moddleExtensions: { [LINKS_PREFIX]: linksModdleDescriptor },
      container,
      keyboard: { bindTo: container },
      additionalModules: [lintModule],
      linting: { bpmnlint: bpmnlintConfig, active: true },
      bpmnRenderer: {
        defaultFillColor: colorsRef.current.bg,
        defaultStrokeColor: colorsRef.current.fg
      }
    });
    modelerRef.current = modeler;
    if (!liveValidationRef.current) {
      applyLiveValidation(modeler, false);
    }

    const refreshProcessLinks: () => void = installCallActivityLinks(
      modeler as never, () => resolverRef.current, () => openRef.current,
      name => strings.OpenCalledProcess.replace('{0}', name)
    );
    const refreshDecisionLinks: () => void = installCallActivityLinks(
      modeler as never, () => decisionResolverRef.current, () => openRef.current,
      name => strings.OpenCalledProcess.replace('{0}', name), 'bpmn:BusinessRuleTask'
    );
    refreshLinksRef.current = () => { refreshProcessLinks(); refreshDecisionLinks(); };
    const comments = installElementDetails(modeler as never, 'bpmn', {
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

    if (zoomHandleRef) {
      const canvas = modeler.get('canvas') as { zoom: (v?: number | string) => number };
      zoomHandleRef.current = {
        zoomIn: () => canvas.zoom(canvas.zoom() * 1.25),
        zoomOut: () => canvas.zoom(canvas.zoom() / 1.25),
        fit: () => fitViewport(canvas as never),
        getSvg: async () => (modeler as unknown as { saveSVG: () => Promise<{ svg: string }> }).saveSVG().then(r => r.svg)
      };
    }

    modeler.importXML(workingXml)
      .then(() => {
        if (cancelled) {
          return;
        }
        setLoadError(undefined);
        fitViewport(modeler.get('canvas') as never);
        (modeler.get('eventBus') as { on: (e: string, cb: () => void) => void })
          .on('commandStack.changed', () => {
            setDirty(true);
            setJustSaved(false);
          });
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadError(strings.InvalidBpmnError.replace('{0}', getErrorMessage(e)));
        }
      });

    return () => {
      cancelled = true;
      modelerRef.current = undefined;
      refreshLinksRef.current = undefined;
      refreshCommentsRef.current = undefined;
      modeler.destroy();
    };
  }, [workingXml, themeKey]);

  React.useEffect(() => {
    if (modelerRef.current) {
      applyLiveValidation(modelerRef.current, liveValidation);
    }
  }, [liveValidation]);

  // On theme change, snapshot current edits and recreate the modeler with the new colors.
  const firstColorRun: React.MutableRefObject<boolean> = React.useRef<boolean>(true);
  React.useEffect(() => {
    if (firstColorRun.current) {
      firstColorRun.current = false;
      return;
    }
    const modeler: Modeler | undefined = modelerRef.current;
    if (!modeler) {
      return;
    }
    modeler.saveXML({ format: true })
      .then(({ xml }) => {
        if (xml !== undefined && modelerRef.current === modeler) {
          setWorkingXml(xml);
          setThemeKey(k => k + 1);
        }
      })
      .catch(() => { /* keep the current modeler on failure */ });
  }, [backgroundColor, textColor]);

  const save: () => Promise<boolean> = React.useCallback(async () => {
    const modeler: Modeler | undefined = modelerRef.current;
    if (!modeler || !fileUrl) {
      return false;
    }
    let ok: boolean = false;
    setSaving(true);
    setSaveError(undefined);
    setConflict(false);
    try {
      const { xml } = await modeler.saveXML({ format: true });
      const newEtag: string = await service.saveFileText(fileUrl, xml ?? '', etagRef.current);
      // eslint-disable-next-line require-atomic-updates
      etagRef.current = newEtag;
      setDirty(false);
      setJustSaved(true);
      setSavedCopyName(undefined);
      ok = true;
    } catch (e) {
      if (e instanceof BpmnConflictError) {
        setConflict(true);
      } else {
        setSaveError(strings.SaveError.replace('{0}', getErrorMessage(e)));
      }
    } finally {
      setSaving(false);
    }
    return ok;
  }, [service, fileUrl]);

  if (saveHandleRef) {
    saveHandleRef.current = save;
  }

  const saveCopy: () => Promise<void> = React.useCallback(async () => {
    const modeler: Modeler | undefined = modelerRef.current;
    if (!modeler || !fileUrl) {
      return;
    }
    setSaving(true);
    setSaveError(undefined);
    try {
      const { xml } = await modeler.saveXML({ format: true });
      const name: string = await service.saveCopy(fileUrl, xml ?? '');
      setConflict(false);
      setSavedCopyName(name);
    } catch (e) {
      setSaveError(strings.SaveError.replace('{0}', getErrorMessage(e)));
    } finally {
      setSaving(false);
    }
  }, [service, fileUrl]);

  // Warn before leaving with unsaved changes; Ctrl/Cmd+S saves.
  React.useEffect(() => {
    const onBeforeUnload: (e: BeforeUnloadEvent) => void = e => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const onKeyDown: (e: KeyboardEvent) => void = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && modelerRef.current) {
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
  }, [save]);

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
  } else if (!fileUrl) {
    status = (
      <MessageBar intent="info">
        <MessageBarBody>{strings.NoFileSelected}</MessageBarBody>
      </MessageBar>
    );
  }

  const showEditor: boolean = workingXml !== undefined && !loadError;

  return (
    <FluentProvider theme={isDarkTheme ? webDarkTheme : webLightTheme}
      style={fill ? { background: 'transparent', display: 'flex', flexDirection: 'column', flex: '1 1 auto', height: '100%', minHeight: 0 } : { background: 'transparent' }}>
      <section className={`${styles.bpmnModeler} ${fill ? styles.fill : ''}`}>
        {status && <div className={styles.status}>{status}</div>}
        {showEditor && !saveHandleRef && (
          <div className={styles.toolbar} role="toolbar">
            <Button
              appearance="primary"
              icon={<SaveRegular />}
              disabled={!dirty || saving}
              onClick={() => { save().catch(() => { /* handled in save */ }); }}
            >
              {strings.SaveButton}
            </Button>
            <Text role="status" aria-live="polite">
              {saving ? strings.Saving : dirty ? strings.UnsavedChanges : justSaved ? strings.Saved : ''}
            </Text>
          </div>
        )}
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
          style={{
            display: showEditor ? 'block' : 'none',
            background: backgroundColor,
            borderColor: textColor
          }}
        />
      </section>
    </FluentProvider>
  );
}
