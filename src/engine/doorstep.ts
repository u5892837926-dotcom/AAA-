import type {GameState,GameConfigBundle} from '../types/game';
import {getHomeAccessStatus} from './homeEngine';
import {addItemToInventory} from './inventoryEngine';

export const catalogue = {
  食品:['grocery_pack','soy_sauce','coffee'],
  日用品:['cap_mask','running_shoes','tea_gift_box'],
  电子产品:['walkie_talkie','pos_machine','camera','laptop'],
};

export function doorstep(state:GameState, config:GameConfigBundle, id:string, collect=false) {
  const parcels=state.doorstepParcels ?? [];
  const item=config.items.find(x=>x.id===id);
  const fail=(message:string)=>({ok:false,message,state});
  if(!item || !Object.values(catalogue).flat().includes(id)) return fail('商品已下架');
  if(!getHomeAccessStatus(state).allowed) return fail('请先在生活区确认租约');
  if(collect){
    const index=parcels.indexOf(id);
    if(index<0) return fail('没有待领包裹');
    const added=addItemToInventory(state,config,id);
    if(!added.ok) return fail(added.message);
    return {...added,state:{...added.state,doorstepParcels:parcels.filter((_,i)=>i!==index)}};
  }
  if(state.cash<item.price) return fail('余额不足');
  return {ok:true,message:item.name+'已送到家，请在出租屋领取',
    state:{...state,cash:state.cash-item.price,doorstepParcels:[...parcels,id]}};
}
