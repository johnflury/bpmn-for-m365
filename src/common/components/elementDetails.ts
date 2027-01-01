import * as strings from 'BpmnCommonStrings';
import { createLinksAdapter } from './elementLinks';
import type { ILinksAdapter } from './elementLinks';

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
  // Gives the host access to the element links stored in the diagram.
  linksHandleRef?: { current: ILinksAdapter | undefined };
  linkBadgeTitle?: (count: number) => string;
  // Called when the links in the diagram changed (loaded, edited, undone).
  onLinksChanged?: () => void;
}

const OVERLAY_TYPE: string = 'element-comments';
const LINK_OVERLAY_TYPE: string = 'element-links';

const LINK_SVG: string = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path d="M8.5 5H7a5 5 0 0 0 0 10h1.5a.75.75 0 0 0 0-1.5H7a3.5 3.5 0 1 1 0-7h1.5a.75.75 0 0 0 0-1.5zM11.5 5H13a5 5 0 0 1 0 10h-1.5a.75.75 0 0 1 0-1.5H13a3.5 3.5 0 1 0 0-7h-1.5a.75.75 0 0 1 0-1.5zM7 10.75h6a.75.75 0 0 0 0-1.5H7a.75.75 0 0 0 0 1.5z"/></svg>';

const CHAT_SVG: string = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path d="M10 2C5.58 2 2 5.13 2 9c0 1.95.9 3.7 2.35 4.97-.1 1.1-.6 2.1-1.35 2.78 1.8-.1 3.3-.7 4.4-1.55.8.2 1.65.3 2.6.3 4.42 0 8-3.13 8-7S14.42 2 10 2z"/></svg>';

// "Business rule task", or the camel-case type name split into words when no translation exists.
function typeLabelOf(element: IDiagramElement): string {
  const key: string = element.type.replace(/^[a-z]+:/i, '');
  const translated: string | undefined = (strings as unknown as Record<string, string | undefined>)[`ElementType_${key}`];
  if (translated) {
    return translated;
  }
  const words: string = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// Type and name, e.g. Exclusive gateway "Application complete?"; just the type for unnamed elements.
function labelOf(element: IDiagramElement): string {
  const type: string = typeLabelOf(element);
  const name: string = element.businessObject?.name?.replace(/\s+/g, ' ').trim() ?? '';
  return name ? (strings.ElementWithName ?? '{0} "{1}"').replace('{0}', type).replace('{1}', () => name) : type;
}

/**
 * Adds badges (with counts) for comments and links to elements, and reports clicks on elements.
 * Works with bpmn-js and with the dmn-js DRD viewer. Returns a function that re-draws the badges.
 */
export function installElementDetails(
  instance: IDiagramInstance,
  flavour: 'bpmn' | 'dmn',
  options: {
    getCommentCounts: () => Map<string, number>;
    getSelect: () => ((selection: IElementSelection | undefined) => void) | undefined;
    getCommentBadgeTitle: () => ((count: number) => string) | undefined;
    getLinkBadgeTitle: () => ((count: number) => string) | undefined;
    getOnLinksChanged: () => (() => void) | undefined;
  }
): { refresh: () => void; getLabel: ElementLabelResolver; links: ILinksAdapter } {
  const overlays = instance.get('overlays') as {
    add: (el: unknown, type: string, config: unknown) => void;
    remove: (filter: { type: string }) => void;
  };
  const registry = instance.get('elementRegistry') as { get: (id: string) => IDiagramElement | undefined };
  const eventBus = instance.get('eventBus') as { on: (events: string | string[], cb: (e: { element?: IDiagramElement; elements?: unknown[] }) => void) => void };
  const links: ILinksAdapter = createLinksAdapter(instance, flavour);

  const select: (element: IDiagramElement) => void = element => {
    // Labels stand for their element; the canvas root means "nothing selected".
    const target: IDiagramElement = element.labelTarget ?? element;
    options.getSelect()?.(target.parent ? { id: target.id, label: labelOf(target) } : undefined);
  };

  const addBadges: (counts: Map<string, number>, type: string, icon: string, color: string,
    position: Record<string, number>, getTitle: ((n: number) => string) | undefined) => void =
    (counts, type, icon, color, position, getTitle) => {
      overlays.remove({ type });
      counts.forEach((count, id) => {
        const element: IDiagramElement | undefined = registry.get(id);
        if (!element || !element.parent) {
          return;
        }
        const button: HTMLButtonElement = document.createElement('button');
        button.type = 'button';
        button.title = getTitle?.(count) ?? String(count);
        button.innerHTML = `${icon}<span>${count}</span>`;
        button.style.cssText = 'display:flex;align-items:center;gap:2px;padding:1px 5px;border:1px solid #fff;' +
          `border-radius:10px;background:${color};color:#fff;font-size:11px;line-height:14px;cursor:pointer;`;
        button.addEventListener('click', (e: MouseEvent) => {
          e.stopPropagation();
          select(element);
        });
        overlays.add(element, type, { position, html: button });
      });
    };

  let lastLinksSignature: string = '';
  const refresh: () => void = () => {
    addBadges(options.getCommentCounts(), OVERLAY_TYPE, CHAT_SVG, '#0f6cbd', { top: -12, right: -12 }, options.getCommentBadgeTitle());
    const linkCounts: Map<string, number> = links.getCounts();
    addBadges(linkCounts, LINK_OVERLAY_TYPE, LINK_SVG, '#4f6bed', { top: -12, left: -12 }, options.getLinkBadgeTitle());
    // Only notify the host when the links really changed, so it does not re-render on every drag.
    const signature: string = JSON.stringify(Array.from(linkCounts.keys()).map(id => [id, links.getLinks(id)]));
    if (signature !== lastLinksSignature) {
      lastLinksSignature = signature;
      options.getOnLinksChanged()?.();
    }
  };

  eventBus.on('element.click', e => { if (e.element) { select(e.element); } });
  eventBus.on(['import.render.complete', 'import.done'], refresh);
  eventBus.on('elements.changed', refresh);

  return {
    refresh,
    links,
    getLabel: id => {
      const element: IDiagramElement | undefined = registry.get(id);
      return element ? labelOf(element) : undefined;
    }
  };
}
