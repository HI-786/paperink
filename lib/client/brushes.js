// Each stroke is plain data, so undo and drafts simply redraw the list.
export const BRUSHES = [
  { id: "pencil", name: "Pencil" }, { id: "marker", name: "Marker" }, { id: "eraser", name: "Eraser" },
  { id: "water", name: "Watercolour", premium: true }, { id: "neon", name: "Neon", premium: true },
];
export const COLOURS = ["#17215c", "#2743e3", "#1fa4d8", "#14866d", "#6bbf3a", "#ffd21f", "#f58220", "#d8343f", "#f27fb2", "#8a4fd0", "#8a5a3c", "#8d95a6"];
function trace(c, pts, dx = 0, dy = 0) {
  c.beginPath();
  c.moveTo(pts[0][0] + dx, pts[0][1] + dy);
  if (pts.length === 1) c.lineTo(pts[0][0] + dx + 0.01, pts[0][1] + dy);
  for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0] + dx, pts[i][1] + dy, (pts[i][0] + pts[i + 1][0]) / 2 + dx, (pts[i][1] + pts[i + 1][1]) / 2 + dy);
  const l = pts[pts.length - 1];
  c.lineTo(l[0] + dx, l[1] + dy);
  c.stroke();
}
export function drawStroke(c, s) {
  c.save();
  c.lineCap = c.lineJoin = "round"; c.strokeStyle = s.brush === "eraser" ? "#fff" : s.colour; c.lineWidth = s.size;
  if (s.brush === "pencil") {
    c.globalAlpha = 0.5; c.lineWidth = Math.max(1, s.size * 0.45);
    trace(c, s.pts); trace(c, s.pts, s.size * 0.12, s.size * 0.1); trace(c, s.pts, -s.size * 0.1, s.size * 0.06);
  } else if (s.brush === "water") {
    c.globalAlpha = 0.1;
    for (let i = 0; i < 5; i++) { c.lineWidth = s.size * (1.2 + i * 0.35); trace(c, s.pts, Math.sin(i * 2.4) * s.size * 0.22, Math.cos(i * 3.1) * s.size * 0.22); }
  } else if (s.brush === "neon") {
    c.shadowColor = s.colour; c.shadowBlur = s.size * 1.8; trace(c, s.pts); trace(c, s.pts);
    c.shadowBlur = 0; c.strokeStyle = "#fff"; c.globalAlpha = 0.85; c.lineWidth = s.size * 0.35; trace(c, s.pts);
  } else trace(c, s.pts);
  c.restore();
}
