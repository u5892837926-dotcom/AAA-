const keys = new Set([
  "portraits/npcs/landlord",
  "portraits/npcs/partner",
  "portraits/npcs/district_cop",
  "portraits/npcs/underground_boss",
  "portraits/npcs/angel_investor",
  "portraits/npcs/old_classmate",
  "portraits/npcs/rival",
  "portraits/npcs/mystery_patron",
  "portraits/npcs/customer",
  "portraits/npcs/reporter",
  "portraits/npcs/old_thief",
  "portraits/npcs/auntie_wang",
  "portraits/npcs/dr_li",
  "portraits/npcs/brother_biao",
  "portraits/npcs/sister_hong",
  "portraits/npcs/station_master_liu",
  "portraits/npcs/master_sun",
  "portraits/npcs/manager_zhou",
  "portraits/npcs/captain_ma",
  "portraits/npcs/teacher_he",
  "portraits/npcs/old_hai",
  "portraits/npcs/director_zheng",
  "portraits/npcs/manager_fang",
  "portraits/npcs/heipi",
  "portraits/npcs/earring_bro",
  "portraits/npcs/fortune_chen",
  "portraits/npcs/coach_zhuang"
]);
export function portraitAsset(key: string) {
  return keys.has(key)
    ? './assets/' + key.replace('portraits/npcs/', 'portraits/paper/') + '.svg'
    : './assets/' + key + '.png';
}

// Retry once. A failed PNG still reaches the caller's existing placeholder.
export function retryPortrait(img: HTMLImageElement, key: string): boolean {
  if (!keys.has(key) || img.getAttribute('src') !== portraitAsset(key)) return false;
  img.src = './assets/' + key + '.png';
  return true;
}

export function setPortrait(img: HTMLImageElement, key: string) {
  img.onerror = () => { retryPortrait(img, key); };
  img.src = portraitAsset(key);
}
