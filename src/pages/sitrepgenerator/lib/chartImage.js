/*
  Draws one statistics pie as a picture for the SITREP: the Incident
  Statistics page's card (donut, total in the middle, legend) in its light
  mode, whatever the theme. It is drawn on a canvas so the preview, Word and
  PDF all carry the same image.
*/

export const CHART_WIDTH = 440;
export const CHART_HEIGHT = 236;
const SCALE = 3; // sharp when printed
const FONT = '"Segoe UI", system-ui, sans-serif';
const INK = '#212529';
const MUTED = '#6c757d';

function fitted(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/**
 * @param {string} title
 * @param {{total: number, noun: string, rows: object[]}} data  see breakdown()
 * @returns {string}  a PNG data: URL, CHART_WIDTH x CHART_HEIGHT in proportion
 */
export function drawChart(title, { total, noun, rows }) {
  const canvas = document.createElement('canvas');
  canvas.width = CHART_WIDTH * SCALE;
  canvas.height = CHART_HEIGHT * SCALE;
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = 'middle';

  // The card: white, a heading strip and the orange rule along the top.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CHART_WIDTH, CHART_HEIGHT);
  ctx.fillStyle = '#f8f8f8';
  ctx.fillRect(0, 0, CHART_WIDTH, 36);
  ctx.strokeStyle = '#d3d4d5';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, CHART_WIDTH - 1, CHART_HEIGHT - 1);
  ctx.fillStyle = '#d3d4d5';
  ctx.fillRect(0, 36, CHART_WIDTH, 1);
  ctx.fillStyle = '#f7941d';
  ctx.fillRect(0, 0, CHART_WIDTH, 3);
  ctx.fillStyle = INK;
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText(title, 14, 21);

  const x = 96;
  const y = 137;
  const outer = 84;
  const inner = 51;
  let from = -Math.PI / 2;
  const slices = total ? rows : [{ count: 1, color: '#e9ecef' }];
  slices.forEach((row) => {
    const to = from + (row.count / (total || 1)) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x, y, outer, from, to);
    ctx.arc(x, y, inner, to, from, true);
    ctx.closePath();
    ctx.fillStyle = row.color;
    ctx.fill();
    if (slices.length > 1) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    from = to;
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText(total.toLocaleString(), x, y - 7);
  ctx.fillStyle = MUTED;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(noun, x, y + 17);

  const step = 19;
  let line = y - ((rows.length - 1) * step) / 2;
  rows.forEach((row) => {
    ctx.beginPath();
    ctx.arc(204, line, 6, 0, Math.PI * 2);
    ctx.fillStyle = row.color;
    ctx.fill();
    ctx.font = `14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.fillText(fitted(ctx, row.name, 140), 216, line);
    ctx.textAlign = 'right';
    ctx.fillText(row.count.toLocaleString(), 388, line);
    ctx.fillStyle = MUTED;
    ctx.fillText(row.percent, CHART_WIDTH - 10, line);
    line += step;
  });
  if (!rows.length) {
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.font = `14px ${FONT}`;
    ctx.fillText('None', 204, y);
  }
  return canvas.toDataURL('image/png');
}
