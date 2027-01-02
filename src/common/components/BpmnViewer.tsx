import * as React from 'react';
import {
  FluentProvider,
  MessageBar,
  MessageBarBody,
  MessageBarTitle,
  Spinner,
  webDarkTheme,
  webLightTheme
} from '@fluentui/react-components';
import NavigatedViewer from 'bpmn-js/lib/NavigatedViewer';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';

import * as strings from 'BpmnCommonStrings';
import styles from './BpmnViewer.module.scss';
import type { IBpmnViewerProps } from './IBpmnViewerProps';
import { fitViewport } from './fitViewport';
import { installCallActivityLinks } from './callActivityLinks';
import { installElementDetails } from './elementDetails';
import { LINKS_PREFIX, linksModdleDescriptor } from './linksModdle';

function getErrorMessage(error: unknown): string {
  const e: { message?: string } = (error ?? {}) as { message?: string };
  return e.message || String(error);
}

export default function BpmnViewer(props: IBpmnViewerProps): React.ReactElement<IBpmnViewerProps> {
  const { service, fileUrl, fullPage, fill, isDarkTheme, backgroundColor, textColor, zoomHandleRef, linkResolver, decisionResolver, onOpenLink, commentCounts, badgeTitle, onSelectElement, labelResolverRef, linksHandleRef, linkBadgeTitle, onLinksChanged } = props;

  const containerRef: React.RefObject<HTMLDivElement> = React.useRef<HTMLDivElement>(null);
  const [xml, setXml] = React.useState<string | undefined>();
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | undefined>();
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

  // Load the file content whenever the selected file changes.
  React.useEffect(() => {
    setXml(undefined);
    setError(undefined);
    if (!fileUrl) {
      setLoading(false);
      return;
    }

    let cancelled: boolean = false;
    setLoading(true);
    service.getFileText(fileUrl)
      .then(text => {
        if (!cancelled) {
          setXml(text);
          setLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(strings.LoadFileError.replace('{0}', getErrorMessage(e)));
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [service, fileUrl]);

  // (Re)create the viewer when the XML or theme colors change.
  React.useEffect(() => {
    const container: HTMLDivElement | null = containerRef.current;
    if (!container || xml === undefined) {
      return;
    }

    let cancelled: boolean = false;
    const viewer: NavigatedViewer = new NavigatedViewer({
      moddleExtensions: { [LINKS_PREFIX]: linksModdleDescriptor },
      container,
      bpmnRenderer: {
        defaultFillColor: backgroundColor,
        defaultStrokeColor: textColor
      }
    });

    const refreshProcessLinks: () => void = installCallActivityLinks(
      viewer as never, () => resolverRef.current, () => openRef.current,
      name => strings.OpenCalledProcess.replace('{0}', name)
    );
    const refreshDecisionLinks: () => void = installCallActivityLinks(
      viewer as never, () => decisionResolverRef.current, () => openRef.current,
      name => strings.OpenCalledProcess.replace('{0}', name), 'bpmn:BusinessRuleTask'
    );
    refreshLinksRef.current = () => { refreshProcessLinks(); refreshDecisionLinks(); };

    const comments = installElementDetails(viewer as never, 'bpmn', {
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
      const canvas = viewer.get('canvas') as { zoom: (v?: number | string) => number };
      zoomHandleRef.current = {
        zoomIn: () => canvas.zoom(canvas.zoom() * 1.25),
        zoomOut: () => canvas.zoom(canvas.zoom() / 1.25),
        fit: () => fitViewport(canvas as never),
        getSvg: async () => (viewer as unknown as { saveSVG: () => Promise<{ svg: string }> }).saveSVG().then(r => r.svg)
      };
    }
    const fit: () => void = () => {
      try {
        fitViewport(viewer.get('canvas') as never);
      } catch {
        // viewport not ready or nothing imported yet
      }
    };

    viewer.importXML(xml)
      .then(() => {
        if (!cancelled) {
          setError(undefined);
          fit();
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(strings.InvalidBpmnError.replace('{0}', getErrorMessage(e)));
        }
      });

    const observer: ResizeObserver = new ResizeObserver(fit);
    observer.observe(container);

    return () => {
      cancelled = true;
      observer.disconnect();
      refreshLinksRef.current = undefined;
      refreshCommentsRef.current = undefined;
      viewer.destroy();
    };
  }, [xml, backgroundColor, textColor]);

  let status: React.ReactElement | undefined;
  if (error) {
    status = (
      <MessageBar intent="error">
        <MessageBarBody>
          <MessageBarTitle>{strings.ErrorTitle}</MessageBarTitle>
          {error}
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

  const showCanvas: boolean = xml !== undefined && !error;

  return (
    <FluentProvider theme={isDarkTheme ? webDarkTheme : webLightTheme}
      style={fill ? { background: 'transparent', display: 'flex', flexDirection: 'column', flex: '1 1 auto', height: '100%', minHeight: 0 } : { background: 'transparent' }}>
      <section className={`${styles.bpmnViewer} ${fill ? styles.fill : ''}`}>
        {status && <div className={styles.status}>{status}</div>}
        <div
          ref={containerRef}
          className={styles.canvas}
          role="img"
          aria-label={fileUrl}
          style={{
            display: showCanvas ? 'block' : 'none',
            height: fill ? undefined : fullPage ? 'calc(100vh - 160px)' : undefined,
            background: backgroundColor
          }}
        />
      </section>
    </FluentProvider>
  );
}
