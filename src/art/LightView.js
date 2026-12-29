/**
 * The torchlight. A shader computes light, shadows and the unexplored dark at
 * pixel-art resolution (one fragment per art pixel), and the result is scaled
 * up without smoothing. That keeps it cheap and makes the light itself pixel
 * art: brightness falls off in dithered steps.
 */
import Phaser from 'phaser';

export const MAX_LIGHTS = 8;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 resolution;
uniform sampler2D uColor;
uniform sampler2D uData;
uniform sampler2D uFog;
uniform vec2 uBoard;
uniform vec2 uCamera;
uniform vec3 uAmbient;
uniform vec4 uLights[${MAX_LIGHTS}];
uniform vec4 uTints[${MAX_LIGHTS}];
uniform float uTime;
uniform float uShadows;
uniform float uSkin;
uniform vec3 uCell;
varying vec2 fragCoord;

float bayer(vec2 p) {
  vec2 a = mod(p, 2.0);
  vec2 b = mod(floor(p / 2.0), 2.0);
  float low = a.x * 2.0 + a.y * 3.0 - 4.0 * a.x * a.y;
  float high = b.x * 2.0 + b.y * 3.0 - 4.0 * b.x * b.y;
  return (low * 4.0 + high + 0.5) / 16.0;
}

float solidAt(vec2 p) {
  return step(0.75, texture2D(uData, p / uBoard).b);
}

// How much light gets from the lamp to p. Stone that p itself belongs to is
// ignored for a few pixels, so that the faces of walls catch the light.
float shadow(vec2 p, vec2 lamp, float own, float jitter) {
  vec2 way = lamp - p;
  float far = length(way);
  float skin = own * uSkin;
  float blocked = 0.0;
  for (int i = 0; i < 26; i++) {
    float t = (float(i) + jitter) / 26.0;
    float walked = t * far;
    if (walked > skin) blocked += solidAt(p + way * t) * far / 26.0;
  }
  return clamp(1.0 - blocked / 5.0, 0.0, 1.0);
}

void main() {
  vec2 p = floor(fragCoord) + 0.5 + uCamera;
  float grain = bayer(floor(p));
  vec3 void_ = vec3(0.027, 0.039, 0.071);

  if (p.x < 0.0 || p.y < 0.0 || p.x >= uBoard.x || p.y >= uBoard.y) {
    gl_FragColor = vec4(void_, 1.0);
    return;
  }

  vec2 uv = p / uBoard;
  vec4 stone = texture2D(uColor, uv);
  vec4 data = texture2D(uData, uv);
  float known = texture2D(uFog, uv).r;

  if (known < grain + 0.02 || stone.a < 0.5) {
    // Unexplored: a face-down tile, barely there
    vec2 local = mod(p - uCell.xy - vec2(5.0, 7.0), uCell.z);
    vec2 center = abs(local - uCell.z * 0.5);
    float inside = step(stone.a, 1.5) * step(0.5, stone.a);
    float frame = step(max(center.x, center.y), 14.5) * step(13.5, max(center.x, center.y));
    float gem = step(center.x + center.y, 4.5) * step(3.0, center.x + center.y);
    vec3 back = void_ + inside * (vec3(0.012, 0.018, 0.034) + (frame + gem) * vec3(0.03, 0.05, 0.075));
    gl_FragColor = vec4(back, 1.0);
    return;
  }

  vec3 normal = vec3((data.rg * 255.0 - 128.0) / 127.0, 0.0);
  normal.z = sqrt(max(0.08, 1.0 - dot(normal.xy, normal.xy)));
  float solid = step(0.75, data.b);
  float glowing = step(0.25, data.b) * (1.0 - solid);

  vec3 light = uAmbient;
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    vec4 lamp = uLights[i];
    if (lamp.w <= 0.0) continue;
    vec2 way = lamp.xy - p;
    float reach = length(way * vec2(1.0, 1.12)) / lamp.z;
    if (reach >= 1.0) continue;
    float fall = pow(1.0 - reach * reach, 1.5);
    float facing = max(0.0, dot(normal, normalize(vec3(way, uTints[i].w))));
    float strength = lamp.w * fall * (0.42 + 0.85 * facing);
    if (uShadows > 0.0) strength *= mix(1.0, shadow(p, lamp.xy, solid, grain), uShadows);
    // Dithered steps instead of a smooth gradient
    strength = floor(strength * 9.0 + grain) / 9.0;
    light += uTints[i].rgb * strength;
  }

  // Firelight takes the cold out of the stone
  float fire = clamp(dot(light - uAmbient, vec3(0.4)), 0.0, 1.0);
  vec3 warmed = mix(stone.rgb, vec3(dot(stone.rgb, vec3(0.4, 0.4, 0.3))) * 1.15, fire * 0.5);
  vec3 color = warmed * light;
  color += stone.rgb * glowing * (0.55 + 0.2 * sin(uTime * 2.0 + p.x * 0.2));
  gl_FragColor = vec4(color, 1.0);
}`;

let uses = 0;

export default class LightView {
  /**
   * @param {Phaser.Scene} scene
   * @param {Raster} raster - Painted board
   * @param {Object} options `{ cellSize, margin }` for the pattern of hidden tiles
   */
  constructor(scene, raster, { cellSize = 36, margin = 12 } = {}) {
    this.scene = scene;
    this.id = `light-${uses++}`;
    this.board = { width: raster.width, height: raster.height };
    this.grid = { cellSize, margin };
    this.lights = [];
    this.fogSize = {
      width: Math.ceil(raster.width / 4),
      height: Math.ceil(raster.height / 4)
    };
    const { textures } = scene;
    textures.addCanvas(`${this.id}-color`, raster.colorCanvas());
    textures.addCanvas(`${this.id}-data`, raster.dataCanvas());
    this.fogTexture = textures.createCanvas(
      `${this.id}-fog`,
      this.fogSize.width,
      this.fogSize.height
    );
    this.fogPixels = this.fogTexture.context.createImageData(
      this.fogSize.width,
      this.fogSize.height
    );
    this.fogPixels.data.fill(255);
    this.refreshFog();
    this.webgl = scene.renderer.type === Phaser.WEBGL;
    this.shadows = 1;
    /** Pixels of its own stone that a lit surface ignores */
    this.skin = 11;
    this.ambient = [0.2, 0.25, 0.4];
  }

  /** @param {Function} known - `(index) => 0..1` for every fog texel */
  setFog(known) {
    const { data } = this.fogPixels;
    for (let i = 0; i < data.length; i += 4) data[i] = known(i / 4) * 255;
    this.refreshFog();
  }

  refreshFog() {
    this.fogTexture.context.putImageData(this.fogPixels, 0, 0);
    this.fogTexture.refresh();
  }

  /**
   * Set the visible area.
   * @param {number} width - Screen width in device pixels
   * @param {number} height - Screen height in device pixels
   * @param {number} scale - Device pixels per art pixel
   */
  resize(width, height, scale) {
    this.scale = scale;
    this.viewWidth = Math.ceil(width / scale) + 1;
    this.viewHeight = Math.ceil(height / scale) + 1;
    this.shader?.destroy();
    this.image?.destroy();
    if (this.webgl) this.createShader();
    else this.createFallback();
    this.image.setOrigin(0).setScale(scale).setDepth(0);
  }

  createShader() {
    const { scene, id, viewWidth, viewHeight, grid } = this;
    const linear = {
      magFilter: 'linear',
      minFilter: 'linear',
      wrapS: 'clamp_to_edge',
      wrapT: 'clamp_to_edge'
    };
    const nearest = { ...linear, magFilter: 'nearest', minFilter: 'nearest' };
    const base = new Phaser.Display.BaseShader('torchlight', FRAGMENT, undefined, {
      uColor: { type: 'sampler2D', value: null },
      uData: { type: 'sampler2D', value: null },
      uFog: { type: 'sampler2D', value: null },
      uBoard: { type: '2f', value: { x: this.board.width, y: this.board.height } },
      uCamera: { type: '2f', value: { x: 0, y: 0 } },
      uAmbient: { type: '3f', value: { x: 0, y: 0, z: 0 } },
      uCell: { type: '3f', value: { x: grid.margin, y: grid.margin, z: grid.cellSize } },
      uLights: { type: '4fv', value: new Float32Array(MAX_LIGHTS * 4) },
      uTints: { type: '4fv', value: new Float32Array(MAX_LIGHTS * 4) },
      uTime: { type: '1f', value: 0 },
      uShadows: { type: '1f', value: 1 },
      uSkin: { type: '1f', value: this.skin }
    });
    const shader = scene.add.shader(base, 0, 0, viewWidth, viewHeight).setOrigin(0);
    shader.setSampler2D('uColor', `${id}-color`, 0, nearest);
    shader.setSampler2D('uData', `${id}-data`, 1, nearest);
    shader.setSampler2D('uFog', `${id}-fog`, 2, linear);
    const target = `${id}-view`;
    if (scene.textures.exists(target)) scene.textures.remove(target);
    shader.setRenderToTexture(target);
    this.shader = shader;
    this.image = scene.add.image(0, 0, target);
  }

  /** Without WebGL: the same board, lit per cell-sized block on a 2D canvas. */
  createFallback() {
    const key = `${this.id}-view`;
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.canvas = this.scene.textures.createCanvas(key, this.viewWidth, this.viewHeight);
    this.image = this.scene.add.image(0, 0, key);
  }

  /**
   * @param {Object[]} lights - `{ x, y, radius, strength, color, height }`, most
   *   important first; everything after MAX_LIGHTS is ignored
   */
  setLights(lights) {
    this.lights = lights.slice(0, MAX_LIGHTS);
  }

  /** @param {number} x - Left edge in art pixels (may be fractional) */
  update(x, y, time) {
    const left = Math.floor(x);
    const top = Math.floor(y);
    this.image.setPosition(Math.round((left - x) * this.scale), Math.round((top - y) * this.scale));
    if (!this.webgl) {
      this.drawFallback(left, top);
      return;
    }
    const { uniforms } = this.shader;
    Object.assign(uniforms.uCamera.value, { x: left, y: top });
    const [r, g, b] = this.ambient;
    Object.assign(uniforms.uAmbient.value, { x: r, y: g, z: b });
    uniforms.uTime.value = time / 1000;
    uniforms.uShadows.value = this.shadows;
    uniforms.uLights.value.fill(0);
    this.lights.forEach((l, i) => {
      uniforms.uLights.value.set([l.x, l.y, l.radius, l.strength], i * 4);
      uniforms.uTints.value.set([...l.color, l.height ?? 14], i * 4);
    });
  }

  drawFallback(left, top) {
    const { context } = this.canvas;
    const { textures } = this.scene;
    const size = 4;
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#070a12';
    context.fillRect(0, 0, this.viewWidth, this.viewHeight);
    context.drawImage(textures.get(`${this.id}-color`).getSourceImage(), -left, -top);
    for (let y = 0; y < this.fogSize.height; y++) {
      for (let x = 0; x < this.fogSize.width; x++) {
        const px = x * size + size / 2;
        const py = y * size + size / 2;
        const known = this.fogPixels.data[(y * this.fogSize.width + x) * 4] / 255;
        const lit = this.lights.reduce((sum, l) => {
          const reach = Math.hypot(l.x - px, l.y - py) / l.radius;
          return sum + (reach < 1 ? l.strength * (1 - reach * reach) : 0);
        }, 0.22);
        const dark = 1 - Math.min(1, lit) * known;
        if (dark <= 0.02) continue;
        context.fillStyle = `rgba(7, 10, 18, ${dark.toFixed(2)})`;
        context.fillRect(x * size - left, y * size - top, size, size);
      }
    }
    this.canvas.refresh();
  }

  destroy() {
    this.shader?.destroy();
    this.image?.destroy();
    ['color', 'data', 'fog', 'view'].forEach(part => {
      const key = `${this.id}-${part}`;
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    });
  }
}
