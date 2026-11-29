// Over the farm animals, what has been done for them today (the user's list, 2026-11-29): a pink heart once petted, a green
// fork and knife once it has eaten. Sprites over each one's body, at its own height (its aim box, hunt.js bodyBox: lying,
// lower), side by side when both; only near (MARK_R) and in the world. engine.js calls update each frame.
import * as THREE from 'three';
import { bodyBox } from '../hunt.js';
import { nearX } from '../world/planet.js';

const MARK_R = 18, OVER = 0.12, SCREEN = 0.042;   // m: how near, how far over the back (their foot); the size, a share of the screen's height, the same near and far

function paint(kind) {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (kind === 'heart') {
    const heart = () => { g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(6, 36, 6, 12, 22, 12); g.bezierCurveTo(28, 12, 32, 18, 32, 22); g.bezierCurveTo(32, 18, 36, 12, 42, 12); g.bezierCurveTo(58, 12, 58, 36, 32, 54); g.closePath(); };
    heart(); g.lineWidth = 7; g.strokeStyle = 'rgba(70, 16, 40, 0.85)'; g.stroke();
    heart(); g.fillStyle = '#ff7ab6'; g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.55)'; g.beginPath(); g.ellipse(22, 22, 5, 3.5, -0.6, 0, Math.PI * 2); g.fill();
  } else {
    // (a fork on the left, a knife on the right, crossed a little)
    const draw = (w, col) => {
      g.strokeStyle = col; g.lineWidth = w;
      g.save(); g.translate(24, 32); g.rotate(-0.28);
      g.beginPath(); g.moveTo(0, -6); g.lineTo(0, 24); g.stroke();
      for (const x of [-6, 0, 6]) { g.beginPath(); g.moveTo(x, -22); g.lineTo(x, -8); g.stroke(); }
      g.beginPath(); g.moveTo(-6, -8); g.quadraticCurveTo(0, -2, 6, -8); g.stroke();
      g.restore();
      g.save(); g.translate(40, 32); g.rotate(0.28);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 24); g.stroke();
      g.beginPath(); g.moveTo(0, 2); g.lineTo(0, -22); g.quadraticCurveTo(9, -12, 2, 2); g.stroke();
      g.restore();
    };
    draw(10, 'rgba(14, 48, 20, 0.85)'); draw(4.5, '#58d466');
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, sizeAttenuation: false });
}

export class AnimalMarks {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    this.mats = null;
    this.pool = [];
  }
  sprite(i) {
    let s = this.pool[i];
    if (!s) { s = new THREE.Sprite(); s.scale.set(SCREEN, SCREEN, 1); s.renderOrder = 9; this.group.add(s); this.pool[i] = s; }
    s.visible = true;
    return s;
  }
  update(game, scene) {
    const r = game.ranch, p = game.player, cam = this.view.camera;
    let n = 0;
    if (r && p && cam && scene === game.world && game.mode === 'play') {
      const today = r.today;
      for (const a of r.animals) {
        if ((a.inside && !r.stall?.(a)) || a.rider) continue;
        const pet = a.petDay === today, fed = a.fedDay === today;
        if ((!pet && !fed) || Math.hypot(a.x - p.x, a.y - p.y) > MARK_R) continue;
        this.mats ||= { heart: paint('heart'), food: paint('food') };
        const b = bodyBox(a), x = nearX(b.x, p.x), y = this.view.groundY(scene, a.x, a.y) + b.y1 + OVER, both = pet && fed;
        // (both: side by side on the screen, each on one side of the point, whatever the distance)
        if (pet) { const s = this.sprite(n++); s.material = this.mats.heart; s.center.set(both ? 1.04 : 0.5, 0); s.position.set(x, y, b.y); }
        if (fed) { const s = this.sprite(n++); s.material = this.mats.food; s.center.set(both ? -0.04 : 0.5, 0); s.position.set(x, y, b.y); }
      }
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i].visible = false;
  }
}
