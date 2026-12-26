export interface ICalledFile {
  url: string;
  name: string;
}

export type CalledFileResolver = (activityName: string) => ICalledFile | undefined;

interface IDiagramElement {
  type: string;
  businessObject?: { name?: string };
}

interface IBpmnInstance {
  get: (name: string) => unknown;
}

// Same icon and CSS class as bpmn-js' sub-process drill-down button.
const ARROW_DOWN_SVG: string = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M4.81801948,3.50735931 L10.4996894,9.1896894 L10.5,4 L12,4 L12,12 L4,12 L4,10.5 L9.6896894,10.4996894 L3.75735931,4.56801948 C3.46446609,4.27512627 3.46446609,3.80025253 3.75735931,3.50735931 C4.05025253,3.21446609 4.52512627,3.21446609 4.81801948,3.50735931 Z"/></svg>';

// Applied to both activity and file names: ignores case, hyphens (also at manual line breaks
// such as "Pauschal-zahlung") and treats whitespace like underscores.
export function normalizeProcessName(name: string): string {
  return name.normalize('NFC')
    .replace(/\u00AD/g, '')
    .replace(/-\s+/g, '')
    .replace(/-/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .toLowerCase();
}

/**
 * Adds a drill-down style button to every element of the given type (call activity by default,
 * business rule task for decisions) whose name matches a file.
 * Returns a function that refreshes the buttons (e.g. after the resolver changed).
 */
export function installCallActivityLinks(
  instance: IBpmnInstance,
  getResolver: () => CalledFileResolver | undefined,
  getOpen: () => ((file: ICalledFile) => void) | undefined,
  getTitle: (name: string) => string,
  elementType: string = 'bpmn:CallActivity'
): () => void {
  const OVERLAY_TYPE: string = `link:${elementType}`;
  const overlays = instance.get('overlays') as {
    add: (el: unknown, type: string, config: unknown) => void;
    remove: (filter: { type: string }) => void;
  };
  const registry = instance.get('elementRegistry') as { filter: (fn: (e: IDiagramElement) => boolean) => IDiagramElement[] };
  const eventBus = instance.get('eventBus') as { on: (events: string | string[], cb: (e: { elements?: IDiagramElement[] }) => void) => void };

  const refresh: () => void = () => {
    overlays.remove({ type: OVERLAY_TYPE });
    const resolve: CalledFileResolver | undefined = getResolver();
    if (!resolve) {
      return;
    }
    registry.filter(e => e.type === elementType).forEach(element => {
      const name: string | undefined = element.businessObject?.name;
      const target: ICalledFile | undefined = name ? resolve(name) : undefined;
      if (!target) {
        return;
      }
      const button: HTMLButtonElement = document.createElement('button');
      button.type = 'button';
      button.className = 'bjs-drilldown';
      button.innerHTML = ARROW_DOWN_SVG;
      button.title = getTitle(target.name);
      button.addEventListener('click', (e: MouseEvent) => {
        e.stopPropagation();
        getOpen()?.(target);
      });
      overlays.add(element, OVERLAY_TYPE, { position: { bottom: -7, right: -8 }, html: button });
    });
  };

  eventBus.on('import.render.complete', refresh);
  eventBus.on('elements.changed', e => {
    if (e.elements?.some(el => el.type === elementType)) {
      refresh();
    }
  });
  return refresh;
}
