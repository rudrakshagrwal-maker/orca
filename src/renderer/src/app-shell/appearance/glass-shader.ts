const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform vec2 uAtlasSize;
uniform vec2 uWallpaperSize;
uniform vec2 uMapOrigin;
uniform vec2 uMapSize;
uniform vec2 uViewportOrigin;
uniform vec2 uCanvas;
uniform vec2 uSize;
uniform vec2 uOrigin;
uniform vec2 uStep;
uniform vec3 uScale;
uniform float uSpread;
uniform float uLod;
uniform float uSaturation;
uniform float uRadius;
out vec4 outColor;

vec4 backdropMip(vec2 uv, float level) {
  float scale = exp2(-level);
  vec2 region = max(floor(uWallpaperSize * scale), 1.0);
  vec2 atlas = max(floor(uAtlasSize * scale), 1.0);
  vec2 texel = clamp(uv * region, vec2(0.5), region - 0.5);
  return textureLod(uAtlas, texel / atlas, level);
}

vec4 backdrop(vec2 uv) {
  float low = floor(uLod);
  return mix(backdropMip(uv, low), backdropMip(uv, ceil(uLod)), fract(uLod));
}

vec4 bend(vec2 p) {
  vec2 mapPixel = clamp(p / uSize * uMapSize, vec2(0.5), uMapSize - 0.5);
  vec2 shift = textureLod(uAtlas, (uMapOrigin + mapPixel) / uAtlasSize, 0.0).rg - 0.5;
  vec2 base = uOrigin + p * uStep;
  vec4 red = backdrop(base + shift * uScale.r * uStep);
  vec4 green = backdrop(base + shift * uScale.g * uStep);
  vec4 blue = backdrop(base + shift * uScale.b * uStep);
  return vec4(red.r, green.g, blue.b, (red.a + green.a + blue.a) / 3.0);
}

void main() {
  vec2 pixel = gl_FragCoord.xy - uViewportOrigin;
  vec2 p = vec2(pixel.x, uCanvas.y - pixel.y) / uCanvas * uSize;
  vec2 edge = abs(p - uSize * 0.5) - (uSize * 0.5 - uRadius);
  float distance = length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0) - uRadius;
  float aa = max(fwidth(distance) * 0.5, 0.0001);
  float mask = 1.0 - smoothstep(-aa, aa, distance);
  if (mask <= 0.0) {
    discard;
  }
  vec4 color = vec4(0.0);
  if (uSpread < 0.05) {
    color = bend(p);
  } else {
    float total = 0.0;
    for (int j = -2; j <= 2; j++) {
      for (int i = -2; i <= 2; i++) {
        vec2 offset = vec2(float(i), float(j)) * uSpread * 0.8;
        float weight = exp(-dot(offset, offset) / (2.0 * uSpread * uSpread));
        color += bend(p + offset) * weight;
        total += weight;
      }
    }
    color /= total;
  }
  vec3 rgb = color.a > 0.0 ? color.rgb / color.a : vec3(0.0);
  float s = uSaturation;
  mat3 tone = mat3(
    0.213 + 0.787 * s, 0.213 - 0.213 * s, 0.213 - 0.213 * s,
    0.715 - 0.715 * s, 0.715 + 0.285 * s, 0.715 - 0.715 * s,
    0.072 - 0.072 * s, 0.072 - 0.072 * s, 0.072 + 0.928 * s
  );
  rgb = clamp(tone * rgb, 0.0, 1.0);
  outColor = vec4(rgb * color.a, color.a) * mask;
}`

export function compileGlass(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram()
  if (!program) {
    return null
  }
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT]
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) {
      gl.deleteProgram(program)
      return null
    }
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    const compiled = gl.getShaderParameter(shader, gl.COMPILE_STATUS)
    if (compiled) {
      gl.attachShader(program, shader)
    }
    gl.deleteShader(shader)
    if (!compiled) {
      gl.deleteProgram(program)
      return null
    }
  }
  gl.bindAttribLocation(program, 0, 'aPosition')
  gl.linkProgram(program)
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return program
  }
  gl.deleteProgram(program)
  return null
}

export function createGlassTexture(gl: WebGL2RenderingContext): WebGLTexture | null {
  const texture = gl.createTexture()
  if (!texture) {
    return null
  }
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return texture
}

export function displacementMapUrl(width: number, height: number, radius: number): string {
  const edge = Math.min(width, height) * 0.035
  const svg = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="red" x1="100%" y1="0%" x2="0%" y2="0%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="red"/></linearGradient>
        <linearGradient id="blue" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="blue"/></linearGradient>
        <filter id="soft" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="11"/></filter>
      </defs>
      <rect width="${width}" height="${height}" fill="black"/>
      <rect width="${width}" height="${height}" rx="${radius}" fill="url(#red)"/>
      <rect width="${width}" height="${height}" rx="${radius}" fill="url(#blue)" style="mix-blend-mode:difference"/>
      <rect x="${edge}" y="${edge}" width="${width - edge * 2}" height="${height - edge * 2}" rx="${radius}" fill="hsl(0 0% 50% / 0.93)" filter="url(#soft)"/>
    </svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
