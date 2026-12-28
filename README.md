# bpmn-for-m365

## Summary

A SharePoint Framework (SPFx) **ListView Command Set** that shows and edits BPMN 2.0 diagrams stored in SharePoint document libraries, using [bpmn-js](https://github.com/bpmn-io/bpmn-js).

Select a `.bpmn` file in a library and click **Show BPMN diagram**. The diagram opens in a large modal dialog:

- **View mode** (default): read-only viewer with pan and zoom.
- **Edit mode**: click **Edit** to switch to the bpmn-js modeler; **Save** writes the file back and returns to the viewer.
- **Zoom**: `−`, *fit* and `+` buttons in the dialog header (Ctrl/Cmd + mouse wheel and drag-to-pan also work).
- **Safety**: ETag conflict detection on save (offers *Save as copy* or *Reload*) and a confirmation before discarding unsaved changes.
- **Theme aware**: follows the SharePoint site theme.

### How to open a file

Clicking a `.bpmn` or `.dmn` file in SharePoint shows "Can't preview this file", because SharePoint has no built-in preview for these types. Instead:

1. Select the file in the library or document set.
2. Click **Show BPMN diagram** (or **Show DMN decision** for `.dmn`) in the command bar, or in the file's **…** menu.

### Live validation (BPMN editor)

In edit mode the BPMN editor checks the diagram against the bpmnlint *recommended* rules using [bpmn-js-bpmnlint](https://github.com/bpmn-io/bpmn-js-bpmnlint) (MIT). The **Live validation** checkbox in the dialog header is on by default; unchecking it stops background linting completely (not only the indicators), which helps with very large diagrams. The setting is not persisted between sessions.

### Call activity links

A BPMN call activity whose name matches a `.bpmn` file in the same folder (case-insensitive, hyphens ignored, spaces equal underscores: "Antrag prüfen" matches `Antrag_prüfen.bpmn`) gets the same drill-down button as a sub-process. It opens that process in the dialog; a *Back* button returns to the previous one. Unsaved edits trigger the usual discard confirmation. No button is shown if no matching file exists.

### Business rule task links

A BPMN business rule task whose name matches a `.dmn` file in the same folder (same matching rules as call activities) gets the same drill-down button. It opens the decision (DRD, decision table, ...) in the same dialog; *Back* returns to the process, and unsaved edits trigger the usual discard confirmation. No button is shown if no matching `.dmn` file exists. dmn-js is only loaded when such a link is opened.

### Element comments

Click an element (task, event, gateway, flow, DMN decision, input data) and use **Comments** in the dialog header to leave a note on that element, in view and edit mode. Elements with comments show a small badge with the count. Comments are stored as SharePoint's own file comments with a tag such as `[#Activity_0abc123] text`, so they appear in SharePoint's comment pane too, keep their author and date, and need no extra list, permission or hosting. They are not part of the diagram file and are not copied to new versions. Anyone who may comment on the file can add comments; deleting follows SharePoint's own rules.

### Element links

Links to files that no longer exist on this tenant (HTTP 404) are marked with an orange warning symbol in the panel; external websites cannot be checked.

Links to `.bpmn` or `.dmn` files in this tenant open inside the dialog (with a back button) instead of a new tab.

Any element (BPMN elements and DMN DRD elements) can carry links to websites, web applications or documents. Select an element and open **Links & comments**. In edit mode you can add a link by entering an address (`https://…` or a SharePoint path like `/sites/…`) or by browsing the document library with the document picker (the chosen file's SharePoint path is filled into the address field), and remove links again. Everyone who can open the diagram sees the links; elements with links show a link badge. Links are stored in the file itself (as `extensionElements` with a custom `bf:` namespace), so they are saved with the normal Save button and travel with the process version. Other tools ignore them.

### DMN support

The same ListView Command Set also provides **Show DMN decision**, shown for `.dmn` files, which does the same for decisions using [dmn-js](https://github.com/bpmn-io/dmn-js). It supports Decision Requirements Diagrams (DRD), decision tables, literal expressions and boxed expressions, switchable with the standard dmn-js navigation. Viewing, editing, *Save*, ETag conflict handling and *Save as copy* behave as for BPMN; the zoom buttons apply to the DRD view only. BPMN and DMN files remain separate documents; a business rule task links to a decision by name only (see above). Both commands belong to one extension and one dialog. The dmn-js canvas always renders light, also in dark site themes.

Technologies: SPFx 1.24.1 (Heft), React 18.3.1, Fluent UI v9, PnPjs, bpmn-js. The dialog code is lazy-loaded, so it does not affect library page load.

## Used SharePoint Framework Version

![version](https://img.shields.io/badge/version-1.24.1-green.svg)

## Applies to

- [SharePoint Framework](https://aka.ms/spfx)
- [Microsoft 365 tenant](https://docs.microsoft.com/sharepoint/dev/spfx/set-up-your-developer-tenant)

> Get your own free development tenant by subscribing to [Microsoft 365 developer program](http://aka.ms/o365devprogram)

## Prerequisites

- Node.js 26 LTS
- A SharePoint Online tenant with a document library containing `.bpmn` files
- Edit permission on a file to save changes

## Solution

| Area | Path |
| ---- | ---- |
| BPMN command set | `src/extensions/bpmnViewer/` |
| BPMN dialog, viewer, modeler | `src/common/components/Bpmn*.tsx` |
| DMN viewer/editor | `src/common/components/DmnDiagram.tsx` |
| PnPjs file access | `src/common/services/BpmnService.ts` |

## Minimal Path to Awesome

- Clone this repository
- `npm install`
- `npm run build` (produces `sharepoint/solution/bpmn-for-m-365.sppkg`)
- Upload the `.sppkg` to the tenant or site App Catalog and add the app to your site

### Test locally

1. Set `pageUrl` in `config/serve.json` to a document library view on your tenant
   (e.g. `https://YOUR-TENANT.sharepoint.com/sites/YOUR-SITE/YOUR-LIBRARY/Forms/AllItems.aspx`).
2. Run `npm start` and open the library with:

   ```text
   ?loadSPFX=true&debugManifestsFile=https://localhost:4321/temp/build/manifests.js&customActions={"658fdb91-24e1-4003-b1fa-6b8e52159c94":{"location":"ClientSideExtension.ListViewCommandSet","properties":{}}}
   ```

3. Select a `.bpmn` file and use **Show BPMN diagram** in the command bar. Use **Show DMN decision** on a `.dmn` file.

## Notes

- Uses Fluent's `IdPrefixProvider` to avoid ID collisions with SharePoint's own Fluent provider.
- bpmn-js CSS is bundled; the icon fonts are inlined in `bpmn-font.css` and `dmn-font.css`.

## Disclaimer

**THIS CODE IS PROVIDED _AS IS_ WITHOUT WARRANTY OF ANY KIND, EITHER EXPRESS OR IMPLIED, INCLUDING ANY IMPLIED WARRANTIES OF FITNESS FOR A PARTICULAR PURPOSE, MERCHANTABILITY, OR NON-INFRINGEMENT.**

## License

Released under the [MIT License](LICENSE).

This solution uses [bpmn-js](https://github.com/bpmn-io/bpmn-js) and [dmn-js](https://github.com/bpmn-io/dmn-js) by Camunda Services GmbH / bpmn.io. Its license requires that the bpmn.io watermark shown in rendered diagrams is not removed, changed, or obscured. The live validation uses [bpmn-js-bpmnlint](https://github.com/bpmn-io/bpmn-js-bpmnlint) and [bpmnlint](https://github.com/bpmn-io/bpmnlint) (both MIT, bpmn.io). SharePoint Framework (`@microsoft/sp-*`) packages are covered by the [SPFx license](https://aka.ms/spfx/license).

## References

- [bpmn-js](https://github.com/bpmn-io/bpmn-js)
- [dmn-js](https://github.com/bpmn-io/dmn-js)
- [bpmn-js-bpmnlint](https://github.com/bpmn-io/bpmn-js-bpmnlint) / [bpmnlint](https://github.com/bpmn-io/bpmnlint)
- [PnPjs](https://pnp.github.io/pnpjs/)
- [Getting started with SharePoint Framework](https://learn.microsoft.com/sharepoint/dev/spfx/set-up-your-development-environment)
