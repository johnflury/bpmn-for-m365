import { spfi, SPFI, SPFx } from '@pnp/sp';
import '@pnp/sp/webs';
import '@pnp/sp/lists';
import '@pnp/sp/files';
import '@pnp/sp/folders';
import '@pnp/sp/items';
import '@pnp/sp/comments';
import type { BaseComponentContext } from '@microsoft/sp-component-base';
import * as strings from 'BpmnCommonStrings';

export interface ILibraryInfo {
  id: string;
  title: string;
}

export interface IBpmnFileContent {
  text: string;
  // Identifies the file version that was read; used to detect concurrent changes on save.
  etag: string;
}

export class BpmnConflictError extends Error {
  public constructor() {
    super('The file was changed by someone else.');
    this.name = 'BpmnConflictError';
  }
}

export interface IFolderEntry {
  name: string;
  serverRelativeUrl: string;
  isFolder: boolean;
}

export interface IBpmnFileInfo {
  serverRelativeUrl: string;
  name: string;
}

export interface IElementComment {
  id: string;
  elementId: string;
  text: string;
  authorName: string;
  createdDate: string;
}

// Element comments are stored as SharePoint's native file comments, tagged "[#<elementId>] text".
const COMMENT_TAG: RegExp = /^\[#([^\]\s]+)\]\s*([\s\S]*)$/;
const MAX_COMMENTS: number = 500;

const DOCUMENT_LIBRARY_TEMPLATE: number = 101;
const MAX_FILES: number = 500;

export class BpmnService {
  private readonly _sp: SPFI;
  // Language of the SharePoint UI (not the browser), e.g. "de-DE".
  public readonly locale: string | undefined;

  public constructor(context: BaseComponentContext) {
    this._sp = spfi().using(SPFx(context));
    this.locale = context.pageContext.cultureInfo.currentUICultureName || undefined;
  }

  public async getLibraries(): Promise<ILibraryInfo[]> {
    const lists: { Id: string; Title: string }[] = await this._sp.web.lists
      .filter(`BaseTemplate eq ${DOCUMENT_LIBRARY_TEMPLATE} and Hidden eq false`)
      .select('Id', 'Title')
      .orderBy('Title')();
    return lists.map(l => ({ id: l.Id, title: l.Title }));
  }

  public async getBpmnFiles(libraryId: string): Promise<IBpmnFileInfo[]> {
    const viewXml: string =
      '<View Scope="RecursiveAll"><Query><Where><Eq>' +
      '<FieldRef Name="File_x0020_Type"/><Value Type="Text">bpmn</Value>' +
      '</Eq></Where><OrderBy><FieldRef Name="FileLeafRef"/></OrderBy></Query>' +
      '<ViewFields><FieldRef Name="FileRef"/><FieldRef Name="FileLeafRef"/></ViewFields>' +
      `<RowLimit>${MAX_FILES}</RowLimit></View>`;

    const result: { Row: { FileRef: string; FileLeafRef: string }[] } =
      await this._sp.web.lists.getById(libraryId).renderListDataAsStream({ ViewXml: viewXml });

    return result.Row.map(r => ({ serverRelativeUrl: r.FileRef, name: r.FileLeafRef }));
  }

  // Lists the files directly inside a folder (no subfolders).
  public async getFolderFiles(folderServerRelativeUrl: string): Promise<IBpmnFileInfo[]> {
    const files: { Name: string; ServerRelativeUrl: string }[] = await this._sp.web
      .getFolderByServerRelativePath(folderServerRelativeUrl).files.select('Name', 'ServerRelativeUrl')();
    return files.map(f => ({ name: f.Name, serverRelativeUrl: f.ServerRelativeUrl }));
  }

  // Subfolders and files of a folder, for the document picker.
  public async getFolderEntries(folderServerRelativeUrl: string): Promise<IFolderEntry[]> {
    const folder = this._sp.web.getFolderByServerRelativePath(folderServerRelativeUrl);
    const [folders, files] = await Promise.all([
      folder.folders.select('Name', 'ServerRelativeUrl')() as Promise<{ Name: string; ServerRelativeUrl: string }[]>,
      folder.files.select('Name', 'ServerRelativeUrl')() as Promise<{ Name: string; ServerRelativeUrl: string }[]>
    ]);
    const byName: (a: IFolderEntry, b: IFolderEntry) => number = (a, b) => a.name.localeCompare(b.name);
    return [
      ...folders.filter(f => f.Name !== 'Forms').map(f => ({ name: f.Name, serverRelativeUrl: f.ServerRelativeUrl, isFolder: true })).sort(byName),
      ...files.map(f => ({ name: f.Name, serverRelativeUrl: f.ServerRelativeUrl, isFolder: false })).sort(byName)
    ];
  }

  // Root folder of the document library that contains the given folder; undefined if it cannot be determined.
  public async getLibraryRoot(folderServerRelativeUrl: string): Promise<string | undefined> {
    try {
      const item: { ParentList?: { RootFolder?: { ServerRelativeUrl?: string } } } = await this._sp.web
        .getFolderByServerRelativePath(folderServerRelativeUrl).listItemAllFields
        .select('ParentList/RootFolder/ServerRelativeUrl').expand('ParentList/RootFolder')();
      return item.ParentList?.RootFolder?.ServerRelativeUrl;
    } catch {
      return undefined;
    }
  }

  public getFileText(serverRelativeUrl: string): Promise<string> {
    return this._sp.web.getFileByServerRelativePath(serverRelativeUrl).getText();
  }

  public async getFile(serverRelativeUrl: string): Promise<IBpmnFileContent> {
    const file = this._sp.web.getFileByServerRelativePath(serverRelativeUrl);
    const [text, etag] = await Promise.all([file.getText(), this._getEtag(serverRelativeUrl)]);
    return { text, etag };
  }

  // Overwrites the file; throws BpmnConflictError if it changed since `expectedEtag` was read.
  // Returns the new ETag.
  public async saveFileText(serverRelativeUrl: string, content: string, expectedEtag?: string): Promise<string> {
    if (expectedEtag !== undefined) {
      const current: string = await this._getEtag(serverRelativeUrl);
      if (current !== expectedEtag) {
        throw new BpmnConflictError();
      }
    }
    await this._sp.web.getFileByServerRelativePath(serverRelativeUrl).setContent(content);
    return this._getEtag(serverRelativeUrl);
  }

  // Creates "<name> (<copy label> <timestamp>).<ext>" next to the original (.bpmn or .dmn); returns the new file name.
  public async saveCopy(serverRelativeUrl: string, content: string): Promise<string> {
    const slash: number = serverRelativeUrl.lastIndexOf('/');
    const folder: string = serverRelativeUrl.substring(0, slash);
    const fileName: string = serverRelativeUrl.substring(slash + 1);
    const ext: string = /\.dmn$/i.test(fileName) ? 'dmn' : 'bpmn';
    const name: string = fileName.replace(/\.(bpmn|dmn)$/i, '');
    const now: Date = new Date();
    const pad: (n: number) => string = n => String(n).padStart(2, '0');
    const stamp: string = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
      `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const copyName: string = `${name} (${strings.CopyFileLabel} ${stamp}).${ext}`;
    await this._sp.web.getFolderByServerRelativePath(folder).files.addUsingPath(copyName, content, { Overwrite: false });
    return copyName;
  }

  public async getElementComments(serverRelativeUrl: string): Promise<IElementComment[]> {
    const item = await this._sp.web.getFileByServerRelativePath(serverRelativeUrl).getItem();
    const all: { id: string; text: string; createdDate: string; author: { name: string } }[] =
      await item.comments.top(MAX_COMMENTS)();
    const result: IElementComment[] = [];
    all.forEach(c => {
      const m: RegExpExecArray | null = COMMENT_TAG.exec(c.text ?? '');
      if (m) {
        result.push({ id: String(c.id), elementId: m[1], text: m[2], authorName: c.author?.name ?? '', createdDate: c.createdDate });
      }
    });
    return result.sort((a, b) => a.createdDate.localeCompare(b.createdDate));
  }

  public async addElementComment(serverRelativeUrl: string, elementId: string, text: string): Promise<void> {
    const item = await this._sp.web.getFileByServerRelativePath(serverRelativeUrl).getItem();
    await item.comments.add({ text: `[#${elementId}] ${text}` });
  }

  public async deleteElementComment(serverRelativeUrl: string, commentId: string): Promise<void> {
    const item = await this._sp.web.getFileByServerRelativePath(serverRelativeUrl).getItem();
    await item.comments.getById(commentId).delete();
  }

  private async _getEtag(serverRelativeUrl: string): Promise<string> {
    const info: { ETag: string; TimeLastModified: string } = await this._sp.web
      .getFileByServerRelativePath(serverRelativeUrl)
      .select('ETag', 'TimeLastModified')();
    return `${info.ETag}|${info.TimeLastModified}`;
  }
}
