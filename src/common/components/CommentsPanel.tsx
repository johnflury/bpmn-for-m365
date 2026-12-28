import * as React from 'react';
import { Button, MessageBar, MessageBarBody, Spinner, Text, Textarea } from '@fluentui/react-components';
import { DeleteRegular, DismissRegular } from '@fluentui/react-icons';

import * as strings from 'BpmnCommonStrings';
import type { IElementComment } from '../services/BpmnService';
import type { ElementLabelResolver, IElementSelection } from './elementComments';

export interface ICommentsPanelProps {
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

export default function CommentsPanel(props: ICommentsPanelProps): React.ReactElement<ICommentsPanelProps> {
  const { comments, loading, error, selection, getLabel, onAdd, onDelete, onShowAll, onClose } = props;
  const [text, setText] = React.useState<string>('');
  const [busy, setBusy] = React.useState<boolean>(false);

  React.useEffect(() => { setText(''); }, [selection?.id]);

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
      {selection && (
        <Button size="small" appearance="transparent" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={onShowAll}>
          {strings.ShowAllCommentsButton}
        </Button>
      )}
      {error && (
        <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>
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
              <Text size={200}>{c.authorName} · {new Date(c.createdDate).toLocaleString()}</Text>
              <Button size="small" appearance="subtle" disabled={busy} aria-label={strings.DeleteCommentButton}
                title={strings.DeleteCommentButton} icon={<DeleteRegular />} onClick={() => remove(c.id)} />
            </div>
            <Text style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.text}</Text>
          </div>
        ))}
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
