const MARGIN: number = 24;

function sizeOf(svg: SVGSVGElement): { width: number; height: number } {
  const box: DOMRect | undefined = svg.viewBox?.baseVal?.width ? (svg.viewBox.baseVal as unknown as DOMRect) : undefined;
  const width: number = parseFloat(svg.getAttribute('width') ?? '') || box?.width || 800;
  const height: number = parseFloat(svg.getAttribute('height') ?? '') || box?.height || 600;
  return { width, height };
}

/**
 * Converts the SVG produced by saveSVG() to a one-page vector PDF and downloads it locally.
 * jsPDF and svg2pdf.js are loaded on demand so they do not add to the initial download.
 */
export async function exportSvgAsPdf(svgSource: string, fileName: string): Promise<void> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([
    import(/* webpackChunkName: 'pdf-export' */ 'jspdf'),
    import(/* webpackChunkName: 'pdf-export' */ 'svg2pdf.js')
  ]);

  const parsed: Document = new DOMParser().parseFromString(svgSource, 'image/svg+xml');
  const svg: SVGSVGElement = document.importNode(parsed.documentElement, true) as unknown as SVGSVGElement;
  const { width, height } = sizeOf(svg);

  // svg2pdf reads computed styles, so the SVG has to be in the document while converting.
  const host: HTMLDivElement = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;';
  host.appendChild(svg);
  document.body.appendChild(host);

  try {
    const pdf = new jsPDF({
      orientation: width >= height ? 'landscape' : 'portrait',
      unit: 'pt',
      format: [width + 2 * MARGIN, height + 2 * MARGIN]
    });
    await svg2pdf(svg, pdf, { x: MARGIN, y: MARGIN, width, height });
    pdf.save(fileName.replace(/\.(bpmn|dmn|xml)$/i, '') + '.pdf');
  } finally {
    host.remove();
  }
}
