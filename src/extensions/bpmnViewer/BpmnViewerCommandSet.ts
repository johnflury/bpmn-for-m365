import {
  BaseListViewCommandSet,
  type Command,
  type IListViewCommandSetExecuteEventParameters,
  type ListViewStateChangedEventArgs
} from '@microsoft/sp-listview-extensibility';

import * as strings from 'BpmnViewerCommandSetStrings';

export interface IBpmnViewerCommandSetProperties {}

const BPMN_COMMAND_ID: string = 'OPEN_BPMN_VIEWER';
const DMN_COMMAND_ID: string = 'OPEN_DMN_VIEWER';

export default class BpmnViewerCommandSet extends BaseListViewCommandSet<IBpmnViewerCommandSetProperties> {

  public onInit(): Promise<void> {
    const bpmnCommand: Command = this.tryGetCommand(BPMN_COMMAND_ID);
    if (bpmnCommand) {
      bpmnCommand.title = strings.OpenInViewer;
      bpmnCommand.visible = false;
    }
    const dmnCommand: Command = this.tryGetCommand(DMN_COMMAND_ID);
    if (dmnCommand) {
      dmnCommand.title = strings.OpenDmnInViewer;
      dmnCommand.visible = false;
    }
    this.context.listView.listViewStateChangedEvent.add(this, this._onListViewStateChanged);
    return Promise.resolve();
  }

  public onExecute(event: IListViewCommandSetExecuteEventParameters): void {
    if (event.itemId !== BPMN_COMMAND_ID && event.itemId !== DMN_COMMAND_ID) {
      return;
    }

    const row = this.context.listView.selectedRows?.[0];
    const fileRef: string | undefined = row?.getValueByName('FileRef');
    if (!fileRef) {
      return;
    }
    const fileName: string = String(row?.getValueByName('FileLeafRef') || fileRef.split('/').pop() || '');

    // The dialog code (React, Fluent, bpmn-js) is loaded on first use only; the dialog also renders DMN files.
    import(/* webpackChunkName: 'bpmn-dialog' */ './openBpmnDialog')
      .then(({ openBpmnDialog }) => openBpmnDialog(this, this.context, { fileUrl: fileRef, fileName, mode: 'view' }))
      .catch((e: unknown) => {
        console.error('BPMN dialog could not be opened', e);
      });
  }

  private _onListViewStateChanged = (args: ListViewStateChangedEventArgs): void => {
    const rows = this.context.listView.selectedRows;
    const fileName: string = rows && rows.length === 1 ? String(rows[0].getValueByName('FileLeafRef') || '') : '';

    const bpmnCommand: Command = this.tryGetCommand(BPMN_COMMAND_ID);
    if (bpmnCommand) {
      bpmnCommand.visible = /\.bpmn$/i.test(fileName);
    }
    const dmnCommand: Command = this.tryGetCommand(DMN_COMMAND_ID);
    if (dmnCommand) {
      dmnCommand.visible = /\.dmn$/i.test(fileName);
    }

    this.raiseOnChange();
  };
}
