import { LINKS_PREFIX } from './linksModdle';

export interface IElementLink {
  title: string;
  href: string;
}

// Reads and writes the links of diagram elements (stored in <extensionElements>).
export interface ILinksAdapter {
  getLinks: (elementId: string) => IElementLink[];
  setLinks: (elementId: string, links: IElementLink[]) => void;
  getCounts: () => Map<string, number>;
}

interface IModdleElement {
  $type: string;
  $parent?: unknown;
  values?: IModdleElement[];
  title?: string;
  href?: string;
}

interface IDiagramElement {
  id: string;
  parent?: unknown;
  labelTarget?: unknown;
  businessObject?: { extensionElements?: IModdleElement };
}

interface IDiagramInstance {
  get: (name: string) => unknown;
}

const LINKS_TYPE: string = `${LINKS_PREFIX}:Links`;
const LINK_TYPE: string = `${LINKS_PREFIX}:Link`;

const OFFICE_FILE: RegExp = /\.(docx?|xlsx?|pptx?|vsdx?)$/i;

// Accepts http(s) URLs and server-relative SharePoint paths; "www.x.com" is completed to https.
// Anything else (javascript:, data:, protocol-relative //host ...) is rejected.
export function normalizeHref(input: string): string | undefined {
  const value: string = input.trim();
  if (!value) {
    return undefined;
  }
  if (/^https?:\/\/\S+$/i.test(value)) {
    return value;
  }
  // SharePoint paths often contain spaces ("Shared Documents"); store them URL-encoded.
  if (/^\/(?!\/)[^\n\r\t]*$/.test(value)) {
    return value.replace(/ /g, '%20');
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) {
    return undefined;
  }
  return /^[^\s/]+\.[^\s/]+(\/\S*)?$/.test(value) ? `https://${value}` : undefined;
}

// Office documents opened from a relative path would download; ?web=1 opens them in the browser.
export function toOpenUrl(href: string): string {
  const safe: string | undefined = normalizeHref(href);
  if (!safe) {
    return '#';
  }
  return safe.startsWith('/') && OFFICE_FILE.test(safe.split('?')[0]) && !safe.includes('?') ? `${safe}?web=1` : safe;
}

export function createLinksAdapter(instance: IDiagramInstance, prefix: 'bpmn' | 'dmn'): ILinksAdapter {
  const registry = instance.get('elementRegistry') as {
    get: (id: string) => IDiagramElement | undefined;
    getAll: () => IDiagramElement[];
  };
  const moddle = instance.get('moddle') as { create: (type: string, attrs?: Record<string, unknown>) => IModdleElement };

  const findLinks: (element: IDiagramElement | undefined) => IModdleElement | undefined = element =>
    element?.businessObject?.extensionElements?.values?.find(v => v.$type === LINKS_TYPE);

  const getLinks: (id: string) => IElementLink[] = id =>
    (findLinks(registry.get(id))?.values ?? []).map(l => ({ title: l.title ?? '', href: l.href ?? '' }));

  return {
    getLinks,
    getCounts: () => {
      const counts: Map<string, number> = new Map();
      registry.getAll().forEach(e => {
        const n: number = findLinks(e)?.values?.length ?? 0;
        if (e.parent && !e.labelTarget && n > 0) {
          counts.set(e.id, n);
        }
      });
      return counts;
    },
    setLinks: (id, links) => {
      const element: IDiagramElement | undefined = registry.get(id);
      const businessObject = element?.businessObject as { $parent?: unknown; extensionElements?: IModdleElement } | undefined;
      if (!element || !businessObject) {
        return;
      }
      const others: IModdleElement[] = (businessObject.extensionElements?.values ?? []).filter(v => v.$type !== LINKS_TYPE);
      const values: IModdleElement[] = [...others];
      if (links.length > 0) {
        const container: IModdleElement = moddle.create(LINKS_TYPE);
        container.values = links.map(l => {
          const link: IModdleElement = moddle.create(LINK_TYPE, { title: l.title, href: l.href });
          link.$parent = container;
          return link;
        });
        values.push(container);
      }
      let extension: IModdleElement | undefined;
      if (values.length > 0) {
        extension = moddle.create(`${prefix}:ExtensionElements`);
        extension.values = values;
        extension.$parent = businessObject;
        values.forEach(v => { v.$parent = extension; });
      }
      const modeling = instance.get('modeling') as { updateProperties: (el: unknown, props: Record<string, unknown>) => void };
      modeling.updateProperties(element, { extensionElements: extension });
    }
  };
}

// Links to .bpmn/.dmn files on this tenant are opened in the dialog instead of a new tab (the browser cannot show them).
export function asDiagramFile(href: string): { url: string; name: string } | undefined {
  try {
    const parsed: URL = new URL(href, window.location.origin);
    if (parsed.origin !== window.location.origin || !/\.(bpmn|dmn)$/i.test(parsed.pathname)) {
      return undefined;
    }
    const url: string = decodeURIComponent(parsed.pathname);
    return { url, name: url.substring(url.lastIndexOf('/') + 1) };
  } catch {
    return undefined;
  }
}

// Resolves true when a same-tenant link answers 404/410. External sites cannot be checked from the browser (CORS).
export async function isLinkBroken(href: string): Promise<boolean> {
  try {
    const parsed: URL = new URL(href, window.location.origin);
    if (parsed.origin !== window.location.origin) {
      return false;
    }
    const response: Response = await fetch(parsed.toString(), { method: 'HEAD', credentials: 'same-origin' });
    return response.status === 404 || response.status === 410;
  } catch {
    return false;
  }
}
