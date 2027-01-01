import * as React from 'react';
import { Button, Input, MessageBar, MessageBarBody, Spinner, Text, Textarea } from '@fluentui/react-components';
import { DeleteRegular, DismissRegular } from '@fluentui/react-icons';

import * as strings from 'BpmnCommonStrings';
import type { IElementComment } from '../services/BpmnService';
import type { ElementLabelResolver, IElementSelection } from './elementDetails';
import { asDiagramFile, isLinkBroken, normalizeHref, toOpenUrl } from './elementLinks';
import type { IElementLink } from './elementLinks';

import DocumentPicker from './DocumentPicker';
import type { BpmnService } from '../services/BpmnService';

export interface IElementPanelProps {
  links: IElementLink[];
  canEditLinks: boolean;
  service: BpmnService;
  // The open diagram; the document picker starts in its folder.
  fileUrl: string;
  onOpenDiagram: (file: { url: string; name: string }) => void;
  onSetLinks: (elementId: string, links: IElementLink[]) => void;
  comments: IElementComment[];
  loading: boolean;
  error?: string;
  // The element the user clicked; comments are filtered to it and can be added.
  selection?: IElementSelection;
  getLabel?: ElementLabelResolver;
  onAdd: (elementId: string, text: string) => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
  onShowAll: () => void;
  onClose: () => void;
}

// Same warning glyph as the bpmn-js-bpmnlint markers, in its warning colour.
const WARNING_SVG: string = '<svg viewBox="0 0 512 512" width="10" height="10" xmlns="http://www.w3.org/2000/svg"><path d="m256 323.95c-45.518 0-82.419 34.576-82.419 77.229 0 42.652 36.9 77.229 82.419 77.229 45.518 0 82.419-34.577 82.419-77.23 0-42.652-36.9-77.229-82.419-77.229zm-80.561-271.8 11.61 204.35c.544 9.334 8.78 16.64 18.755 16.64h100.39c9.975 0 18.211-7.306 18.754-16.64l11.611-204.35c.587-10.082-7.98-18.56-18.754-18.56h-123.62c-10.775 0-19.34 8.478-18.753 18.56z" fill="currentColor"/></svg>';

function BrokenLinkMarker(props: { title: string }): React.ReactElement {
  return (
    <span role="img" aria-label={props.title} title={props.title}
      style={{ flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 16, height: 16,
        borderRadius: '50%', background: 'hsl(28, 100%, 45%)', color: '#fff' }}
      dangerouslySetInnerHTML={{ __html: WARNING_SVG }} />
  );
}

// An invalid or empty locale makes toLocaleString throw, which would unmount the whole dialog.
function formatDate(value: string, locale: string | undefined): string {
  const date: Date = new Date(value);
  try {
    return date.toLocaleString(locale || undefined);
  } catch {
    return date.toLocaleString();
  }
}

export default function ElementPanel(props: IElementPanelProps): React.ReactElement<IElementPanelProps> {
  const { links, canEditLinks, onOpenDiagram, service, fileUrl, onSetLinks, comments, loading, error, selection, getLabel, onAdd, onDelete, onShowAll, onClose } = props;
  const [text, setText] = React.useState<string>('');
  const [busy, setBusy] = React.useState<boolean>(false);
  const [linkTitle, setLinkTitle] = React.useState<string>('');
  const [linkUrl, setLinkUrl] = React.useState<string>('');
  const [pickerOpen, setPickerOpen] = React.useState<boolean>(false);
  const [linkError, setLinkError] = React.useState<boolean>(false);

  const [broken, setBroken] = React.useState<Set<string>>(new Set());
  const hrefKey: string = links.map(l => l.href).join('\n');
  React.useEffect(() => {
    let cancelled: boolean = false;
    setBroken(new Set());
    links.forEach(l => {
      isLinkBroken(l.href)
        .then(isBroken => { if (isBroken && !cancelled) { setBroken(b => new Set(b).add(l.href)); } })
        .catch(() => { /* an unreachable check is not a broken link */ });
    });
    return () => { cancelled = true; };
  }, [hrefKey]);

  React.useEffect(() => { setText(''); setLinkTitle(''); setLinkUrl(''); setLinkError(false); setPickerOpen(false); }, [selection?.id]);

  const addLink: (title: string, href: string | undefined) => void = (title, href) => {
    if (!selection) { return; }
    if (!href) { setLinkError(true); return; }
    onSetLinks(selection.id, [...links, { title: title.trim() || href, href }]);
    setLinkTitle(''); setLinkUrl(''); setLinkError(false);
  };

  const visible: IElementComment[] = selection ? comments.filter(c => c.elementId === selection.id) : comments;

  const add: () => void = () => {
    const value: string = text.trim();
    if (!selection || !value) {
      return;
    }
    setBusy(true);
    onAdd(selection.id, value)
      .then(() => setText(''))
      .catch(() => { /* the host shows the error */ })
      .finally(() => setBusy(false));
  };

  const remove: (id: string) => void = id => {
    setBusy(true);
    onDelete(id)
      .catch(() => { /* the host shows the error */ })
      .finally(() => setBusy(false));
  };

  return (
    <aside style={{ width: 320, flex: '0 0 320px', display: 'flex', flexDirection: 'column', minHeight: 0,
      borderLeft: '1px solid rgba(128,128,128,0.4)', paddingLeft: 12, marginLeft: 12, gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text weight="semibold" size={400}>
          {selection ? selection.label : strings.CommentsAll}
        </Text>
        <Button size="small" appearance="subtle" aria-label={strings.CloseButton} icon={<DismissRegular />} onClick={onClose} />
      </div>
      {error && (
        <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>
      )}
      {selection && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Text weight="semibold">{strings.LinksHeading}</Text>
          {links.length === 0 && <Text size={200} italic>{strings.NoLinks}</Text>}
          {links.map((l, i) => (
            <div key={`${l.href}-${i}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <a href={toOpenUrl(l.href)} target="_blank" rel="noopener noreferrer" title={l.href}
                onClick={e => {
                  const diagram = asDiagramFile(l.href);
                  if (diagram) {
                    e.preventDefault();
                    onOpenDiagram(diagram);
                  }
                }}
                style={{ overflowWrap: 'anywhere', color: 'inherit' }}>{l.title || l.href}</a>
              {broken.has(l.href) && <BrokenLinkMarker title={strings.BrokenLinkTitle} />}
              </span>
              {canEditLinks && (
                <Button size="small" appearance="subtle" aria-label={strings.DeleteLinkButton} title={strings.DeleteLinkButton}
                  icon={<DeleteRegular />} onClick={() => onSetLinks(selection.id, links.filter((_, j) => j !== i))} />
              )}
            </div>
          ))}
          {canEditLinks && (
            <>
              <Input value={linkTitle} placeholder={strings.LinkTitlePlaceholder} onChange={(_, d) => setLinkTitle(d.value)} />
              <Input value={linkUrl} placeholder={strings.LinkUrlPlaceholder} onChange={(_, d) => { setLinkUrl(d.value); setLinkError(false); }} />
              {linkError && <Text size={200} style={{ color: '#b10e1c' }}>{strings.InvalidLinkUrl}</Text>}
              <Button disabled={!linkUrl.trim()} onClick={() => addLink(linkTitle, normalizeHref(linkUrl))}>{strings.AddLinkButton}</Button>
              <Button appearance="subtle" onClick={() => setPickerOpen(o => !o)}>{strings.PickDocumentButton}</Button>
              {pickerOpen && (
                <DocumentPicker service={service} fileUrl={fileUrl}
                  onPick={(name, url) => {
                    setLinkUrl(url);
                    setLinkTitle(t => t.trim() ? t : name);
                    setLinkError(false);
                    setPickerOpen(false);
                  }} />
              )}
            </>
          )}
          <hr style={{ width: '100%', border: 0, borderTop: '1px solid rgba(128,128,128,0.4)' }} />
          <Text weight="semibold">{strings.CommentsHeading}</Text>
        </div>
      )}
      <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {loading && <Spinner size="tiny" label={strings.Loading} />}
        {!loading && visible.length === 0 && <Text italic>{strings.NoComments}</Text>}
        {visible.map(c => (
          <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {!selection && (
              <Text size={200} weight="semibold">{getLabel?.(c.elementId) ?? strings.RemovedElement}</Text>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
              <Text size={200}>{c.authorName} · {formatDate(c.createdDate, service.locale)}</Text>
              <Button size="small" appearance="subtle" disabled={busy} aria-label={strings.DeleteCommentButton}
                title={strings.DeleteCommentButton} icon={<DeleteRegular />} onClick={() => remove(c.id)} />
            </div>
            <Text style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.text}</Text>
          </div>
        ))}
        {selection && (
          <Button size="small" appearance="transparent" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={onShowAll}>
            {strings.ShowAllCommentsButton}
          </Button>
        )}
      </div>
      {selection ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Textarea value={text} placeholder={strings.AddCommentPlaceholder} resize="vertical"
            onChange={(_, d) => setText(d.value)} disabled={busy} />
          <Button appearance="primary" disabled={busy || !text.trim()} onClick={add}>{strings.AddCommentButton}</Button>
        </div>
      ) : (
        <Text size={200} italic>{strings.CommentsHint}</Text>
      )}
    </aside>
  );
}
