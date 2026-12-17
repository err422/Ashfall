import type { GameSettings } from './types';
import { WORLD_BUF_H, WORLD_BUF_W } from './worldRenderer';

const ASCII_RAMP = ' .,:;~-+*=?#%@W#';
const GLYPH_COUNT = ASCII_RAMP.length;
const GLYPH_W = 10;
const GLYPH_H = 16;

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2(
    float((gl_VertexID & 1) << 2) - 1.0,
    float((gl_VertexID & 2) << 1) - 1.0
  );
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSceneTex;
uniform sampler2D uGlyphTex;
uniform vec2 uResolution;
uniform vec2 uGridSize;
uniform float uGlyphCount;
uniform float uTime;
uniform float uScanlineIntensity;
uniform float uCurvature;
uniform float uBloom;

vec2 applyCurvature(vec2 uv, float amount) {
  vec2 centered = uv * 2.0 - 1.0;
  vec2 offset = centered.yx / 5.2;
  centered = centered + centered * offset * offset * amount;
  return centered * 0.5 + 0.5;
}

vec3 sampleScene(vec2 uv) {
  // Flip Y so HTML canvas top-left maps to WebGL bottom-left correctly
  return texture(uSceneTex, vec2(uv.x, 1.0 - uv.y)).rgb;
}

void main() {
  vec2 uv = uCurvature > 0.01 ? applyCurvature(vUv, uCurvature) : vUv;

  // Clean CRT monitor bezel outside curved bounds
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    outColor = vec4(0.02, 0.02, 0.03, 1.0);
    return;
  }

  // Quantize to high-density ASCII grid (around 160x90)
  vec2 gridCoord = floor(uv * uGridSize);
  vec2 cellUv = fract(uv * uGridSize);
  vec2 sampleUv = (gridCoord + 0.5) / uGridSize;

  vec3 col = sampleScene(sampleUv);

  // Subtle chromatic edge fringe when curvature enabled
  if (uCurvature > 0.01) {
    vec2 distFromCenter = uv - 0.5;
    float fringe = dot(distFromCenter, distFromCenter) * 0.008;
    float rChan = sampleScene(clamp(sampleUv + vec2(fringe, 0.0), 0.0, 1.0)).r;
    float bChan = sampleScene(clamp(sampleUv - vec2(fringe, 0.0), 0.0, 1.0)).b;
    col = vec3(mix(col.r, rChan, 0.55), col.g, mix(col.b, bChan, 0.55));
  }

  // Balanced 5-tap phosphor bloom on bright crimson/cyan/amber cells
  vec3 bloomCol = vec3(0.0);
  if (uBloom > 0.01) {
    vec2 stepUv = 1.0 / uGridSize;
    vec3 n1 = sampleScene(sampleUv + vec2(stepUv.x, 0.0));
    vec3 n2 = sampleScene(sampleUv - vec2(stepUv.x, 0.0));
    vec3 n3 = sampleScene(sampleUv + vec2(0.0, stepUv.y));
    vec3 n4 = sampleScene(sampleUv - vec2(0.0, stepUv.y));
    vec3 avgNeighbor = (n1 + n2 + n3 + n4) * 0.25;
    float neighborLuma = dot(avgNeighbor, vec3(0.299, 0.587, 0.114));
    bloomCol = avgNeighbor * smoothstep(0.24, 0.9, neighborLuma) * 0.42 * uBloom;
  }

  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  // Boost dark-mid contrast so 160x90 graveyard silhouettes and lantern beam read sharply
  float shapedLuma = clamp(pow(luma, 0.72) * 1.32, 0.0, 0.999);
  float glyphIdx = floor(shapedLuma * uGlyphCount);

  vec2 atlasUv = vec2(
    (glyphIdx + cellUv.x) / uGlyphCount,
    1.0 - cellUv.y
  );
  float glyphMask = texture(uGlyphTex, atlasUv).r;

  // Phosphor tinting: boost saturation gently so crimson/cyan/amber pop on obsidian void
  float maxC = max(col.r, max(col.g, col.b));
  vec3 phosphorColor = mix(vec3(luma), col, 1.32);
  phosphorColor = max(phosphorColor, vec3(0.055, 0.06, 0.088));

  // Void background + glowing ASCII character foreground + subtle ambient phosphor bleed
  vec3 bgVoid = vec3(0.025, 0.027, 0.04) + col * 0.14 + bloomCol * 0.4;
  vec3 fgInk = phosphorColor * (1.08 + maxC * 0.45) + bloomCol * 0.65;
  vec3 finalCol = mix(bgVoid, fgInk, glyphMask);

  // Balanced horizontal CRT scanlines
  if (uScanlineIntensity > 0.01) {
    float scan = sin(uv.y * uResolution.y * 3.14159265);
    float scanMask = 1.0 - (0.24 * uScanlineIntensity) * (0.5 - 0.5 * scan);
    // Subtle vertical phosphor sub-mask
    float grille = 1.0 - (0.045 * uScanlineIntensity) * step(0.5, fract(gl_FragCoord.x * 0.5));
    finalCol *= scanMask * grille;
  }

  // Gentle CRT corner vignette (never crushes center visibility)
  vec2 vigUv = uv * (1.0 - uv.yx);
  float vig = clamp(pow(vigUv.x * vigUv.y * 18.0, 0.22), 0.35, 1.0);
  finalCol *= vig;

  // Ultra-subtle phosphor flicker (<1.5%)
  finalCol *= 0.992 + 0.008 * sin(uTime * 42.0);

  outColor = vec4(finalCol, 1.0);
}
`;

export class AsciiCrtRenderer {
  public readonly canvas: HTMLCanvasElement;
  public readonly isSoftwareWebGl: boolean;
  private readonly gl: WebGL2RenderingContext | null;
  private readonly fallbackCtx: CanvasRenderingContext2D | null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private sceneTex: WebGLTexture | null = null;
  private glyphTex: WebGLTexture | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private sampleCanvas: HTMLCanvasElement | null = null;
  private sampleCtx: CanvasRenderingContext2D | null = null;
  private cssWidth = 1280;
  private cssHeight = 720;
  private width = 1280;
  private height = 720;

  constructor(container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'block w-full h-full';
    this.canvas.setAttribute('data-testid', 'ascii-crt-canvas');
    container.appendChild(this.canvas);

    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    this.gl = gl;
    this.isSoftwareWebGl = this.detectSoftwareWebGl(gl);

    if (gl) {
      this.fallbackCtx = null;
      this.initWebGl(gl);
    } else {
      // Automatic Canvas2D 160x90 ASCII fallback
      this.fallbackCtx = this.canvas.getContext('2d', { alpha: false });
      this.sampleCanvas = document.createElement('canvas');
      this.sampleCanvas.width = 160;
      this.sampleCanvas.height = 90;
      this.sampleCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });
    }

    this.resize(container.clientWidth || 1280, container.clientHeight || 720);
  }

  private detectSoftwareWebGl(gl: WebGL2RenderingContext | null): boolean {
    if (!gl) return true;
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = ext
        ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
        : String(gl.getParameter(gl.RENDERER));
      return /swiftshader|llvmpipe|software|mesa offscreen|basic render/i.test(renderer);
    } catch {
      return false;
    }
  }

  private createGlyphAtlasCanvas(): HTMLCanvasElement {
    const atlas = document.createElement('canvas');
    atlas.width = GLYPH_W * GLYPH_COUNT;
    atlas.height = GLYPH_H;
    const ctx = atlas.getContext('2d');
    if (!ctx) return atlas;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, atlas.width, atlas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${GLYPH_H - 2}px "JetBrains Mono", "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < GLYPH_COUNT; i++) {
      ctx.fillText(ASCII_RAMP[i], i * GLYPH_W + GLYPH_W * 0.5, GLYPH_H * 0.54);
    }
    return atlas;
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Failed to create shader');
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error(info);
    }
    return shader;
  }

  private initWebGl(gl: WebGL2RenderingContext): void {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    const prog = gl.createProgram();
    if (!prog) throw new Error('Failed to create WebGL program');
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || 'Failed to link WebGL program');
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = prog;

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    // Scene texture (uploaded from 320x180 offscreen canvas each frame)
    this.sceneTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      WORLD_BUF_W,
      WORLD_BUF_H,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );

    // Glyph atlas texture
    const atlas = this.createGlyphAtlasCanvas();
    this.glyphTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);

    this.uniforms = {
      uSceneTex: gl.getUniformLocation(prog, 'uSceneTex'),
      uGlyphTex: gl.getUniformLocation(prog, 'uGlyphTex'),
      uResolution: gl.getUniformLocation(prog, 'uResolution'),
      uGridSize: gl.getUniformLocation(prog, 'uGridSize'),
      uGlyphCount: gl.getUniformLocation(prog, 'uGlyphCount'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uScanlineIntensity: gl.getUniformLocation(prog, 'uScanlineIntensity'),
      uCurvature: gl.getUniformLocation(prog, 'uCurvature'),
      uBloom: gl.getUniformLocation(prog, 'uBloom'),
    };
  }

  public resize(cssWidth: number, cssHeight: number): void {
    const safeW = Math.max(320, Math.floor(cssWidth));
    const safeH = Math.max(200, Math.floor(cssHeight));
    this.cssWidth = safeW;
    this.cssHeight = safeH;
    const dpr = this.isSoftwareWebGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = Math.floor(safeW * dpr);
    this.height = Math.floor(safeH * dpr);
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    if (this.gl) {
      this.gl.viewport(0, 0, this.width, this.height);
    }
  }

  public render(sceneCanvas: HTMLCanvasElement, settings: GameSettings, time: number): void {
    if (this.gl && this.program && this.sceneTex && this.glyphTex) {
      const gl = this.gl;
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sceneCanvas);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.glyphTex);

      // Crisp tall-monospace ASCII cell dimensions (width:height ~= 0.65:1)
      // Default 'fine' renders ~290x120 tiny sharp glyphs on 1440x900 so zoomed-out models resolve fine detail!
      const cellSizes = {
        medium: { w: 7.0, h: 10.6 },
        fine: { w: 4.9, h: 7.4 },
        micro: { w: 3.9, h: 6.0 },
      }[settings.glyphDensity ?? 'fine'];

      const finalCols = Math.max(110, Math.min(400, Math.round(this.cssWidth / cellSizes.w)));
      const finalRows = Math.max(62, Math.min(200, Math.round(this.cssHeight / cellSizes.h)));

      gl.uniform1i(this.uniforms.uSceneTex, 0);
      gl.uniform1i(this.uniforms.uGlyphTex, 1);
      gl.uniform2f(this.uniforms.uResolution, this.width, this.height);
      gl.uniform2f(this.uniforms.uGridSize, finalCols, finalRows);
      gl.uniform1f(this.uniforms.uGlyphCount, GLYPH_COUNT);
      gl.uniform1f(this.uniforms.uTime, time);
      gl.uniform1f(
        this.uniforms.uScanlineIntensity,
        settings.crtScanlines ? settings.scanlineIntensity : 0
      );
      gl.uniform1f(this.uniforms.uCurvature, settings.crtCurvature ? 0.55 : 0);
      gl.uniform1f(
        this.uniforms.uBloom,
        settings.crtBloom ? (this.isSoftwareWebGl ? 0.55 : 1.0) : 0
      );

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }

    // Pure Canvas2D fallback if WebGL2 unavailable
    if (this.fallbackCtx && this.sampleCtx && this.sampleCanvas) {
      const cols = 160;
      const rows = 90;
      this.sampleCtx.drawImage(sceneCanvas, 0, 0, cols, rows);
      const data = this.sampleCtx.getImageData(0, 0, cols, rows).data;
      const ctx = this.fallbackCtx;
      ctx.fillStyle = '#07070a';
      ctx.fillRect(0, 0, this.width, this.height);

      const cellW = this.width / cols;
      const cellH = this.height / rows;
      ctx.font = `700 ${Math.max(7, Math.floor(cellH * 1.05))}px monospace`;
      ctx.textBaseline = 'top';

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const idx = (y * cols + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          if (luma < 0.04) continue;
          const glyphIdx = Math.min(GLYPH_COUNT - 1, Math.floor(luma * GLYPH_COUNT));
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillText(ASCII_RAMP[glyphIdx], x * cellW, y * cellH);
        }
      }
    }
  }

  public dispose(): void {
    if (this.gl) {
      if (this.sceneTex) this.gl.deleteTexture(this.sceneTex);
      if (this.glyphTex) this.gl.deleteTexture(this.glyphTex);
      if (this.program) this.gl.deleteProgram(this.program);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
    }
    this.canvas.remove();
  }
}
