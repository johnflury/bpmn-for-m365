interface IDiagramElement {
  id: string;
  type: string;
  parent?: unknown;
  labelTarget?: IDiagramElement;
  businessObject?: { name?: string };
}

interface IDiagramInstance {
  get: (name: string) => unknown;
}

export interface IElementSelection {
  id: string;
  label: string;
}

// Lets the host look up the display name of a diagram element (e.g. for the comments panel).
export type ElementLabelResolver = (elementId: string) => string | undefined;

// Props shared by the diagram components so the dialog can show element comments.
export interface IElementCommentsProps {
  // Number of comments per element id; elements with comments get a badge.
  commentCounts?: Map<string, number>;
  badgeTitle?: (count: number) => string;
  // Called when an element is clicked (undefined when the empty canvas is clicked).
  onSelectElement?: (selection: IElementSelection | undefined) => void;
  labelResolverRef?: { current: ElementLabelResolver | undefined };
}

const OVERLAY_TYPE: string = 'element-comments';

const CHAT_SVG: string = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path d="M10 2C5.58 2 2 5.13 2 9c0 1.95.9 3.7 2.35 4.97-.1 1.1-.6 2.1-1.35 2.78 1.8-.1 3.3-.7 4.4-1.55.8.2 1.65.3 2.6.3 4.42 0 8-3.13 8-7S14.42 2 10 2z"/></svg>';

function labelOf(element: IDiagramElement): string {
  return element.businessObject?.name?.replace(/\s+/g, ' ').trim() || element.type.replace(/^[a-z]+:/i, '');
}

/**
 * Adds a comment badge (with count) to every element that has comments and reports clicks on elements.
 * Works with bpmn-js and with the dmn-js DRD viewer. Returns a function that re-draws the badges.
 */
export function installElementComments(
  instance: IDiagramInstance,
  getCounts: () => Map<string, number>,
  getSelect: () => ((selection: IElementSelection | undefined) => void) | undefined,
  getBadgeTitle: (count: number) => string
): { refresh: () => void; getLabel: ElementLabelResolver } {
  const overlays = instance.get('overlays') as {
    add: (el: unknown, type: string, config: unknown) => void;
    remove: (filter: { type: string }) => void;
  };
  const registry = instance.get('elementRegistry') as { get: (id: string) => IDiagramElement | undefined };
  const eventBus = instance.get('eventBus') as { on: (events: string | string[], cb: (e: { element?: IDiagramElement; elements?: unknown[] }) => void) => void };

  const select: (element: IDiagramElement) => void = element => {
    // Labels stand for their element; the canvas root means "nothing selected".
    const target: IDiagramElement = element.labelTarget ?? element;
    getSelect()?.(target.parent ? { id: target.id, label: labelOf(target) } : undefined);
  };

  const refresh: () => void = () => {
    overlays.remove({ type: OVERLAY_TYPE });
    getCounts().forEach((count, id) => {
      const element: IDiagramElement | undefined = registry.get(id);
      if (!element || !element.parent) {
        return;
      }
      const button: HTMLButtonElement = document.createElement('button');
      button.type = 'button';
      button.title = getBadgeTitle(count);
      button.innerHTML = `${CHAT_SVG}<span>${count}</span>`;
      button.style.cssText = 'display:flex;align-items:center;gap:2px;padding:1px 5px;border:1px solid #fff;' +
        'border-radius:10px;background:#0f6cbd;color:#fff;font-size:11px;line-height:14px;cursor:pointer;';
      button.addEventListener('click', (e: MouseEvent) => {
        e.stopPropagation();
        select(element);
      });
      overlays.add(element, OVERLAY_TYPE, { position: { top: -12, right: -12 }, html: button });
    });
  };

  eventBus.on('element.click', e => { if (e.element) { select(e.element); } });
  eventBus.on(['import.render.complete', 'import.done'], refresh);
  eventBus.on('elements.changed', refresh);

  return {
    refresh,
    getLabel: id => {
      const element: IDiagramElement | undefined = registry.get(id);
      return element ? labelOf(element) : undefined;
    }
  };
}
