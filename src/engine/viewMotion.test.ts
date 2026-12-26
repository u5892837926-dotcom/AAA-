import {it,expect} from 'vitest';
import {hdInput,viewPose} from './viewMotion';
import {projectHD,roomGrid,streetGrid} from './districtLayout';
import {trySlideMoveHero} from './rpgWorld';

it.each([[1,0,'right'],[-1,0,'left'],[0,-1,'up'],[0,1,'down']] as const)('faces actual screen step %i %i',(x,y,facing)=>{
 for(const grid of [streetGrid,roomGrid]){
  const [a,b]=hdInput(x,y,1,grid);
  const [u,v]=projectHD(a,b,grid);
  expect(x?v:u).toBeCloseTo(0);
  expect(viewPose([0,0],[u,v],'up',0).facing).toBe(facing);
  expect(Math.hypot(...projectHD(...hdInput(1,1,1,grid),grid))).toBeCloseTo(Math.hypot(u,v));
 }
});
it('stops at a boundary and faces actual sliding direction',()=>{
 const p=trySlideMoveHero([1.8,10],-1,0);
 expect(viewPose([1.8,10],p,'left',8)).toEqual({moving:false,stride:0,facing:'left'});
 expect(viewPose(p,[1.8,11],'left',3)).toEqual({moving:true,stride:4,facing:'down'});
});
