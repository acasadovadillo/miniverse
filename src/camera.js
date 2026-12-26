// Cámara del mundo en 3D: la comparten la lógica (andar según la pantalla, el mapa) y el dibujo.
// yaw: giro alrededor del jugador (con yaw = π/4 se mira como en el juego isométrico de antes, hacia -x -y);
// pitch: inclinación (0 a ras de suelo, π/2 desde arriba); dist: lo lejos que está, en casillas.
// turn, tilt y zoom: lo que piden las teclas ahora mismo (-1, 0 o 1); el dibujo lo convierte en movimiento suave.
// first: en primera persona (la Z la cambia), con look la mirada hacia arriba (+) o hacia abajo (-).
// view: the third person's camera (Ajustes › Pantalla › Cámara; the user, 2026-12-01): 'shoulder', close behind the right
// shoulder, or 'high', the one of before, from above; both turned with the mouse, as with a controller's stick (no cursor while
// playing: the user, 2026-12-26), or with the arrows;
// the shoulder one also steers a little with the player who curves going forward (engine.js steer; the user, 2026-12-03)
// back: C held on foot, the camera looks back (input.js FOOT_C); mouse: there is one, and it turns the camera (always on a
// computer; a phone puts it off, mobile.js phoneCamera, and so do the tests that drive a free cursor, game.js freeMouse)
// movedAt: when the mouse or a stick last turned the camera (performance.now()'s ms): it comes back behind by itself a while after
// arch: the architect's view (build mode, U or the Room tool: build.js archCam), high over the plot looking down, at archDist; turned
// with the arrows as ever, the cursor free; first person, put aside meanwhile, is kept in archFirst (and saved as it was). Never
// saved: a reload never starts in it (PLAN-construccion-realista §2.1)
// sens and invY: Ajustes' look sensitivity (×, 1 as made) and invert Y, for the mouse and the finger (settings.js lookSens, invertY;
// ROADMAP FASE 6, 1 and false with ?opcionesmenu=0)
export const CAM = { yaw: Math.PI / 4, pitch: 0.84, dist: 22, turn: 0, tilt: 0, zoom: 0, first: false, look: 0, view: 'shoulder', back: false, mouse: true, movedAt: -1e9, arch: false, archDist: 26, archFirst: false, sens: 1, invY: false };
export const ARCH = { min: 12, max: 48, pitch: 1.42, fov: 42 };
// The middle of the screen aims (the bow, a gun): in first person and over the shoulder with a mouse. What one uses, a door, a
// horse, a tree, is not chosen by it out of first person: it is what the character has in front (game.js inFront)
export const aimCenter = () => !CAM.arch && (CAM.first || (CAM.mouse && CAM.view === 'shoulder'));
// The mouse turns the camera, so it is caught and no cursor shows (input.js syncLook)
export const mouseLook = () => !CAM.arch && (CAM.first || CAM.mouse);
// The camera is close, inside what is round the player: no roof lifted, no wall cut away (first person and the shoulder)
export const closeView = () => !CAM.arch && (CAM.first || CAM.view === 'shoulder');
export const PITCH = { min: 0.07, max: 1.5 };
// The shoulder camera's tilt and reach (engine.js shoulder): its pitch is pitch0 - CAM.look × 0.85 (never under -0.55 nor over
// pitchMax), CAM.look kept within lookMin…lookMax, and on foot or riding it stands far × as far back. As made for the desktop
// (the arrows tilt it); a phone (mobile.js phoneCamera; the user, 2026-12-24: «at ground level, and a finger cannot tilt it»)
// puts it higher and a little farther back, and lets a finger tilt it from a little under the head to nearly straight down
export const SHOULDER = { pitch0: 0.12, pitchMax: 1.1, lookMin: -1.05, lookMax: 0.95, far: 1 };
export const LOOK = { min: -1.4, max: 1.2 };   // (from your own eyes: down to 80°, to see your own chest, legs and feet)
export const DIST = { min: 7, max: 46 };

// Mover la mirada con el ratón (dx, dy: lo que se ha movido, en píxeles)
const SENS = 0.0024;
export function lookBy(dx, dy) {
  const k = SENS * CAM.sens, ky = CAM.invY ? -k : k;
  CAM.yaw -= dx * k;
  if (dx || dy) CAM.movedAt = performance.now();
  // (the mouse camera: up and down tilt it; the shoulder one by its look, the high one by its pitch)
  if (CAM.first || (CAM.view === 'shoulder' && !CAM.arch)) CAM.look = Math.max(LOOK.min, Math.min(LOOK.max, CAM.look - dy * ky));
  else CAM.pitch = Math.max(PITCH.min, Math.min(PITCH.max, CAM.pitch + dy * ky));
}

// Dirección en el mundo (x, y de la rejilla) de un movimiento en pantalla: sx a la derecha, sy hacia abajo
export function screenToWorld(sx, sy) {
  const s = Math.sin(CAM.yaw), c = Math.cos(CAM.yaw);
  return [sx * c + sy * s, -sx * s + sy * c];
}
// Las personas miran hacia una de 8 vistas respecto a la pantalla: 'down' (de frente), 'front' (de frente en
// diagonal), 'side' (de perfil), 'back' (de espaldas en diagonal) y 'up' (de espaldas), y las de la izquierda
// son las de la derecha volteadas (flip). Sirven para saber hacia dónde mira quien no se está moviendo.
const VIEW8 = [['side', false], ['front', false], ['down', false], ['front', true], ['side', true], ['back', true], ['up', false], ['back', false]];
// Vista y volteo según hacia dónde se mueve en pantalla (sx, sy)
export function viewFor(sx, sy) {
  const k = ((Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) % 8) + 8) % 8;   // 0 derecha, 2 abajo, 4 izquierda, 6 arriba
  return VIEW8[k];
}
// Al revés: hacia dónde en pantalla (sx, sy) mira una vista
export function screenDirOf(view, flip) {
  const k = Math.max(0, VIEW8.findIndex(([v, f]) => v === view && f === !!flip)), a = (k * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
}

// Guardar y cargar la cámara con la partida
export const camToSave = () => ({ yaw: +CAM.yaw.toFixed(3), pitch: +CAM.pitch.toFixed(3), dist: +CAM.dist.toFixed(2), first: CAM.first || (CAM.arch && CAM.archFirst), look: +CAM.look.toFixed(3) });
export function camFromSave(c) {
  if (!c || typeof c !== 'object') return;
  if (Number.isFinite(c.yaw)) CAM.yaw = c.yaw;
  if (Number.isFinite(c.pitch)) CAM.pitch = Math.max(PITCH.min, Math.min(PITCH.max, c.pitch));
  if (Number.isFinite(c.dist)) CAM.dist = Math.max(DIST.min, Math.min(DIST.max, c.dist));
  CAM.first = !!c.first;
  if (Number.isFinite(c.look)) CAM.look = Math.max(LOOK.min, Math.min(LOOK.max, c.look));
}
