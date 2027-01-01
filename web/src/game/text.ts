// Text in the world: names, labels and speech, on small pictures that always face the camera.
import * as THREE from 'three';
import { canvas } from './materials.ts';
import { MINE } from './mirror.ts';

type TextStyle = 'name' | 'label' | 'say';

export class TextSprite {
  readonly sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      color: new THREE.Color(1.35, 1.35, 1.35),
      // Text takes away from the alpha of the picture. That tells the drawing styles to leave it readable.
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  constructor() {
    this.sprite.layers.set(MINE);
  }
  /** Not shown, because a nearer one is in front of it. */
  away = false;
  /** How far it has moved up from its place, in its own heights, so that it covers no other one. */
  lift = 0;
  private key = '';
  private w = 1;
  private h = 1;

  set(text: string, style: TextStyle, color = '#ffffff', hp: number | null = null) {
    const key = text + style + color + hp;
    if (key === this.key) return;
    this.key = key;
    const size = style === 'label' ? 40 : 36;
    const font = '700 ' + size + 'px Nunito, "Avenir Next", "Segoe UI", system-ui, sans-serif';
    const [c, g] = canvas(8, 8);
    g.font = font;
    // Longer speech goes over several lines.
    const lines: string[] = [];
    let line = '';
    // A word that is too long for a line goes on in the next one, such as an address.
    const words = text.split(' ').flatMap((word) => {
      const parts = [''];
      for (const c of word) {
        if (g.measureText(parts.at(-1) + c).width > 420) parts.push('');
        parts[parts.length - 1] += c;
      }
      return parts;
    });
    for (const word of words) {
      if (line && g.measureText(line + ' ' + word).width > 420) {
        lines.push(line);
        line = word;
      } else line = line ? line + ' ' + word : word;
    }
    lines.push(line);
    const pad = style === 'say' ? 22 : 12;
    const w = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width), hp === null ? 0 : 120)) + pad * 2;
    const h = lines.length * size * 1.2 + pad * 1.2 + (hp === null ? 0 : 14) + (style === 'say' ? 14 : 0);
    c.width = w;
    c.height = h;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (style === 'say') {
      g.fillStyle = '#fffaf0';
      g.beginPath();
      g.roundRect(2, 2, w - 4, h - 18, 20);
      g.fill();
      g.beginPath();
      g.moveTo(w / 2 - 12, h - 18);
      g.lineTo(w / 2, h - 2);
      g.lineTo(w / 2 + 12, h - 18);
      g.fill();
      g.fillStyle = '#2b2430';
    } else {
      g.lineJoin = 'round';
      g.lineWidth = 8;
      g.strokeStyle = 'rgba(20,14,30,.75)';
      g.fillStyle = color;
    }
    lines.forEach((l, i) => {
      const y = pad * 0.6 + size * 0.62 + i * size * 1.2;
      if (style !== 'say') g.strokeText(l, w / 2, y);
      g.fillText(l, w / 2, y);
    });
    if (hp !== null) {
      g.fillStyle = 'rgba(20,14,30,.7)';
      g.beginPath();
      g.roundRect(w / 2 - 56, h - 15, 112, 12, 6);
      g.fill();
      g.fillStyle = hp > 0.5 ? '#63c74d' : hp > 0.25 ? '#ffd23f' : '#ff5d5d';
      g.beginPath();
      g.roundRect(w / 2 - 54, h - 13, Math.max(8, 108 * hp), 8, 4);
      g.fill();
    }
    const m = this.sprite.material;
    m.map?.dispose();
    m.map = new THREE.CanvasTexture(c);
    m.map.colorSpace = THREE.SRGBColorSpace;
    m.color.setScalar(style === 'say' ? 1.05 : 1.25);
    m.needsUpdate = true;
    this.w = w;
    this.h = h;
    this.sprite.center.set(0.5, 0);
  }

  /** Text stays readable from afar, without covering everything up close. */
  fit(distance: number, scale = 1) {
    // Right in front of the camera it would fill the screen, so there it gets smaller again.
    const k = 0.0052 * scale * Math.max(Math.min(0.75, distance / 6), Math.min(3, distance / 9));
    this.sprite.scale.set(this.w * k, this.h * k, 1);
  }

  dispose() {
    this.sprite.removeFromParent();
    this.sprite.material.map?.dispose();
    this.sprite.material.dispose();
  }
}
