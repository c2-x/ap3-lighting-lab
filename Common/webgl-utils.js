export function setupWebGL(canvas, options = {}) {
  const gl = canvas.getContext('webgl2', {
    antialias: true, alpha: false, depth: true,
    premultipliedAlpha: false, preserveDrawingBuffer: true,
    ...options
  });
  if (!gl) throw new Error('当前浏览器未提供 WebGL 2.0。请使用较新的 Edge、Chrome 或 Firefox。');
  return gl;
}

export function resizeCanvasToDisplaySize(canvas, maxPixelRatio = 2) {
  const ratio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  const changed = canvas.width !== width || canvas.height !== height;
  if (changed) { canvas.width = width; canvas.height = height; }
  return changed;
}

export const requestAnimFrame = (callback) => requestAnimationFrame(callback);
