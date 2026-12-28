<script>
// Android returns from background, system dialogs and ads with the bars visible on some ROMs.
// #ifdef APP-PLUS
function restoreLandscape() {
  if (typeof plus === 'undefined' || plus.os.name !== 'Android') return
  try {
    plus.screen.lockOrientation('landscape')
    plus.navigator.setFullscreen(true)
    if (typeof plus.navigator.hideSystemNavigation === 'function') {
      plus.navigator.hideSystemNavigation()
    }
  } catch (err) {
    console.warn('[ExtremeRush] 沉浸式横屏不可用', err)
  }
}
// #endif
export default {
  onLaunch() {
    console.log('[ExtremeRush] App launch')
  },
  onShow() {
    // #ifdef APP-PLUS
    restoreLandscape()
    // #endif
    console.log('[ExtremeRush] App show')
  },
  onHide() {
    console.log('[ExtremeRush] App hide')
  }
}
</script>

<style>
/* Same offline faces as the race and showroom. See static/er008/type/OFL-*.txt. */
@font-face { font-family: ERHeading; font-weight: 900; font-display: swap; src: url("/static/er008/type/er-heading.woff2") format("woff2"); }
@font-face { font-family: ERDigits; font-style: italic; font-weight: 800; font-display: swap; src: url("/static/er008/type/barlow-condensed-800i.woff2") format("woff2"); }
page {
  background-color: #05070b;
  color: #eef4ff;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
}

view,
text,
button,
image {
  box-sizing: border-box;
}

button::after {
  border: none;
}
.er-screen {
  --accent: #ff5426;
  --muted: #c3cbd6;
  --edge-l: max(4.15vw, calc(env(safe-area-inset-left, 0px) + 14px));
  --edge-r: max(4.15vw, calc(env(safe-area-inset-right, 0px) + 14px));
  --edge-t: max(3.8vh, calc(env(safe-area-inset-top, 0px) + 4px));
  --edge-b: max(5.4vh, calc(env(safe-area-inset-bottom, 0px) + 6px));
  --nav-h: clamp(42px, 5.5vh, 70px);
  --heading: ERHeading, "Microsoft YaHei", sans-serif;
  --figure: ERDigits, Impact, sans-serif;
  --small: clamp(11px, 1.68vh, 18px);
  --label: clamp(13px, 2.14vh, 24px);
  position: relative;
  width: 100%;
  height: 100vh;
  overflow: hidden;
  background: #080e18;
  color: #f8f8fa;
  -webkit-tap-highlight-color: transparent;
}
.er-bar {
  position: absolute;
  display: flex;
  align-items: center;
  top: var(--edge-t);
  left: var(--edge-l);
  right: var(--edge-r);
  height: var(--nav-h);
  z-index: 2;
}
.er-back {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: -.6vw;
  margin-right: 1.55vw;
  width: max(42px, 3.46vw);
  height: 100%;
  cursor: pointer;
  font-size: clamp(17px, 3vh, 40px);
}
.er-back::before {
  content: "";
  width: .63em;
  height: .63em;
  border-left: .1em solid;
  border-bottom: .1em solid;
  transform: translateX(.4em) rotate(45deg);
}
.er-back::after { content: ""; width: .96em; height: .1em; background: currentColor; transform: translateX(-.31em); }
.er-title { font: 900 clamp(21px, 4.13vh, 53px)/1.43 var(--heading); transform: skew(-9deg); }
.er-mark {
  display: inline-block;
  width: .22em;
  height: .76em;
  transform: skew(-23deg);
  background: currentColor;
  box-shadow: .32em 0, .64em 0;
  color: var(--accent);
  margin: 0 1.1em 0 .14em;
}
.er-press { opacity: .75; }
@media (max-height: 540px), (max-width: 860px) {
  .er-screen {
    --edge-t: max(1.5vh, env(safe-area-inset-top, 0px));
    --edge-b: max(4vh, calc(env(safe-area-inset-bottom, 0px) + 3px));
  }
}
</style>
