interface IFitCanvas {
  zoom: (v?: number | string, center?: string) => number;
  viewbox: () => { inner: { width: number; height: number }; outer: { width: number; height: number } };
}

const PADDING = 10;

/**
 * Fits the diagram to the viewport, centred, with a small margin. diagram-js' plain
 * 'fit-viewport' pins the diagram to the top-left corner, so shapes touch those edges.
 */
export function fitViewport(canvas: IFitCanvas): void {
  canvas.zoom('fit-viewport', 'auto');
  const { inner, outer } = canvas.viewbox();
  const scale: number = canvas.zoom();
  const factor: number = Math.min(
    (outer.width - 2 * PADDING) / (inner.width * scale),
    (outer.height - 2 * PADDING) / (inner.height * scale)
  );
  if (factor > 0 && factor < 1) {
    canvas.zoom(scale * factor, 'auto');
  }
}
