// The coach stop's shelter (the village's, world/village.js SITES.coach_stop, and the ones players build: B › Outside), pure
// data: its id, the hours painted on its board (three/mill3d.js coachShelter) and the same ones the coach keeps (coach.js),
// and where one sits on its bench. ?viajerapido=0: the coach goes when asked, so the board says from when to when
import { apagada } from './opciones.js';

export const SHELTER = 'coach_shelter';
export const DEPARTS = [8, 12, 17];   // the local hours the coach leaves a stop (viajerapido)
export const DAY = [7, 21];           // the local hours it waits at the village's
const H = h => `${h}:00`;
export const signHours = () => (apagada('viajerapido') ? [`${H(DAY[0])} - ${H(DAY[1])}`] : DEPARTS.map(H));
// The bench, in the model (x: its right, z: its front): where it starts and ends, its middle line, and the two seats on it
export const BENCH = { x0: -1.15, x1: 0.4, z: -0.36, d: 0.2, top: 0.5, seats: [-0.8, -0.05] };
