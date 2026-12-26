import type {Point2D} from './roadGraph';
import type {Facing} from './streetMotion';
import {unprojectHD, zoomHD, streetGrid} from './districtLayout';

// Move in the same basis that the camera draws. Resolve collisions in world space.
export function hdInput(x:number,y:number, distance:number,grid=streetGrid) {
  const speed=distance*grid.x/Math.max(1,Math.hypot(x,y));
  return unprojectHD(x*speed*zoomHD,y*speed*zoomHD,grid);
}
export function viewPose(from:Point2D,to:Point2D,previous:Facing,stride:number) {
  const dx=to[0]-from[0],dy=to[1]-from[1];
  const length=Math.hypot(dx,dy);
  if(length<1e-6) return {facing:previous,stride:0,moving:false};
  const facing:Facing=Math.abs(dx)+1e-6>=Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');
  return {facing,stride:stride+length,moving:true};
}
