import * as React from 'react';
import { Button, Spinner, Text } from '@fluentui/react-components';
import { ArrowUpRegular, DocumentRegular, FolderRegular } from '@fluentui/react-icons';

import * as strings from 'BpmnCommonStrings';
import type { BpmnService, IFolderEntry } from '../services/BpmnService';

export interface IDocumentPickerProps {
  service: BpmnService;
  fileUrl: string;
  onPick: (name: string, serverRelativeUrl: string) => void;
}

const parentOf: (url: string) => string = url => url.substring(0, url.lastIndexOf('/'));

const encodePath: (url: string) => string = url => url.split('/').map(encodeURIComponent).join('/');

// Browses the document library of the open diagram (starting in its folder) and returns the chosen file.
export default function DocumentPicker(props: IDocumentPickerProps): React.ReactElement<IDocumentPickerProps> {
  const { service, fileUrl, onPick } = props;
  const [folder, setFolder] = React.useState<string>(parentOf(fileUrl));
  const [root, setRoot] = React.useState<string | undefined>();
  const [entries, setEntries] = React.useState<IFolderEntry[]>([]);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [failed, setFailed] = React.useState<boolean>(false);

  React.useEffect(() => {
    let cancelled: boolean = false;
    service.getLibraryRoot(parentOf(fileUrl))
      .then(r => { if (!cancelled) { setRoot(r); } })
      .catch(() => { /* navigation up stays disabled */ });
    return () => { cancelled = true; };
  }, [service, fileUrl]);

  React.useEffect(() => {
    let cancelled: boolean = false;
    setLoading(true);
    setFailed(false);
    service.getFolderEntries(folder)
      .then(e => { if (!cancelled) { setEntries(e); setLoading(false); } })
      .catch(() => { if (!cancelled) { setFailed(true); setLoading(false); } });
    return () => { cancelled = true; };
  }, [service, folder]);

  const visibleEntries: IFolderEntry[] = entries.filter(e => e.isFolder || e.serverRelativeUrl.toLowerCase() !== fileUrl.toLowerCase());
  const canGoUp: boolean = !!root && folder.toLowerCase() !== root.toLowerCase();
  const shownPath: string = root && folder.toLowerCase().startsWith(root.toLowerCase())
    ? folder.substring(root.lastIndexOf('/')) : folder;

  return (
    <div style={{ border: '1px solid rgba(128,128,128,0.4)', borderRadius: 4, padding: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <Button size="small" appearance="subtle" disabled={!canGoUp} aria-label={strings.PickerUpButton} title={strings.PickerUpButton}
          icon={<ArrowUpRegular />} onClick={() => setFolder(parentOf(folder))} />
        <Text size={200} style={{ overflowWrap: 'anywhere' }}>{shownPath}</Text>
      </div>
      <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {loading && <Spinner size="tiny" label={strings.Loading} />}
        {failed && <Text size={200}>{strings.PickerLoadFailed}</Text>}
        {!loading && !failed && visibleEntries.length === 0 && <Text size={200} italic>{strings.PickerEmpty}</Text>}
        {!loading && visibleEntries.map(e => (
          <Button key={e.serverRelativeUrl} size="small" appearance="subtle"
            style={{ justifyContent: 'flex-start', fontWeight: 'normal', textAlign: 'left' }}
            icon={e.isFolder ? <FolderRegular /> : <DocumentRegular />}
            onClick={() => (e.isFolder ? setFolder(e.serverRelativeUrl) : onPick(e.name, encodePath(e.serverRelativeUrl)))}>
            {e.name}
          </Button>
        ))}
      </div>
    </div>
  );
}
