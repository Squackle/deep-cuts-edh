// Original procedural paint for the battlefield. Brush strokes are generated
// on a canvas at runtime (no outside artwork) and sampled in world space so
// the whole diorama shares one material and one texture.
import * as THREE from '../vendor/three.mjs';

let brush = null;
export function brushTexture() {
  if (brush) return brush;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d9cbb8';
  g.fillRect(0, 0, 256, 256);
  // Broad strokes, then thinner dry-brush marks, so flat vertex colors read as paint.
  for (let i = 0; i < 220; i++) {
    const x = (i * 53) % 256, y = (i * 97) % 256;
    g.globalAlpha = .05 + (i % 6) * .025;
    g.fillStyle = i % 3 === 0 ? '#fff8ec' : i % 3 === 1 ? '#6e5844' : '#8ea0b4';
    g.beginPath();
    g.ellipse(x, y, 14 + (i % 9) * 3.2, 4 + (i % 4) * 2, (i % 11) * .4, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = .22;
  g.strokeStyle = '#3c2e24';
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 0; i < 7; i++) {
    g.moveTo((i * 37) % 256, 0);
    g.bezierCurveTo(40 + i * 20, 80, 180 - i * 12, 150, (i * 61) % 256, 256);
  }
  g.stroke();
  // A few warm flecks, like mineral in the lobby stone.
  g.globalAlpha = .35;
  for (let i = 0; i < 40; i++) {
    g.fillStyle = i % 2 ? '#f0d48a' : '#fff6e0';
    g.fillRect((i * 41) % 250, (i * 73) % 250, 2, 2);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  // RepeatWrapping is 1000. The vendored three build does not re-export the name.
  texture.wrapS = texture.wrapT = 1000;
  texture.needsUpdate = true;
  brush = texture;
  return texture;
}

// One toon material, brush-multiplied, with gold grout on the board cells.
export function paintMaterial(material, { cellL = 1.25, cellW = 1.18, halfX = 5, halfZ = 2.36, key = 'arena-paint-3' } = {}) {
  const map = brushTexture();
  material.onBeforeCompile = shader => {
    shader.uniforms.uBrush = { value: map };
    shader.uniforms.uCell = { value: new THREE.Vector2(cellL, cellW) };
    shader.uniforms.uHalf = { value: new THREE.Vector2(halfX, halfZ) };
    shader.vertexShader = 'varying vec3 vPaintWorld;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vPaintWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    shader.fragmentShader = 'varying vec3 vPaintWorld;\nuniform sampler2D uBrush;\nuniform vec2 uCell;\nuniform vec2 uHalf;\n'
      + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 paint = texture2D(uBrush, vPaintWorld.xz * 0.42 + vPaintWorld.y * 0.08).rgb;
        float onBoard = step(abs(vPaintWorld.y), 0.22) * step(abs(vPaintWorld.x), uHalf.x + 0.05) * step(abs(vPaintWorld.z), uHalf.y + 0.05);
        // Ground, hedges, trees and ruins: break the flat facet color with
        // visible strokes and a warm lobby grade. The board itself stays quieter
        // so the cells and the two halves remain readable.
        vec3 scenery = diffuseColor.rgb * mix(vec3(0.62), paint, 0.92);
        scenery = mix(scenery, scenery * vec3(1.14, 0.95, 0.78) + vec3(0.04, 0.025, 0.01), 0.5);
        float leafy = smoothstep(0.02, 0.2, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
        scenery = mix(scenery, scenery * vec3(0.78, 1.22, 0.7), leafy * 0.65);
        vec3 board = diffuseColor.rgb * mix(vec3(0.84), paint, 0.45);
        board *= vec3(1.04, 0.99, 0.93);
        diffuseColor.rgb = mix(scenery, board, onBoard);
        float fx = abs(fract(vPaintWorld.x / uCell.x + 0.5) - 0.5);
        float fz = abs(fract(vPaintWorld.z / uCell.y + 0.5) - 0.5);
        float edge = (1.0 - smoothstep(0.012, 0.05, min(fx, fz))) * onBoard;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.91, 0.75, 0.38), edge * 0.42);
      `);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
