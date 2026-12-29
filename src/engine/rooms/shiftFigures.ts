import { rect } from './roomPrimitives';

// Decorative half figures, anchored behind the counter or the table.
// No contact id, hit area, or additional scene update loop.
export function onDuty(x: number, y: number, role: 'desk' | 'bar' | 'guest') {
  const desk = role === 'desk';
  const guest = role === 'guest';
  const outline = '#251d29';
  const coat = desk ? '#385077' : guest ? '#42766b' : '#3e2933';
  const cuff = desk ? '#8baaca' : guest ? '#b07552' : '#f6e6c8';
  const hair = guest ? '#8d422c' : '#47323b';
  const skin = '#f1b17c';

  // Profile and forelock
  rect(x + 6, y + 2, 21, 24, outline);
  rect(x + 3, y + 6, 27, 14, outline);
  rect(x + 6, y + 5, 21, 14, hair);
  rect(x + 11, y + 11, 17, 11, skin);
  rect(x + 14, y + 9, 11, 4, '#ffcc92');
  rect(x + 24, y + 16, 6, 4, skin);
  rect(x + 21, y + 13, 3, 4, outline);
  rect(x + 19, y + 10, 6, 2, hair);
  rect(x + 14, y + 21, 12, 3, '#cf805e');
  rect(x + 8, y + 16, 4, 4, skin);
  if (desk) {
    rect(x + 2, y + 2, 27, 8, outline);
    rect(x + 5, y, 21, 6, '#2e4561');
    rect(x + 10, y + 8, 23, 3, '#1c2335');
    rect(x + 18, y + 3, 5, 4, '#dfdecc');
  } else if (guest) {
    rect(x, y + 11, 8, 17, outline);
    rect(x + 2, y + 13, 5, 13, hair);
    rect(x + 11, y + 19, 2, 4, '#ffd875');
  } else {
    rect(x + 3, y + 3, 13, 7, outline);
    rect(x + 8, y + 1, 11, 4, hair);
    rect(x + 9, y + 6, 12, 2, '#85554a');
  }

  rect(x + 4, y + 25, 24, 20, outline);
  rect(x + 1, y + 29, 30, 16, outline);
  rect(x + 6, y + 27, 20, 18, coat);
  rect(x + 13, y + 26, 9, 6, cuff);
  rect(x + 16, y + 29, 3, 13, desk ? outline : '#c55943');
  rect(x + 3, y + 30, 7, 13, cuff);
  rect(x + 25, y + 31, 6, 10, cuff);
  rect(x + 5, y + 39, 10, 5, cuff);
  rect(x + 14, y + 39, 7, 5, skin);
  rect(x + 29, y + 38, 6, 5, skin);
  if (desk) {
    rect(x + 10, y + 34, 5, 3, '#cfdee7');
    rect(x + 23, y + 29, 5, 2, '#f6dd9c');
  } else if (!guest) {
    rect(x + 12, y + 27, 12, 3, '#a52e3a');
    rect(x + 29, y + 25, 8, 13, '#789095');
    rect(x + 28, y + 28, 11, 2, '#f2f7ef');
    rect(x + 31, y + 22, 5, 4, '#c9d7ce');
  }
}
