  // 校準值用 canvas 未縮放 CSS px，輸出為視窗 CSS px，不乘 DPR。
  function bodyPoint(r, canvas, layout, cfg, viewport) {
    if (!(r.width > 0 && r.height > 0 && layout.width > 0 && layout.height > 0)) return null;
    const x = r.left + r.width / 2 + (cfg.aimXOff ?? 0) * canvas.width / layout.width;
    const y = r.bottom + (cfg.aimYOff ?? 40) * canvas.height / layout.height;
    const onScreen = x >= Math.max(0, canvas.left) && x < Math.min(viewport.width, canvas.right) &&
                     y >= Math.max(0, canvas.top) && y < Math.min(viewport.height, canvas.bottom);
    return { x, y, onScreen };
  }

  // 固定定位參考框為 100×100；支援平移和正向軸對齊縮放。
  function ringPosition(point, frameRect) {
    if (!(frameRect.width > 0 && frameRect.height > 0)) return null;
    return { x: (point.x - frameRect.left) * 100 / frameRect.width,
             y: (point.y - frameRect.top) * 100 / frameRect.height };
  }

export { bodyPoint, ringPosition };
