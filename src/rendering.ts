export type RenderBackend = "webgpu" | "wgpu-webgl" | "webgl" | "canvas";

export function validRenderScale(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

// Flash scales showAll/exactFit/noBorder along with the canvas. For noScale,
// compensate around the alignment point of petContainer.swf's 500 × 375 stage.
export function stagePlacement(options: {
  scale: string;
  salign: string;
  renderScale: number;
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
}) {
  const { offsetX, offsetY, scaleX, scaleY } = options;
  const ratio = validRenderScale(options.renderScale);
  if (ratio === 1 || options.scale?.toLowerCase() !== "noscale") {
    return { offsetX, offsetY, scaleX, scaleY };
  }

  const align = options.salign?.toUpperCase() ?? "";
  const x = align.includes("L") ? 0 : align.includes("R") ? 500 : 250;
  const y = align.includes("T") ? 0 : align.includes("B") ? 375 : 187.5;
  return {
    offsetX: x + (offsetX - x) * ratio,
    offsetY: y + (offsetY - y) * ratio,
    scaleX: scaleX * ratio,
    scaleY: scaleY * ratio,
  };
}
