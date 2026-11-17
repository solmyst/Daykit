// Maps points measured on the displayed (rotated, top-left origin) page to PDF user space.
export function pageView(page, rotation = page.getRotation().angle) {
  const box = page.getCropBox(), r = ((Math.round(rotation) % 360) + 360) % 360, W = box.width, H = box.height, sideways = r % 180 !== 0;
  return { x0: box.x, y0: box.y, W, H, r, Wd: sideways ? H : W, Hd: sideways ? W : H };
}
export function toPage(v, dx, dy) {
  let x, y;
  if (v.r === 0) { x = dx; y = v.H - dy; }
  else if (v.r === 90) { x = dy; y = dx; }
  else if (v.r === 180) { x = v.W - dx; y = dy; }
  else { x = v.W - dy; y = v.H - dx; }
  return { x: v.x0 + x, y: v.y0 + y };
}
