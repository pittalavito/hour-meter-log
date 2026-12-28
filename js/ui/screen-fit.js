// In "Desktop site" mode a phone browser ignores the viewport tag, lays the page
// out about 980px wide and shrinks it. Zooming by the same factor undoes that.

const MAX_PHONE_SIDE = 600;
const MIN_FACTOR = 1.2; // smaller differences are scrollbars or rounding

/** How much to enlarge the page: 1 when it is already as wide as the phone. */
export function zoomFactor({ pageWidth, screenWidth, screenHeight, isLandscape }) {
  const shortSide = Math.min(screenWidth, screenHeight);
  if (shortSide > MAX_PHONE_SIDE) return 1;
  // iPhones report the portrait size even when they are held sideways.
  const deviceWidth = isLandscape ? Math.max(screenWidth, screenHeight) : shortSide;
  const factor = pageWidth / deviceWidth;
  return factor >= MIN_FACTOR ? factor : 1;
}

function fit() {
  const root = document.documentElement;
  root.style.zoom = '';
  const factor = zoomFactor({
    pageWidth: root.clientWidth,
    screenWidth: screen.width,
    screenHeight: screen.height,
    isLandscape: innerWidth > innerHeight,
  });
  root.style.zoom = factor === 1 ? '' : factor;
  root.style.setProperty('--zoom', factor);
}

export function fitToPhone() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const currentWidths = () => `${innerWidth}/${screen.width}`;
  let fittedWidths = currentWidths();
  fit();
  addEventListener('resize', () => {
    if (currentWidths() === fittedWidths) return; // only the height changed: it is the keyboard
    fittedWidths = currentWidths();
    fit();
  });
}
