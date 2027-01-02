import { portraitAsset, retryPortrait } from '../street/paperPortrait';
import React, { useEffect, useState } from 'react';

interface PixelArtBoxProps {
  assetKey: string;
  label: string;
  badge?: string;
  compact?: boolean;
  eventHero?: boolean;
  tone?: 'cyan' | 'magenta' | 'amber' | 'green';
  moodClass?: 'mood-relaxed' | 'mood-tense' | 'mood-anxious' | 'mood-depressed';
  moodBadge?: string;
}

const TONE_PALETTE: Record<NonNullable<PixelArtBoxProps['tone']>, [string, string]> = {
  cyan: ['#2ae8dc', '#103444'],
  magenta: ['#ff3e8a', '#3d102a'],
  amber: ['#ffb703', '#3b2608'],
  green: ['#4ade80', '#0f3620'],
};

export const KNOWN_RASTER_PORTRAITS = new Set<string>([
  'portraits/protagonist/urban_village_youth',
  'portraits/protagonist/small_town_grind',
  'portraits/protagonist/demolition_heir',
  'portraits/protagonist/rich_second_gen',
  'portraits/protagonist/migrant_worker',
  'portraits/protagonist/night_market_heir',
  'portraits/protagonist/scrapyard_heir',
  'portraits/protagonist/short_drama_extra',
  'portraits/protagonist/compound_insider',
  'portraits/protagonist/mcn_reject',
  'portraits/protagonist/housekeeper_son',
  'portraits/protagonist/thief_apprentice',
  'portraits/protagonist/gambling_runner',
  'portraits/protagonist/counterfeit_apprentice',
  'portraits/protagonist/dock_smuggler_son',
  'portraits/protagonist/blackhat_script_kid',
  'portraits/protagonist/tycoon',
  'portraits/npcs/landlord',
  'portraits/npcs/partner',
  'portraits/npcs/district_cop',
  'portraits/npcs/underground_boss',
  'portraits/npcs/angel_investor',
  'portraits/npcs/old_classmate',
  'portraits/npcs/rival',
  'portraits/npcs/mystery_patron',
  'portraits/npcs/street_customer',
  'portraits/npcs/customer',
  'portraits/npcs/reporter',
  'portraits/npcs/old_thief',
  'portraits/npcs/auntie_wang',
  'portraits/npcs/dr_li',
  'portraits/npcs/brother_biao',
  'portraits/npcs/sister_hong',
  'portraits/npcs/station_master_liu',
  'portraits/npcs/master_sun',
  'portraits/npcs/manager_zhou',
  'portraits/npcs/captain_ma',
  'portraits/npcs/teacher_he',
  'portraits/npcs/old_hai',
  'portraits/npcs/director_zheng',
  'portraits/npcs/manager_fang',
  'portraits/npcs/heipi',
  'portraits/npcs/earring_bro',
  'portraits/npcs/fortune_chen',
  'portraits/npcs/coach_zhuang',
  'portraits/npcs/debt_collector',
  'portraits/npcs/rights_leader',
]);

export function hasRasterPortrait(assetKey: string): boolean {
  return KNOWN_RASTER_PORTRAITS.has(assetKey);
}

interface CharSpriteSpec {
  skyBg: string;
  leftGlow: string;
  rightGlow: string;
  skin: string;
  skinShade: string;
  hair: string;
  coat: string;
  coatShade: string;
  shirt: string;
  accessory?:
    | 'glasses'
    | 'sunglasses'
    | 'cop_cap'
    | 'flat_cap'
    | 'helmet'
    | 'pen'
    | 'gold_chain'
    | 'teacup'
    | 'scar'
    | 'apron'
    | 'trench'
    | 'milktea'
    | 'camera'
    | 'headset';
  smirk?: 'stern' | 'smile' | 'smug';
}

const CHAR_SPECS: Record<string, CharSpriteSpec> = {
  'portraits/protagonist/rich_second_gen': {
    skyBg: '#120d22',
    leftGlow: '#2ae8dc',
    rightGlow: '#ff3e8a',
    skin: '#ebc09a',
    skinShade: '#c6936c',
    hair: '#1f1628',
    coat: '#6b1634',
    coatShade: '#420d20',
    shirt: '#f1f5f9',
    accessory: 'gold_chain',
    smirk: 'smug',
  },
  'portraits/protagonist/migrant_worker': {
    skyBg: '#0c1520',
    leftGlow: '#2ae8dc',
    rightGlow: '#fb923c',
    skin: '#d49d73',
    skinShade: '#aa744e',
    hair: '#14171f',
    coat: '#f97316',
    coatShade: '#1e3a5f',
    shirt: '#334155',
    accessory: 'helmet',
    smirk: 'stern',
  },
  'portraits/protagonist/entrepreneur': {
    skyBg: '#0f1624',
    leftGlow: '#2ae8dc',
    rightGlow: '#ffb703',
    skin: '#e5b48c',
    skinShade: '#be8a62',
    hair: '#181c28',
    coat: '#334155',
    coatShade: '#1e293b',
    shirt: '#0f172a',
    accessory: 'pen',
    smirk: 'smile',
  },
  'portraits/protagonist/tycoon': {
    skyBg: '#090c18',
    leftGlow: '#ffb703',
    rightGlow: '#2ae8dc',
    skin: '#e2b189',
    skinShade: '#b8855d',
    hair: '#1e2433',
    coat: '#181e2c',
    coatShade: '#0d111a',
    shirt: '#7f1d1d',
    accessory: 'trench',
    smirk: 'smug',
  },
  'portraits/npcs/district_cop': {
    skyBg: '#0a1222',
    leftGlow: '#38bdf8',
    rightGlow: '#ef4444',
    skin: '#d9a47a',
    skinShade: '#b07b55',
    hair: '#333b4d',
    coat: '#172554',
    coatShade: '#0f172a',
    shirt: '#60a5fa',
    accessory: 'cop_cap',
    smirk: 'stern',
  },
  'portraits/npcs/underground_boss': {
    skyBg: '#160918',
    leftGlow: '#ff3e8a',
    rightGlow: '#0891b2',
    skin: '#cfa07a',
    skinShade: '#9e704c',
    hair: '#11131a',
    coat: '#18181b',
    coatShade: '#09090b',
    shirt: '#27272a',
    accessory: 'scar',
    smirk: 'stern',
  },
  'portraits/npcs/angel_investor': {
    skyBg: '#0a1324',
    leftGlow: '#38bdf8',
    rightGlow: '#f59e0b',
    skin: '#ebc19d',
    skinShade: '#c49670',
    hair: '#1c202b',
    coat: '#1e3a5f',
    coatShade: '#10233d',
    shirt: '#e2e8f0',
    accessory: 'glasses',
    smirk: 'smile',
  },
  'portraits/npcs/old_thief': {
    skyBg: '#0d1118',
    leftGlow: '#2ae8dc',
    rightGlow: '#f97316',
    skin: '#cfa27e',
    skinShade: '#9e7452',
    hair: '#64748b',
    coat: '#292524',
    coatShade: '#1c1917',
    shirt: '#44403c',
    accessory: 'flat_cap',
    smirk: 'smug',
  },
  'portraits/npcs/mystery_patron': {
    skyBg: '#090f18',
    leftGlow: '#2ae8dc',
    rightGlow: '#d97706',
    skin: '#dec0a4',
    skinShade: '#a68265',
    hair: '#94a3b8',
    coat: '#1e293b',
    coatShade: '#0f172a',
    shirt: '#334155',
    accessory: 'teacup',
    smirk: 'smile',
  },
  'portraits/npcs/customer': {
    skyBg: '#121320',
    leftGlow: '#2ae8dc',
    rightGlow: '#ffb703',
    skin: '#e7ba95',
    skinShade: '#c2906a',
    hair: '#1b1d28',
    coat: '#2563eb',
    coatShade: '#1d4ed8',
    shirt: '#f8fafc',
    accessory: 'milktea',
    smirk: 'smile',
  },
  'portraits/npcs/staff': {
    skyBg: '#0e141f',
    leftGlow: '#2ae8dc',
    rightGlow: '#f59e0b',
    skin: '#e0b38d',
    skinShade: '#b88862',
    hair: '#171923',
    coat: '#334155',
    coatShade: '#1e293b',
    shirt: '#475569',
    accessory: 'apron',
    smirk: 'stern',
  },
  'portraits/protagonist/night_market_heir': {
    skyBg: '#1c1008',
    leftGlow: '#fbbf24',
    rightGlow: '#ff3e8a',
    skin: '#dfad84',
    skinShade: '#b4815a',
    hair: '#1b1817',
    coat: '#9a3412',
    coatShade: '#7c2d12',
    shirt: '#fef3c7',
    accessory: 'apron',
    smirk: 'smile',
  },
  'portraits/protagonist/scrapyard_heir': {
    skyBg: '#0f1712',
    leftGlow: '#4ade80',
    rightGlow: '#f59e0b',
    skin: '#d6a27b',
    skinShade: '#a6744e',
    hair: '#27272a',
    coat: '#3f6212',
    coatShade: '#365314',
    shirt: '#475569',
    accessory: 'helmet',
    smirk: 'smug',
  },
  'portraits/protagonist/short_drama_extra': {
    skyBg: '#190b24',
    leftGlow: '#c084fc',
    rightGlow: '#ff3e8a',
    skin: '#ebc09b',
    skinShade: '#c6936c',
    hair: '#2e1065',
    coat: '#4c1d95',
    coatShade: '#2e1065',
    shirt: '#f8fafc',
    accessory: 'sunglasses',
    smirk: 'smile',
  },
  'portraits/protagonist/compound_insider': {
    skyBg: '#0b1220',
    leftGlow: '#38bdf8',
    rightGlow: '#94a3b8',
    skin: '#e5b790',
    skinShade: '#ba8964',
    hair: '#171b26',
    coat: '#1e293b',
    coatShade: '#0f172a',
    shirt: '#e2e8f0',
    accessory: 'glasses',
    smirk: 'stern',
  },
  'portraits/protagonist/mcn_reject': {
    skyBg: '#1b0b1a',
    leftGlow: '#ff3e8a',
    rightGlow: '#2ae8dc',
    skin: '#ecc29f',
    skinShade: '#c39470',
    hair: '#3b0764',
    coat: '#be185d',
    coatShade: '#831843',
    shirt: '#1e293b',
    accessory: 'camera',
    smirk: 'smile',
  },
  'portraits/protagonist/housekeeper_son': {
    skyBg: '#0a181b',
    leftGlow: '#2ae8dc',
    rightGlow: '#38bdf8',
    skin: '#e0b28c',
    skinShade: '#b5845f',
    hair: '#1b1d26',
    coat: '#0f766e',
    coatShade: '#134e4a',
    shirt: '#f1f5f9',
    accessory: 'pen',
    smirk: 'smile',
  },
  'portraits/protagonist/thief_apprentice': {
    skyBg: '#090b12',
    leftGlow: '#a855f7',
    rightGlow: '#2ae8dc',
    skin: '#d2a27d',
    skinShade: '#a17350',
    hair: '#18181b',
    coat: '#18181b',
    coatShade: '#09090b',
    shirt: '#3f3f46',
    accessory: 'flat_cap',
    smirk: 'smug',
  },
  'portraits/protagonist/gambling_runner': {
    skyBg: '#19080c',
    leftGlow: '#ef4444',
    rightGlow: '#ffb703',
    skin: '#dcab82',
    skinShade: '#ad7c55',
    hair: '#1c1917',
    coat: '#7f1d1d',
    coatShade: '#450a0a',
    shirt: '#0f172a',
    accessory: 'sunglasses',
    smirk: 'stern',
  },
  'portraits/protagonist/counterfeit_apprentice': {
    skyBg: '#0e1022',
    leftGlow: '#818cf8',
    rightGlow: '#ffb703',
    skin: '#dfc0a0',
    skinShade: '#b08e6e',
    hair: '#1e1b4b',
    coat: '#312e81',
    coatShade: '#1e1b4b',
    shirt: '#cbd5e1',
    accessory: 'glasses',
    smirk: 'smug',
  },
  'portraits/protagonist/dock_smuggler_son': {
    skyBg: '#081620',
    leftGlow: '#06b6d4',
    rightGlow: '#3b82f6',
    skin: '#cf9e76',
    skinShade: '#9f704b',
    hair: '#0f172a',
    coat: '#164e63',
    coatShade: '#083344',
    shirt: '#1e293b',
    accessory: 'scar',
    smirk: 'stern',
  },
  'portraits/protagonist/blackhat_script_kid': {
    skyBg: '#06120c',
    leftGlow: '#4ade80',
    rightGlow: '#2ae8dc',
    skin: '#e6c4a4',
    skinShade: '#b89474',
    hair: '#0f172a',
    coat: '#111827',
    coatShade: '#030712',
    shirt: '#065f46',
    accessory: 'headset',
    smirk: 'smug',
  },
  'portraits/npcs/auntie_wang': {
    skyBg: '#1c1008',
    leftGlow: '#fb923c',
    rightGlow: '#fbbf24',
    skin: '#deb089',
    skinShade: '#b3835d',
    hair: '#292524',
    coat: '#9a3412',
    coatShade: '#7c2d12',
    shirt: '#fef3c7',
    accessory: 'apron',
    smirk: 'smile',
  },
  'portraits/npcs/dr_li': {
    skyBg: '#081622',
    leftGlow: '#38bdf8',
    rightGlow: '#2ae8dc',
    skin: '#e9c4a6',
    skinShade: '#c29776',
    hair: '#1e293b',
    coat: '#e2e8f0',
    coatShade: '#94a3b8',
    shirt: '#0284c7',
    accessory: 'glasses',
    smirk: 'smile',
  },
  'portraits/npcs/brother_biao': {
    skyBg: '#18091a',
    leftGlow: '#ff3e8a',
    rightGlow: '#fbbf24',
    skin: '#d4a179',
    skinShade: '#a6744e',
    hair: '#09090b',
    coat: '#4c0519',
    coatShade: '#1f040b',
    shirt: '#18181b',
    accessory: 'sunglasses',
    smirk: 'smug',
  },
  'portraits/npcs/sister_hong': {
    skyBg: '#190814',
    leftGlow: '#f43f5e',
    rightGlow: '#2ae8dc',
    skin: '#ecc2a0',
    skinShade: '#c49470',
    hair: '#3b0764',
    coat: '#9f1239',
    coatShade: '#4c0519',
    shirt: '#1e1b4b',
    accessory: 'milktea',
    smirk: 'smug',
  },
  'portraits/npcs/station_master_liu': {
    skyBg: '#0c1622',
    leftGlow: '#38bdf8',
    rightGlow: '#facc15',
    skin: '#d5a076',
    skinShade: '#a8744c',
    hair: '#18181b',
    coat: '#eab308',
    coatShade: '#a16207',
    shirt: '#0369a1',
    accessory: 'helmet',
    smirk: 'smile',
  },
  'portraits/npcs/master_sun': {
    skyBg: '#0e1610',
    leftGlow: '#4ade80',
    rightGlow: '#f59e0b',
    skin: '#c89772',
    skinShade: '#986947',
    hair: '#94a3b8',
    coat: '#3f6212',
    coatShade: '#1a2e05',
    shirt: '#44403c',
    accessory: 'flat_cap',
    smirk: 'stern',
  },
  'portraits/npcs/manager_zhou': {
    skyBg: '#0b1322',
    leftGlow: '#fbbf24',
    rightGlow: '#38bdf8',
    skin: '#e2b793',
    skinShade: '#b88a66',
    hair: '#1e293b',
    coat: '#1e3a8a',
    coatShade: '#0f172a',
    shirt: '#f8fafc',
    accessory: 'pen',
    smirk: 'stern',
  },
  'portraits/npcs/captain_ma': {
    skyBg: '#091220',
    leftGlow: '#38bdf8',
    rightGlow: '#4ade80',
    skin: '#cf9b74',
    skinShade: '#9f6e49',
    hair: '#27272a',
    coat: '#1e3a5f',
    coatShade: '#0f172a',
    shirt: '#38bdf8',
    accessory: 'cop_cap',
    smirk: 'stern',
  },
  'portraits/npcs/teacher_he': {
    skyBg: '#0c1526',
    leftGlow: '#60a5fa',
    rightGlow: '#fbbf24',
    skin: '#e7bc97',
    skinShade: '#bf906a',
    hair: '#1f2937',
    coat: '#334155',
    coatShade: '#1e293b',
    shirt: '#e2e8f0',
    accessory: 'glasses',
    smirk: 'smile',
  },
  'portraits/npcs/old_hai': {
    skyBg: '#081720',
    leftGlow: '#06b6d4',
    rightGlow: '#f97316',
    skin: '#c5926b',
    skinShade: '#966542',
    hair: '#475569',
    coat: '#155e75',
    coatShade: '#083344',
    shirt: '#1e293b',
    accessory: 'scar',
    smirk: 'stern',
  },
  'portraits/npcs/director_zheng': {
    skyBg: '#12151e',
    leftGlow: '#fb923c',
    rightGlow: '#38bdf8',
    skin: '#daa882',
    skinShade: '#ad7c58',
    hair: '#334155',
    coat: '#475569',
    coatShade: '#1e293b',
    shirt: '#cbd5e1',
    accessory: 'helmet',
    smirk: 'smile',
  },
  'portraits/npcs/manager_fang': {
    skyBg: '#0b101d',
    leftGlow: '#fbbf24',
    rightGlow: '#2ae8dc',
    skin: '#e5ba96',
    skinShade: '#bc8e6a',
    hair: '#111827',
    coat: '#18181b',
    coatShade: '#09090b',
    shirt: '#f1f5f9',
    accessory: 'glasses',
    smirk: 'smug',
  },
  'portraits/npcs/heipi': {
    skyBg: '#16080b',
    leftGlow: '#ef4444',
    rightGlow: '#f59e0b',
    skin: '#b88662',
    skinShade: '#8a5b3b',
    hair: '#09090b',
    coat: '#18181b',
    coatShade: '#09090b',
    shirt: '#450a0a',
    accessory: 'gold_chain',
    smirk: 'stern',
  },
  'portraits/npcs/earring_bro': {
    skyBg: '#140c24',
    leftGlow: '#a855f7',
    rightGlow: '#2ae8dc',
    skin: '#e2b591',
    skinShade: '#b88864',
    hair: '#3b0764',
    coat: '#4c1d95',
    coatShade: '#2e1065',
    shirt: '#0f172a',
    accessory: 'headset',
    smirk: 'smug',
  },
  'portraits/npcs/fortune_chen': {
    skyBg: '#0c0d1f',
    leftGlow: '#818cf8',
    rightGlow: '#fbbf24',
    skin: '#dec0a4',
    skinShade: '#ae8a6c',
    hair: '#cbd5e1',
    coat: '#312e81',
    coatShade: '#1e1b4b',
    shirt: '#1e293b',
    accessory: 'teacup',
    smirk: 'smug',
  },
  'portraits/npcs/coach_zhuang': {
    skyBg: '#081912',
    leftGlow: '#4ade80',
    rightGlow: '#2ae8dc',
    skin: '#d29b72',
    skinShade: '#a46e48',
    hair: '#18181b',
    coat: '#065f46',
    coatShade: '#064e3b',
    shirt: '#34d399',
    accessory: 'milktea',
    smirk: 'smile',
  },
};

function buildCharacterPixelSvg(
  assetKey: string,
  label: string,
  accent: string,
  bg: string,
): string {
  const s: CharSpriteSpec = CHAR_SPECS[assetKey] ?? {
    skyBg: '#0d111c',
    leftGlow: accent,
    rightGlow: '#ff3e8a',
    skin: '#e2b28a',
    skinShade: '#b88862',
    hair: '#181c28',
    coat: '#26334d',
    coatShade: '#182133',
    shirt: bg,
    smirk: 'smile',
  };

  const extraHead: string[] = [];
  const extraBody: string[] = [];

  if (s.accessory === 'cop_cap') {
    extraHead.push(
      '<rect x="17" y="10" width="30" height="7" fill="#172554"/>',
      '<rect x="19" y="17" width="26" height="3" fill="#090d16"/>',
      '<rect x="29" y="11" width="6" height="4" fill="#fbbf24"/>',
    );
    extraBody.push(
      '<rect x="15" y="42" width="5" height="3" fill="#38bdf8"/>',
      '<rect x="44" y="42" width="5" height="3" fill="#38bdf8"/>',
      '<rect x="30" y="42" width="4" height="24" fill="#0f172a"/>',
    );
  } else if (s.accessory === 'flat_cap') {
    extraHead.push(
      '<rect x="18" y="11" width="28" height="7" fill="#3f3f46"/>',
      '<rect x="20" y="17" width="26" height="3" fill="#18181b"/>',
      '<rect x="24" y="34" width="16" height="2" fill="#94a3b8" opacity="0.6"/>',
    );
    extraBody.push(
      '<rect x="44" y="54" width="8" height="11" fill="#f8fafc"/>',
      '<rect x="46" y="57" width="4" height="5" fill="#ef4444"/>',
    );
  } else if (s.accessory === 'helmet') {
    extraHead.push(
      '<rect x="18" y="9" width="28" height="8" fill="#facc15"/>',
      '<rect x="16" y="15" width="32" height="3" fill="#eab308"/>',
    );
    extraBody.push(
      '<rect x="19" y="42" width="4" height="30" fill="#fef08a"/>',
      '<rect x="41" y="42" width="4" height="30" fill="#fef08a"/>',
      '<rect x="18" y="56" width="28" height="3" fill="#fef08a"/>',
    );
  } else if (s.accessory === 'glasses') {
    extraHead.push(
      '<rect x="22" y="24" width="8" height="5" fill="none" stroke="#94a3b8" stroke-width="1"/>',
      '<rect x="34" y="24" width="8" height="5" fill="none" stroke="#94a3b8" stroke-width="1"/>',
      '<rect x="30" y="26" width="4" height="1" fill="#94a3b8"/>',
    );
    extraBody.push(
      '<rect x="29" y="42" width="6" height="22" fill="#1d4ed8"/>',
      '<rect x="39" y="49" width="2" height="7" fill="#e2e8f0"/>',
    );
  } else if (s.accessory === 'scar') {
    extraHead.push(
      '<rect x="21" y="23" width="2" height="6" fill="#be123c"/>',
      '<rect x="23" y="29" width="2" height="3" fill="#be123c"/>',
    );
    extraBody.push(
      '<rect x="27" y="44" width="10" height="4" fill="#09090b"/>',
      '<rect x="29" y="45" width="3" height="2" fill="#2ae8dc" opacity="0.6"/>',
    );
  } else if (s.accessory === 'gold_chain') {
    extraBody.push(
      '<rect x="24" y="41" width="16" height="3" fill="#fbbf24"/>',
      '<rect x="26" y="44" width="12" height="2" fill="#f59e0b"/>',
      '<rect x="18" y="29" width="2" height="2" fill="#e2e8f0"/>',
    );
  } else if (s.accessory === 'pen' || s.accessory === 'trench') {
    extraBody.push(
      '<rect x="29" y="42" width="6" height="24" fill="#991b1b"/>',
      '<rect x="39" y="49" width="4" height="2" fill="#fbbf24"/>',
    );
  } else if (s.accessory === 'apron') {
    extraBody.push(
      '<rect x="20" y="46" width="24" height="28" fill="#15803d"/>',
      '<rect x="22" y="42" width="3" height="5" fill="#15803d"/>',
      '<rect x="39" y="42" width="3" height="5" fill="#15803d"/>',
      '<rect x="28" y="54" width="8" height="4" fill="#fef08a"/>',
    );
  } else if (s.accessory === 'teacup') {
    extraBody.push(
      '<rect x="38" y="56" width="10" height="8" fill="#67e8f9"/>',
      '<rect x="40" y="52" width="2" height="3" fill="#e2e8f0" opacity="0.6"/>',
      '<rect x="44" y="51" width="2" height="4" fill="#e2e8f0" opacity="0.5"/>',
    );
  } else if (s.accessory === 'milktea') {
    extraBody.push(
      '<rect x="42" y="52" width="8" height="12" fill="#fde68a"/>',
      '<rect x="42" y="50" width="8" height="2" fill="#f43f5e"/>',
      '<rect x="45" y="44" width="2" height="6" fill="#2ae8dc"/>',
    );
  } else if (s.accessory === 'sunglasses') {
    extraHead.push(
      '<rect x="22" y="24" width="8" height="5" fill="#090d16" stroke="#fbbf24" stroke-width="1"/>',
      '<rect x="34" y="24" width="8" height="5" fill="#090d16" stroke="#fbbf24" stroke-width="1"/>',
      '<rect x="30" y="26" width="4" height="1" fill="#fbbf24"/>',
      '<rect x="23" y="25" width="3" height="1" fill="#38bdf8" opacity="0.7"/>',
      '<rect x="35" y="25" width="3" height="1" fill="#38bdf8" opacity="0.7"/>',
    );
  } else if (s.accessory === 'camera') {
    extraBody.push(
      '<rect x="24" y="49" width="16" height="11" fill="#18181b" stroke="#2ae8dc" stroke-width="1"/>',
      '<rect x="29" y="51" width="6" height="6" fill="#38bdf8"/>',
      '<rect x="30" y="52" width="4" height="4" fill="#0f172a"/>',
    );
  } else if (s.accessory === 'headset') {
    extraHead.push(
      '<rect x="17" y="11" width="30" height="3" fill="#4ade80"/>',
      '<rect x="16" y="22" width="4" height="9" fill="#22c55e"/>',
      '<rect x="44" y="22" width="4" height="9" fill="#22c55e"/>',
      '<rect x="22" y="24" width="8" height="5" fill="#052e16" stroke="#4ade80" stroke-width="1"/>',
      '<rect x="34" y="24" width="8" height="5" fill="#052e16" stroke="#4ade80" stroke-width="1"/>',
    );
  }

  const mouthSvg =
    s.smirk === 'stern'
      ? '<rect x="28" y="34" width="8" height="2" fill="#7c4a33"/>'
      : s.smirk === 'smug'
        ? '<rect x="28" y="34" width="7" height="1" fill="#7c4a33"/><rect x="34" y="33" width="3" height="1" fill="#7c4a33"/>'
        : '<rect x="28" y="34" width="8" height="1" fill="#7c4a33"/><rect x="29" y="35" width="6" height="1" fill="#f8fafc" opacity="0.5"/>';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 80" shape-rendering="crispEdges">
    <rect width="64" height="80" fill="${s.skyBg}"/>
    <rect x="0" y="10" width="18" height="70" fill="#141a2b"/>
    <rect x="46" y="14" width="18" height="66" fill="#141a2b"/>
    <rect x="4" y="18" width="10" height="5" fill="${s.leftGlow}" opacity="0.65"/>
    <rect x="3" y="32" width="12" height="4" fill="${s.leftGlow}" opacity="0.35"/>
    <rect x="49" y="22" width="11" height="6" fill="${s.rightGlow}" opacity="0.65"/>
    <rect x="50" y="36" width="9" height="4" fill="${s.rightGlow}" opacity="0.4"/>
    <rect x="0" y="8" width="64" height="1" fill="#334155" opacity="0.5"/>
    <rect x="27" y="37" width="10" height="7" fill="${s.skinShade}"/>
    <rect x="13" y="42" width="38" height="38" fill="${s.coat}"/>
    <rect x="13" y="42" width="2" height="38" fill="${s.leftGlow}" opacity="0.7"/>
    <rect x="49" y="42" width="2" height="38" fill="${s.rightGlow}" opacity="0.6"/>
    <rect x="25" y="42" width="14" height="38" fill="${s.shirt}"/>
    <rect x="13" y="54" width="8" height="26" fill="${s.coatShade}" opacity="0.55"/>
    <rect x="43" y="54" width="8" height="26" fill="${s.coatShade}" opacity="0.55"/>
    ${extraBody.join('')}
    <rect x="20" y="16" width="24" height="22" fill="${s.skin}"/>
    <rect x="38" y="18" width="6" height="19" fill="${s.skinShade}" opacity="0.45"/>
    <rect x="19" y="24" width="2" height="5" fill="${s.skinShade}"/>
    <rect x="43" y="24" width="2" height="5" fill="${s.skinShade}"/>
    <rect x="19" y="12" width="26" height="9" fill="${s.hair}"/>
    <rect x="19" y="17" width="3" height="8" fill="${s.hair}"/>
    <rect x="42" y="17" width="3" height="8" fill="${s.hair}"/>
    <rect x="20" y="12" width="2" height="7" fill="${s.leftGlow}" opacity="0.45"/>
    <rect x="23" y="22" width="6" height="2" fill="#11131a"/>
    <rect x="35" y="22" width="6" height="2" fill="#11131a"/>
    <rect x="24" y="25" width="4" height="3" fill="#ffffff"/>
    <rect x="25" y="25" width="3" height="3" fill="#111520"/>
    <rect x="36" y="25" width="4" height="3" fill="#ffffff"/>
    <rect x="36" y="25" width="3" height="3" fill="#111520"/>
    <rect x="31" y="27" width="2" height="4" fill="${s.skinShade}"/>
    ${mouthSvg}
    ${extraHead.join('')}
    <title>${label}</title>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function resolvePortraitSrc(
  assetKey: string,
  label: string,
  tone: NonNullable<PixelArtBoxProps['tone']> = 'cyan',
): string {
  if (assetKey === 'npcs' && label.startsWith('portraits/npcs/')) return portraitAsset(label);
  if (hasRasterPortrait(assetKey)) {
    return portraitAsset(assetKey);
  }
  const [accent, bg] = TONE_PALETTE[tone];
  return buildCharacterPixelSvg(assetKey, label, accent, bg);
}

export const PixelArtBox: React.FC<PixelArtBoxProps> = ({
  assetKey,
  label,
  badge,
  compact = false,
  eventHero = false,
  tone = 'cyan',
  moodClass,
  moodBadge,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [assetKey]);

  const [accent, bg] = TONE_PALETTE[tone];
  const src =
    imgFailed || !hasRasterPortrait(assetKey)
      ? buildCharacterPixelSvg(assetKey, label, accent, bg)
      : portraitAsset(assetKey);

  return (
    <div
      className={`portrait-frame ${compact ? 'compact' : ''} ${eventHero ? 'event-hero' : ''} ${moodClass ?? ''}`}
    >
      <img
        key={assetKey}
        src={src}
        alt={label}
        onError={e => {
          if (!retryPortrait(e.currentTarget, assetKey) && !imgFailed) setImgFailed(true);
        }}
      />
      <div className="portrait-mood-fx" />
      <div className="portrait-corner tl" />
      <div className="portrait-corner tr" />
      {moodBadge && <span className="portrait-mood-pill">{moodBadge}</span>}
      <div className="portrait-tag">
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {label}
        </span>
        {badge && <span style={{ color: accent, flexShrink: 0 }}>{badge}</span>}
      </div>
    </div>
  );
};
