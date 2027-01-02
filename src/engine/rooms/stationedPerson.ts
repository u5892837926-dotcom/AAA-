import { brush } from '../../street';
import { figure } from '../districtRenderer';
import type { InteriorRenderInput } from '../interiorRenderer';
import { rect, sandboxRoomActorBoost, shade } from './roomPrimitives';

const outfits = { triage: 'office_lady', duty: 'commuter_teal', reader: 'elder', trainee: 'student', bartender: 'commuter',
  teller: 'office_lady', scholar: 'student_amber', concierge: 'commuter_teal' } as const;

// These people never leave their furniture. Paint in its sorted layer, behind
// the glass and above the worktop, or between the bench back and the reader's book.
export function drawStationedPerson(
  g: CanvasRenderingContext2D, f: InteriorRenderInput, t: number,
  x: number, y: number, role: keyof typeof outfits,
) {
  const boost = sandboxRoomActorBoost(f.width, f.height);
  const seated = role === 'reader';
  const person = figure('walkers/' + outfits[role], f.npcs.length + 1, 0, 0,
    seated ? 'right' : 'down', false, t);
  g.save();
  g.translate(x, y);
  if (seated) {
    shade(5, 1, 27, 6, 0.44);
    // Lower the pelvis to the seat. Clip the standing legs, never squash the head.
    g.save();
    g.beginPath();
    g.rect(-26, -80, 52, 68);
    g.clip();
    g.translate(0, 9);
  } else {
    // Keep the head behind the sign and the lower torso behind the counter lip.
    g.beginPath();
    g.rect(-26, -82, 52, 66);
    g.clip();
  }
  g.save();
  g.scale(boost, boost);
  brush.person(person, f.npcs.length);
  g.restore();
  if (seated) {
    g.restore();
    for (const dx of [1, -10]) {
      rect(dx, -17, 15, 6, '#293244');
      rect(dx + 8, -15, 7, 14, '#293244');
      rect(dx + 9, -14, 4, 10, '#465469');
      rect(dx + 8, -4, 10, 5, '#211f28');
      rect(dx + 10, -2, 7, 1, '#b7a48d');
    }
    // Folded appointment sheet held across the lap.
    rect(3, -27, 18, 12, '#704b38');
    rect(4, -26, 7, 9, '#f9e9ca');
    rect(12, -27, 8, 10, '#fff7e1');
    rect(13, -25, 6, 2, '#4b8385');
    rect(5, -23, 5, 1, '#96816e');
    rect(1, -22, 5, 5, '#f3b778');
  } else if (role === 'concierge') {
    // Plum lapels, silk tie and a brass badge just above the reception desk.
    rect(-12, -34, 24, 18, '#38203b');
    rect(-6, -34, 12, 7, '#fdeacb');
    rect(-3, -33, 6, 4, '#9e304c');
    rect(-2, -29, 4, 8, '#b13b56');
    rect(5, -28, 7, 4, '#996444');
    rect(5, -28, 6, 2, '#ffdc8f');
  } else if (role === 'teller') {
    // Navy vest and scarf sit behind the glass and document slot.
    rect(-12, -33, 24, 17, '#324961');
    rect(-6, -33, 12, 6, '#e9eef2');
    rect(-3, -30, 6, 4, '#913747');
    rect(0, -26, 3, 5, '#913747');
    rect(6, -26, 5, 3, '#e6c48a');
  } else if (role === 'scholar') {
    // Reading glasses with a narrow bridge.
    for (const dx of [-9, 1]) {
      rect(dx, -49, 8, 5, '#332937');
      rect(dx + 1, -48, 6, 3, '#cbd6cb');
    }
    rect(-1, -48, 2, 1, '#332937');
  } else if (role === 'bartender') {
    // Burgundy waistcoat, white collar and a steel shaker above the counter.
    rect(-11, -33, 22, 16, '#502336');
    rect(-5, -33, 10, 5, '#fff0d5');
    rect(-3, -32, 7, 3, '#971c35');
    rect(9, -34, 7, 15, '#73848d');
    rect(10, -36, 5, 2, '#e3e2ce');
    rect(10, -31, 2, 8, '#d2dbd4');
    rect(6, -25, 8, 5, '#efb77c');
  } else if (role !== 'trainee') {
    const nurse = role === 'triage';
    const fabric = nurse ? '#f1f7ed' : '#294364';
    rect(-13, -36, 26, 20, fabric);
    rect(-15, -32, 4, 14, fabric);
    rect(11, -32, 4, 14, fabric);
    rect(-2, -32, 4, 10, nurse ? '#549c9f' : '#172840');
    rect(5, -29, 5, 3, nurse ? '#57989f' : '#edc478');
    rect(-12, -71, 24, 7, fabric);
    rect(-15, -65, 30, 3, nurse ? '#81b5b5' : '#182b43');
    const badge = nurse ? '#c14639' : '#efc15e';
    rect(-3, -69, 6, 2, badge);
    if (nurse) rect(-1, -71, 2, 6, badge);
  }
  g.restore();
}
