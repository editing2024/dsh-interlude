// Frame-atlas playback and frost reveal for the Interlude scene.
// Rendering is driven by state values from controller.js; this module owns
// image loading, frame selection, scene rotation and canvas composition.

export const STAGE_WIDTH = 1220;
export const STAGE_HEIGHT = 232;
export const TOP_EXTENSION = 56;
export const ICE_HEIGHT = 132;
export const FRAMES_PER_PAGE = 30;
export const FRAME_COLUMNS = 5;
export const MASK_WIDTH = 244;
export const MASK_HEIGHT = 44;
export const SCENE_KEYS = ['fish', 'kite', 'hockey', 'skate', 'skate2'];
// First visible frame minus 11 frames (0.35 s lead-in), matching the original
// runtime's skip-in animation. Computed at opacity > 0.35 on the 30 fps atlas.
export const START_FRAME = Object.freeze({ fish: 0, hockey: 4, kite: 22, skate: 2, skate2: 1 });

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function defaultImage() {
  return typeof Image === 'function' ? new Image() : { naturalWidth: 0, naturalHeight: 0 };
}

function defaultCanvas() {
  return typeof document === 'object' && document.createElement
    ? document.createElement('canvas')
    : { width: 0, height: 0, getContext: () => null };
}

export class AtlasEngine {
  constructor(assets, options = {}) {
    this.assets = assets;
    this.imageFactory = options.imageFactory || defaultImage;
    this.canvasFactory = options.canvasFactory || defaultCanvas;
    this.onAssetLoad = options.onAssetLoad || (() => {});
    this.canvas = null;
    this.actorCanvas = null;
    this.width = STAGE_WIDTH;
    this.height = STAGE_HEIGHT;
    this.dpr = 1;
    this.radius = 0;
    this.sceneName = null;
    this.mirrored = false;
    this.cache = new Map();
    this.iceSurface = null;
    this.maskSurface = null;
    this.frostLuminance = null;
    this.iceImage = this.loadImage(`data:image/png;base64,${assets.ice}`);
    this.frostImage = this.loadImage(`data:image/png;base64,${assets.frost}`);
  }

  loadImage(src) {
    const image = this.imageFactory();
    image.onload = () => {
      if (image === this.frostImage) this.readFrostMask();
      this.onAssetLoad();
    };
    image.src = src;
    return image;
  }

  readFrostMask() {
    if (!this.frostImage || !this.frostImage.naturalWidth) return;
    const surface = this.maskSurface || (this.maskSurface = this.canvasFactory());
    surface.width = MASK_WIDTH;
    surface.height = MASK_HEIGHT;
    const context = surface.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, MASK_WIDTH, MASK_HEIGHT);
    context.drawImage(this.frostImage, 0, 0, MASK_WIDTH, MASK_HEIGHT);
    const data = context.getImageData(0, 0, MASK_WIDTH, MASK_HEIGHT).data;
    const luminance = new Uint8Array(MASK_WIDTH * MASK_HEIGHT);
    for (let i = 0; i < luminance.length; i++) luminance[i] = data[i * 4];
    this.frostLuminance = luminance;
  }

  // Size the canvases to the real composer card plus the 56px top extension,
  // keeping a 1:1 pixel map to the CSS layout instead of stretching a fixed stage.
  resize(width, height, dpr = 1, radius = 0) {
    const nextWidth = Math.max(1, Math.round(width || STAGE_WIDTH));
    const nextHeight = Math.max(1, Math.round(height || STAGE_HEIGHT));
    const nextDpr = Math.max(1, Math.min(2, dpr || 1));
    if (this.width === nextWidth && this.height === nextHeight &&
        this.dpr === nextDpr && this.radius === radius) return false;
    this.width = nextWidth;
    this.height = nextHeight;
    this.dpr = nextDpr;
    this.radius = radius;
    this.iceSurface = null;
    for (const canvas of [this.canvas, this.actorCanvas]) {
      if (!canvas) continue;
      canvas.width = Math.round(nextWidth * nextDpr);
      canvas.height = Math.round((nextHeight + TOP_EXTENSION) * nextDpr);
    }
    return true;
  }

  page(name, index) {
    const scene = this.assets[name];
    if (!scene || !scene.pages || !scene.pages[index]) return null;
    const src = `data:image/webp;base64,${scene.pages[index]}`;
    if (this.cache.has(src)) return this.cache.get(src);
    const image = this.loadImage(src);
    this.cache.set(src, image);
    if (this.cache.size > 4) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== src) this.cache.delete(oldest);
    }
    return image;
  }

  duration(name) {
    const scene = this.assets[name];
    return scene && scene.pages ? scene.pages.length : 0;
  }

  begin(random) {
    this.sceneName = 'fish';
    this.mirrored = random() < 0.5;
    this.preload('fish');
    return { name: this.sceneName, mirrored: this.mirrored };
  }

  preload(name) {
    const start = START_FRAME[name] || 0;
    const firstPage = Math.floor(start / FRAMES_PER_PAGE);
    const total = this.assets[name] && this.assets[name].pages ? this.assets[name].pages.length : 0;
    this.page(name, firstPage);
    for (let i = 1; i <= 2 && firstPage + i < total; i++) this.page(name, firstPage + i);
  }

  advance(random) {
    const pool = SCENE_KEYS.filter((name) => {
      if (!this.assets[name] || !this.assets[name].pages || !this.assets[name].pages.length) return false;
      return name.replace(/2$/, '') !== String(this.sceneName).replace(/2$/, '');
    });
    if (!pool.length) return { name: this.sceneName, mirrored: this.mirrored };
    this.sceneName = pool[Math.floor(random() * pool.length) % pool.length];
    this.mirrored = (this.sceneName === 'fish' || this.sceneName === 'kite') && random() < 0.5;
    this.preload(this.sceneName);
    return { name: this.sceneName, mirrored: this.mirrored };
  }

  frameAt(name, seconds) {
    const scene = this.assets[name];
    if (!scene || !scene.pages || !scene.pages.length) return null;
    const totalFrames = scene.pages.length * FRAMES_PER_PAGE;
    const start = START_FRAME[name] || 0;
    const tick = (start + Math.max(0, Math.floor(seconds * FRAMES_PER_PAGE))) % totalFrames;
    const pageIndex = Math.floor(tick / FRAMES_PER_PAGE);
    const frame = tick % FRAMES_PER_PAGE;
    return { image: this.page(name, pageIndex), frame, pageIndex, scene };
  }

  drawIce(context, freezeProgress, theme, width = this.width, height = this.height) {
    if (!this.iceImage || !this.iceImage.naturalWidth) return;
    const surface = this.iceSurface || (this.iceSurface = this.canvasFactory());
    if (surface.width !== width || surface.height !== height) {
      surface.width = width;
      surface.height = height;
    }
    const iceCtx = surface.getContext('2d');
    if (!iceCtx) return;
    iceCtx.clearRect(0, 0, width, height);
    iceCtx.globalCompositeOperation = 'source-over';
    // ice.png is the full rounded card surface (1220x132); stretch it to the
    // real card height so the ice always covers the entire composer input.
    iceCtx.drawImage(this.iceImage, 0, 0, width, height);
    if (freezeProgress < 1 && this.frostLuminance) {
      if (!this.maskSurface) this.maskSurface = this.canvasFactory();
      this.maskSurface.width = MASK_WIDTH;
      this.maskSurface.height = MASK_HEIGHT;
      const maskCtx = this.maskSurface.getContext('2d');
      if (maskCtx) {
        const image = maskCtx.createImageData(MASK_WIDTH, MASK_HEIGHT);
        for (let i = 0; i < this.frostLuminance.length; i++) {
          const alpha = clamp01((freezeProgress * 256 - this.frostLuminance[i] + 12) / 16);
          const offset = i * 4;
          image.data[offset] = 255;
          image.data[offset + 1] = 255;
          image.data[offset + 2] = 255;
          image.data[offset + 3] = Math.round(alpha * 255);
        }
        maskCtx.clearRect(0, 0, MASK_WIDTH, MASK_HEIGHT);
        maskCtx.putImageData(image, 0, 0);
        iceCtx.globalCompositeOperation = 'destination-in';
        iceCtx.drawImage(this.maskSurface, 0, 0, width, height);
        iceCtx.globalCompositeOperation = 'source-over';
      }
    }
    context.save();
    context.globalAlpha = theme === 'light' ? 0.32 : 1;
    if (theme === 'light') context.filter = 'brightness(1.8) saturate(.6)';
    context.drawImage(surface, 0, 0);
    context.restore();
  }

  render(state) {
    const width = this.width || STAGE_WIDTH;
    const height = this.height || STAGE_HEIGHT;
    const dpr = this.dpr || 1;
    const targets = [];
    const lake = this.canvas && this.canvas.getContext ? this.canvas.getContext('2d') : null;
    const actorTarget = this.actorCanvas || this.canvas;
    const context = actorTarget && actorTarget.getContext ? actorTarget.getContext('2d') : (lake || null);
    if (!lake && !context) return;
    for (const target of [lake, context]) {
      if (!target || targets.includes(target)) continue;
      targets.push(target);
      target.setTransform(1, 0, 0, 1, 0, 0);
      target.clearRect(0, 0, target.canvas ? target.canvas.width : width, target.canvas ? target.canvas.height : height + TOP_EXTENSION);
      target.setTransform(dpr, 0, 0, dpr, 0, TOP_EXTENSION * dpr);
    }
    const reveal = clamp01(state.freezeProgress * (1 - state.thawProgress));
    if (reveal > 0 && lake) this.drawIce(lake, state.freezeProgress, state.theme, width, height);
    else if (reveal > 0 && !this.actorCanvas && context) this.drawIce(context, state.freezeProgress, state.theme, width, height);
    if (state.freezeProgress < 1 || state.sceneTime < 0 || state.thawProgress >= 1) return;

    const entry = this.frameAt(state.sceneName, state.sceneTime);
    if (!entry || !entry.image || !entry.image.naturalWidth) return;
    const { scene, image, frame } = entry;
    // Anchor the 1220x232 design stage by its bottom-right corner so the
    // resident frames stay at native 1:1 pixel size on every card width.
    const dx = scene.x + (width - STAGE_WIDTH);
    const dy = scene.y + (height - STAGE_HEIGHT);
    context.save();
    context.globalAlpha = 1 - clamp01(state.thawProgress);
    if (state.mirrored) {
      context.translate(width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(
      image,
      (frame % FRAME_COLUMNS) * scene.w,
      Math.floor(frame / FRAME_COLUMNS) * scene.h,
      scene.w, scene.h,
      dx, dy, scene.w, scene.h
    );
    context.restore();
  }

  reset() {
    for (const image of this.cache.values()) image.onload = null;
    this.cache.clear();
    this.sceneName = null;
    this.mirrored = false;
  }

  dispose() {
    this.reset();
    if (this.iceImage) this.iceImage.onload = null;
    if (this.frostImage) this.frostImage.onload = null;
  }
}
