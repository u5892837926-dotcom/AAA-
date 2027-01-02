import { retryPortrait } from '../street/paperPortrait';
import React, { useMemo, useRef, useState } from 'react';
import type { GameConfigBundle, GameState, MapId } from '../types/game';
import { pixelAudio } from '../engine/audio';
import { clamp, formatMoney, getNetWorth } from '../engine/formatters';
import { hasInventoryItem } from '../engine/inventoryEngine';
import {
  acceptPhoneCommission,
  buyPxxItem,
  buyTgBlackMarketItem,
  buyTgUndergroundIntel,
  claimArrivedDelivery,
  claimPhoneCommission,
  clearTgChatHistory,
  ensurePhoneState,
  getCommissionProgress,
  getPhoneContacts,
  getTgMonitoringStatus,
  inquireContact,
  runTgRecruitOrSettle,
  sendContactGift,
  TG_SECRET_PASSCODES,
  unlockHiddenTg,
} from '../engine/phoneEngine';
import { getTimeOfDayInfo } from '../engine/worldClock';
import { resolvePortraitSrc } from './PixelArtBox';

export type PhoneAppRoute = 'home' | 'pxx' | 'news' | 'hall' | 'contacts' | 'calc' | 'tg';
type TgSubTab = 'recruit' | 'blackmarket' | 'gray_tasks' | 'intel';

interface SmartphoneAppProps {
  state: GameState;
  config: GameConfigBundle;
  onApplyState: (nextState: GameState, toastMsg?: string) => void;
  onFocusLocation?: (locationId: string, mapId: MapId) => void;
}

const NEWS_TAG_COLOR: Record<string, string> = {
  trend_preview: '#2ae8dc',
  crackdown_warning: '#f87171',
  policy_change: '#fbbf24',
  npc_gossip: '#c084fc',
};

function evaluateSimpleCalc(expr: string): string {
  const cleaned = expr.replace(/[^0-9+\-*/.]/g, '');
  if (!cleaned) return '0';
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)([+\-*/])(-?\d+(?:\.\d+)?)$/);
  if (!match) {
    const single = Number(cleaned);
    return Number.isFinite(single) ? String(single) : 'ERR';
  }
  const a = Number(match[1]);
  const op = match[2];
  const b = Number(match[3]);
  if (op === '+') return String(Number((a + b).toFixed(4)));
  if (op === '-') return String(Number((a - b).toFixed(4)));
  if (op === '*') return String(Number((a * b).toFixed(4)));
  if (op === '/') return b === 0 ? 'ERR' : String(Number((a / b).toFixed(4)));
  return '0';
}

export const SmartphoneApp: React.FC<SmartphoneAppProps> = ({
  state,
  config,
  onApplyState,
  onFocusLocation,
}) => {
  const [route, setRoute] = useState<PhoneAppRoute>('home');
  const [tgTab, setTgTab] = useState<TgSubTab>('recruit');
  const [contactSearch, setContactSearch] = useState('');
  const [contactFaction, setContactFaction] = useState<'all' | 'civil' | 'official' | 'gray' | 'underground'>('all');
  const [intelPopup, setIntelPopup] = useState<string | null>(null);
  const [calcDisplay, setCalcDisplay] = useState('0');
  const [calcHolding, setCalcHolding] = useState(false);
  const [brokenPortraits, setBrokenPortraits] = useState<Record<string, boolean>>({});
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const phone = useMemo(() => ensurePhoneState(state, config), [state, config]);
  const itemMap = useMemo(() => new Map(config.items.map((i) => [i.id, i])), [config.items]);
  const contacts = useMemo(() => getPhoneContacts(state, config), [state, config]);
  const timeInfo = getTimeOfDayInfo(state.clockMinutes ?? 510);
  const netWorth = getNetWorth(state);
  const tgMonitor = getTgMonitoringStatus(state, phone);

  const activeTrends = state.activeTrends
    .map((at) => ({
      def: config.trends.find((t) => t.id === at.trendId),
      rem: at.remainingQuarters,
    }))
    .filter((x) => x.def);

  const hallCommissions = phone.commissions.filter((c) => c.channel === 'hall');
  const tgCommissions = phone.commissions.filter((c) => c.channel === 'tg');

  const filteredContacts = contacts.filter((entry) => {
    if (contactFaction !== 'all' && entry.npc.faction !== contactFaction) return false;
    if (!contactSearch.trim()) return true;
    const q = contactSearch.trim().toLowerCase();
    return (
      entry.npc.name.toLowerCase().includes(q) ||
      entry.npc.role.toLowerCase().includes(q) ||
      (entry.location?.name.toLowerCase().includes(q) ?? false)
    );
  });

  const startCalcLongPress = () => {
    longPressTriggeredRef.current = false;
    setCalcHolding(true);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setCalcHolding(false);
      pixelAudio.play('coin');
      const res = unlockHiddenTg(state, config, 'long_press');
      onApplyState(res.state, res.message);
      setRoute('tg');
    }, 650);
  };

  const cancelCalcLongPress = () => {
    setCalcHolding(false);
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCalcKey = (key: string) => {
    pixelAudio.play('click');
    if (key === 'C') {
      setCalcDisplay('0');
      return;
    }
    if (key === '⌫') {
      setCalcDisplay((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '=') {
      if ((TG_SECRET_PASSCODES as readonly string[]).includes(calcDisplay.trim())) {
        const res = unlockHiddenTg(state, config, 'passcode', calcDisplay.trim());
        onApplyState(res.state, res.message);
        setCalcDisplay('0');
        setRoute('tg');
        return;
      }
      setCalcDisplay(evaluateSimpleCalc(calcDisplay));
      return;
    }
    setCalcDisplay((prev) => {
      if (prev === '0' || prev === 'ERR') return key;
      if (prev.length >= 12) return prev;
      return prev + key;
    });
  };

  const hasMaotai = hasInventoryItem(state, 'maotai');
  const hasTea = hasInventoryItem(state, 'tea_gift_box');

  return (
    <div className="pixel-phone-wrap">
      <div className={`pixel-phone-shell ${route === 'tg' ? 'tg-mode' : ''}`}>
        {/* 顶部像素手机状态栏 */}
        <div className="pixel-phone-statusbar">
          <span>📶 5G · 第{phone.day}日</span>
          <strong style={{ letterSpacing: 1 }}>{timeInfo.hhmm}</strong>
          <span>
            {phone.pendingDeliveries.length > 0 ? `📦${phone.pendingDeliveries.length} ` : ''}
            🔋88%
          </span>
        </div>

        {/* App 导航条（非主屏显示返回） */}
        {route !== 'home' && (
          <div className="pixel-phone-navbar">
            <button
              type="button"
              className="pixel-btn"
              style={{ padding: '3px 8px', fontSize: 11 }}
              onClick={() => {
                pixelAudio.play('click');
                setRoute('home');
              }}
            >
              ◀ 主屏
            </button>
            <strong style={{ fontSize: 12, color: route === 'tg' ? '#f87171' : 'var(--neon-amber)' }}>
              {route === 'pxx' && '🛒 拼夕夕 · 每日闪购'}
              {route === 'news' && '📰 小城头条'}
              {route === 'hall' && '📋 接单大厅'}
              {route === 'contacts' && `👥 通讯录 (${contacts.length})`}
              {route === 'calc' && '🧮 科学计算器'}
              {route === 'tg' && '🔒 加密 TG（暗线）'}
            </strong>
            <span style={{ fontSize: 11, color: 'var(--neon-green)' }}>
              {formatMoney(state.cash)}
            </span>
          </div>
        )}

        {/* 屏幕主体内容 */}
        <div className="pixel-phone-screen">
          {/* 主屏：经典快讯备忘 + 5 个 App 像素图标 */}
          {route === 'home' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* 保留原简版智能手机的风口快讯与资产备忘 */}
              <div className="phone-widget-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--neon-cyan)', fontSize: 12 }}>📡 当季风口快讯</strong>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    净资产 <strong style={{ color: 'var(--neon-green)' }}>{formatMoney(netWorth)}</strong>
                  </span>
                </div>
                {activeTrends.map(({ def, rem }) => (
                  <div key={def!.id} style={{ fontSize: 11.5, marginTop: 4 }}>
                    🔥 <strong>{def!.name}</strong>（余 {rem} 季 · ×{def!.revenueMultiplier}）
                  </div>
                ))}
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                  持有产业：{state.businesses.length} 项 · 在途快递：{phone.pendingDeliveries.length} 件 · 热度：{state.stats.heat}
                </div>
              </div>

              {/* 5 个 App 桌面图标 */}
              <div className="phone-app-grid">
                <button
                  type="button"
                  className="phone-app-icon-btn"
                  onClick={() => {
                    pixelAudio.play('click');
                    setRoute('pxx');
                  }}
                >
                  <span className="phone-app-glyph" style={{ background: '#7f1d1d' }}>🛒</span>
                  <span className="phone-app-label">拼夕夕</span>
                  <span className="phone-app-badge">{phone.pxxShelf.length}件</span>
                </button>

                <button
                  type="button"
                  className="phone-app-icon-btn"
                  onClick={() => {
                    pixelAudio.play('click');
                    setRoute('news');
                  }}
                >
                  <span className="phone-app-glyph" style={{ background: '#1e3a5f' }}>📰</span>
                  <span className="phone-app-label">小城头条</span>
                  <span className="phone-app-badge">{phone.news.length}条</span>
                </button>

                <button
                  type="button"
                  className="phone-app-icon-btn"
                  onClick={() => {
                    pixelAudio.play('click');
                    setRoute('hall');
                  }}
                >
                  <span className="phone-app-glyph" style={{ background: '#14532d' }}>📋</span>
                  <span className="phone-app-label">接单大厅</span>
                  <span className="phone-app-badge">
                    {hallCommissions.filter((c) => c.status !== 'claimed').length}单
                  </span>
                </button>

                <button
                  type="button"
                  className="phone-app-icon-btn"
                  onClick={() => {
                    pixelAudio.play('click');
                    setRoute('contacts');
                  }}
                >
                  <span className="phone-app-glyph" style={{ background: '#4c1d95' }}>👥</span>
                  <span className="phone-app-label">通讯录</span>
                  <span className="phone-app-badge">{contacts.length}人</span>
                </button>

                {/* ⑤ 隐藏 TG：伪装成计算器图标（长按或进计算器输暗号解锁） */}
                <button
                  type="button"
                  className={`phone-app-icon-btn ${calcHolding ? 'holding' : ''}`}
                  title="普通计算器（听说长按或输暗号能进奇怪的频道…）"
                  onMouseDown={startCalcLongPress}
                  onMouseUp={cancelCalcLongPress}
                  onMouseLeave={cancelCalcLongPress}
                  onTouchStart={startCalcLongPress}
                  onTouchEnd={cancelCalcLongPress}
                  onClick={() => {
                    if (longPressTriggeredRef.current) return;
                    pixelAudio.play('click');
                    setRoute('calc');
                  }}
                >
                  <span className="phone-app-glyph" style={{ background: '#334155' }}>🧮</span>
                  <span className="phone-app-label">计算器</span>
                  {phone.tgUnlocked && tgMonitor.evidenceCount > 0 && (
                    <span className="phone-app-badge danger">!</span>
                  )}
                </button>
              </div>

              <div style={{ fontSize: 11, color: 'var(--text-secondary)', textAlign: 'center' }}>
                提示：拼夕夕次日到货 · 通讯录可直达全城 27 位熟人 · 长按计算器或输暗号进暗线
              </div>
            </div>
          )}

          {/* ① 拼夕夕：每日刷新 8-12 件、限购 1-3、价格 ±20%、售罄即无、次日到货 */}
          {route === 'pxx' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="phone-sub-banner">
                <span>今日货架 {phone.pxxShelf.length} 件（第 {phone.pxxShelfDay} 日刷新）· 价格波动 ±20% · 次日到货</span>
              </div>

              {phone.pendingDeliveries.length > 0 && (
                <div className="phone-widget-card" style={{ borderColor: 'var(--neon-cyan)' }}>
                  <strong style={{ fontSize: 11.5, color: 'var(--neon-cyan)' }}>
                    📦 快递物流（{phone.pendingDeliveries.length} 件）
                  </strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                    {phone.pendingDeliveries.map((order) => {
                      const def = itemMap.get(order.itemId);
                      const arrived = order.deliverOnDay <= phone.day;
                      return (
                        <div key={order.id} className="phone-inline-row">
                          <span style={{ fontSize: 11.5 }}>
                            {def?.icon ?? '📦'} {def?.name ?? order.itemId} ×{order.qty}
                            <span style={{ color: 'var(--text-secondary)', marginLeft: 6 }}>
                              {arrived ? '（已达快递柜）' : `（预计第 ${order.deliverOnDay} 日到货）`}
                            </span>
                          </span>
                          {arrived && (
                            <button
                              type="button"
                              className="pixel-btn primary"
                              style={{ padding: '2px 6px', fontSize: 10.5 }}
                              onClick={() => {
                                const res = claimArrivedDelivery(state, config, order.id);
                                onApplyState(res.state, res.message);
                              }}
                            >
                              签收
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="phone-list-scroll">
                {phone.pxxShelf.map((item) => {
                  const def = itemMap.get(item.itemId);
                  if (!def) return null;
                  const soldOut = item.stock <= 0;
                  const ownedNonStack =
                    !def.stackable &&
                    (hasInventoryItem(state, item.itemId) ||
                      phone.pendingDeliveries.some((d) => d.itemId === item.itemId));
                  return (
                    <div key={item.itemId} className={`phone-item-card ${soldOut ? 'soldout' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 17 }}>{def.icon}</span>
                          <div>
                            <strong style={{ fontSize: 12, color: item.rarity === 'rare' ? '#fbbf24' : '#f8fafc' }}>
                              {def.name}
                            </strong>
                            {item.rarity === 'rare' && (
                              <span className="tag" style={{ marginLeft: 4, borderColor: '#fbbf24', color: '#fbbf24' }}>
                                稀有
                              </span>
                            )}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <strong style={{ color: 'var(--neon-green)', fontSize: 12.5 }}>
                            {formatMoney(item.price)}
                          </strong>
                          <span
                            style={{
                              fontSize: 10,
                              marginLeft: 4,
                              color: item.discountPct <= 0 ? '#4ade80' : '#fb923c',
                            }}
                          >
                            {item.discountPct > 0 ? `+${item.discountPct}%` : `${item.discountPct}%`}
                          </span>
                        </div>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 5px' }}>
                        {def.description}
                      </div>
                      <div className="phone-inline-row">
                        <span style={{ fontSize: 11, color: soldOut ? '#f87171' : 'var(--text-secondary)' }}>
                          {soldOut ? '今日已售罄' : `限购剩 ${item.stock}/${item.maxLimit} 件`}
                        </span>
                        <button
                          type="button"
                          className={`pixel-btn ${soldOut || ownedNonStack ? '' : 'primary'}`}
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          disabled={soldOut || ownedNonStack || state.cash < item.price}
                          onClick={() => {
                            pixelAudio.play('coin');
                            const res = buyPxxItem(state, config, item.itemId);
                            onApplyState(res.state, res.message);
                          }}
                        >
                          {soldOut ? '售罄' : ownedNonStack ? '已持有' : '下单(次日达)'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ② 小城头条：每季 3-5 条 */}
          {route === 'news' && (
            <div className="phone-list-scroll">
              {phone.news.map((article) => (
                <div key={article.id} className="phone-item-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span
                      className="tag"
                      style={{
                        borderColor: NEWS_TAG_COLOR[article.category] ?? '#94a3b8',
                        color: NEWS_TAG_COLOR[article.category] ?? '#94a3b8',
                      }}
                    >
                      {article.tag}
                    </span>
                    <span style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>第 {article.turn} 季快讯</span>
                  </div>
                  <strong style={{ fontSize: 12.5, color: '#f8fafc', display: 'block', marginBottom: 4 }}>
                    {article.title}
                  </strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {article.body}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ③ 接单大厅：委托/悬赏 + 进度追踪 */}
          {route === 'hall' && (
            <div className="phone-list-scroll">
              {hallCommissions.map((comm) => {
                const prog = getCommissionProgress(state, comm);
                const pct =
                  comm.metric === 'heat_below'
                    ? prog.completed
                      ? 100
                      : clamp(Math.round((comm.targetValue / Math.max(1, prog.current)) * 100), 10, 95)
                    : clamp(Math.round((prog.current / Math.max(1, prog.target)) * 100), 0, 100);
                return (
                  <div key={comm.id} className="phone-item-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 12.5, color: 'var(--neon-amber)' }}>{comm.title}</strong>
                      <span className="tag legal">赏 {formatMoney(comm.rewardCash)}</span>
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      发布人：{comm.issuerName}
                      {comm.rewardRep ? ` · 声望 +${comm.rewardRep}` : ''}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#cbd5e1', margin: '4px 0 6px' }}>
                      {comm.description}
                    </div>
                    {comm.status === 'active' && (
                      <div style={{ marginBottom: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                          <span>任务进度</span>
                          <strong style={{ color: prog.completed ? '#4ade80' : '#fbbf24' }}>
                            {prog.label}
                          </strong>
                        </div>
                        <div className="vital-track" style={{ height: 7, marginTop: 3 }}>
                          <div
                            className="vital-fill"
                            style={{
                              width: `${pct}%`,
                              background: prog.completed ? '#22c55e' : '#38bdf8',
                            }}
                          />
                        </div>
                      </div>
                    )}
                    <div className="phone-inline-row">
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        状态：{comm.status === 'available' ? '待接单' : comm.status === 'active' ? '进行中' : '已领奖'}
                      </span>
                      {comm.status === 'available' && (
                        <button
                          type="button"
                          className="pixel-btn primary"
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() => {
                            pixelAudio.play('click');
                            const res = acceptPhoneCommission(state, config, comm.id);
                            onApplyState(res.state, res.message);
                          }}
                        >
                          接取委托
                        </button>
                      )}
                      {comm.status === 'active' && (
                        <button
                          type="button"
                          className={`pixel-btn ${prog.completed ? 'primary' : ''}`}
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          disabled={!prog.completed}
                          onClick={() => {
                            pixelAudio.play('coin');
                            const res = claimPhoneCommission(state, config, comm.id);
                            onApplyState(res.state, res.message);
                          }}
                        >
                          {prog.completed ? '领取赏金' : '追踪中'}
                        </button>
                      )}
                      {comm.status === 'claimed' && (
                        <span className="tag legal">✔ 已结清</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ④ 通讯录：全部 27 个 NPC 的头像/身份/好感/当前位置 + 约见/送礼/打听 */}
          {route === 'contacts' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  placeholder="搜姓名/身份/位置..."
                  className="phone-search-input"
                />
                {(['all', 'civil', 'official', 'gray', 'underground'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`pixel-btn ${contactFaction === f ? 'primary' : ''}`}
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                    onClick={() => setContactFaction(f)}
                  >
                    {f === 'all' ? '全27' : f === 'civil' ? '民间' : f === 'official' ? '官方' : f === 'gray' ? '灰产' : '地下'}
                  </button>
                ))}
              </div>

              {intelPopup && (
                <div className="phone-widget-card" style={{ borderColor: 'var(--neon-cyan)', fontSize: 11.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ color: 'var(--neon-cyan)' }}>💬 刚打听到的消息</strong>
                    <button
                      type="button"
                      className="pixel-btn"
                      style={{ padding: '1px 5px', fontSize: 10 }}
                      onClick={() => setIntelPopup(null)}
                    >
                      ✕
                    </button>
                  </div>
                  <div style={{ marginTop: 4 }}>{intelPopup}</div>
                </div>
              )}

              <div className="phone-list-scroll">
                {filteredContacts.map((entry) => {
                  const portraitSrc = resolvePortraitSrc('npcs', entry.npc.portraitKey);
                  const broken = brokenPortraits[entry.npc.id];
                  return (
                    <div key={entry.npc.id} className="phone-item-card">
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <div className="phone-avatar-box">
                          {portraitSrc && !broken ? (
                            <img
                              src={portraitSrc}
                              alt={entry.npc.name}
                              onError={e => {
                                if (retryPortrait(e.currentTarget, entry.npc.portraitKey)) return;
                                setBrokenPortraits((prev) => ({ ...prev, [entry.npc.id]: true }));
                              }}
                            />
                          ) : (
                            <span>👤</span>
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: 12, color: '#f8fafc' }}>{entry.npc.name}</strong>
                            <span style={{ fontSize: 11, color: entry.favorColor, fontWeight: 700 }}>
                              ♥ {entry.favorability} ({entry.favorLabel})
                            </span>
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                            {entry.npc.role} · 📍 {entry.location?.name ?? '城市巡游中'}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                        {entry.location && onFocusLocation && (
                          <button
                            type="button"
                            className="pixel-btn primary"
                            style={{ padding: '2px 7px', fontSize: 10.5 }}
                            onClick={() => {
                              pixelAudio.play('click');
                              onFocusLocation(entry.location!.id, entry.location!.mapId);
                            }}
                          >
                            📍 约见
                          </button>
                        )}
                        <button
                          type="button"
                          className="pixel-btn"
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                          disabled={entry.giftedThisTurn || (!hasMaotai && !hasTea && state.cash < 300)}
                          onClick={() => {
                            const mode = hasMaotai
                              ? 'maotai'
                              : hasTea
                                ? 'tea_gift_box'
                                : 'redpacket';
                            const res = sendContactGift(state, config, entry.npc.id, mode);
                            onApplyState(res.state, res.message);
                          }}
                        >
                          🎁 {entry.giftedThisTurn ? '已送礼' : hasMaotai ? '送茅台' : hasTea ? '送茶礼' : '送红包¥300'}
                        </button>
                        <button
                          type="button"
                          className="pixel-btn"
                          style={{ padding: '2px 7px', fontSize: 10.5 }}
                          disabled={entry.inquiredThisTurn}
                          onClick={() => {
                            const res = inquireContact(state, config, entry.npc.id);
                            if (res.ok) setIntelPopup(res.intel);
                            onApplyState(res.state, res.message);
                          }}
                        >
                          💬 {entry.inquiredThisTurn ? '已打听' : '打听'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ⑤ 伪装计算器（输入暗号 404 / 996 / 8888 按 = 进入隐藏 TG） */}
          {route === 'calc' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="phone-calc-screen">{calcDisplay}</div>
              <div className="phone-calc-grid">
                {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', 'C', '0', '⌫', '+', '='].map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      className={`pixel-btn phone-calc-key ${key === '=' ? 'primary eq' : ''}`}
                      onClick={() => handleCalcKey(key)}
                    >
                      {key}
                    </button>
                  ),
                )}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', textAlign: 'center' }}>
                便签涂鸦：M+ 暗号 404 / 996 / 8888 按「=」（或在主屏长按计算器图标）
              </div>
            </div>
          )}

          {/* ⑤ 隐藏 TG：黑灰招募结算 / 黑市道具 / 灰色委托 / 地下情报 + 监控预警 + 删记录 */}
          {route === 'tg' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                className="phone-widget-card"
                style={{
                  borderColor:
                    tgMonitor.level === 'critical'
                      ? '#ef4444'
                      : tgMonitor.level === 'elevated'
                        ? '#f59e0b'
                        : '#22c55e',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong
                    style={{
                      fontSize: 11.5,
                      color:
                        tgMonitor.level === 'critical'
                          ? '#f87171'
                          : tgMonitor.level === 'elevated'
                            ? '#fbbf24'
                            : '#4ade80',
                    }}
                  >
                    {tgMonitor.monitored ? '⚠ 监控预警' : '🔒 加密信道'} · 证据 {tgMonitor.evidenceCount} 条
                  </strong>
                  <button
                    type="button"
                    className="pixel-btn danger"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={() => {
                      pixelAudio.play('click');
                      const res = clearTgChatHistory(state, config);
                      onApplyState(res.state, res.message);
                    }}
                  >
                    🔥 删记录
                  </button>
                </div>
                <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 3 }}>{tgMonitor.label}</div>
              </div>

              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {([
                  ['recruit', '招募结算'],
                  ['blackmarket', '黑市道具'],
                  ['gray_tasks', '灰色委托'],
                  ['intel', '地下情报'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`pixel-btn ${tgTab === id ? 'danger' : ''}`}
                    style={{ padding: '3px 7px', fontSize: 11 }}
                    onClick={() => setTgTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tgTab === 'recruit' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="phone-item-card">
                    <strong style={{ fontSize: 12, color: '#fca5a5' }}>🕶 黑灰顶罪招募（替罪羊 +1）</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 6px' }}>
                      支付 ¥15,000 签一份暗契，出事多一道缓冲；留存聊天证据，热度上升。
                    </div>
                    <button
                      type="button"
                      className="pixel-btn danger"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      disabled={phone.tgRecruitTurn === state.turn || state.cash < 15000}
                      onClick={() => {
                        const res = runTgRecruitOrSettle(state, config, 'recruit_scapegoat');
                        onApplyState(res.state, res.message);
                      }}
                    >
                      {phone.tgRecruitTurn === state.turn ? '本季已走暗线' : '招募顶罪人手 (-¥15,000)'}
                    </button>
                  </div>

                  <div className="phone-item-card">
                    <strong style={{ fontSize: 12, color: '#fbbf24' }}>💸 灰黑暗账快速结算</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 6px' }}>
                      通过加密频道拆分一笔地下账款入袋（名下灰黑产业越多分润越高），会提高热度并留痕。
                    </div>
                    <button
                      type="button"
                      className="pixel-btn primary"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      disabled={phone.tgRecruitTurn === state.turn}
                      onClick={() => {
                        const res = runTgRecruitOrSettle(state, config, 'gray_settle');
                        onApplyState(res.state, res.message);
                      }}
                    >
                      {phone.tgRecruitTurn === state.turn ? '本季已结算' : '发起暗账结算'}
                    </button>
                  </div>
                </div>
              )}

              {tgTab === 'blackmarket' && (
                <div className="phone-list-scroll" style={{ maxHeight: 190 }}>
                  {phone.tgBlackMarketItems.map((entry) => {
                    const def = itemMap.get(entry.itemId);
                    if (!def) return null;
                    const soldOut = entry.stock <= 0;
                    const owned =
                      !def.stackable &&
                      (hasInventoryItem(state, entry.itemId) ||
                        phone.pendingDeliveries.some((d) => d.itemId === entry.itemId));
                    return (
                      <div key={entry.itemId} className="phone-item-card">
                        <div className="phone-inline-row">
                          <strong style={{ fontSize: 12, color: '#fca5a5' }}>
                            {def.icon} {def.name}
                          </strong>
                          <strong style={{ fontSize: 12, color: '#fbbf24' }}>{formatMoney(entry.price)}</strong>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 5px' }}>
                          {def.description}
                        </div>
                        <div className="phone-inline-row">
                          <span style={{ fontSize: 10.5, color: '#f87171' }}>拼夕夕禁售 · 暗线次日达</span>
                          <button
                            type="button"
                            className="pixel-btn danger"
                            style={{ padding: '2px 8px', fontSize: 11 }}
                            disabled={soldOut || owned || state.cash < entry.price}
                            onClick={() => {
                              const res = buyTgBlackMarketItem(state, config, entry.itemId);
                              onApplyState(res.state, res.message);
                            }}
                          >
                            {soldOut ? '已出清' : owned ? '已持有' : '暗市下单'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {tgTab === 'gray_tasks' && (
                <div className="phone-list-scroll" style={{ maxHeight: 190 }}>
                  {tgCommissions.map((comm) => {
                    const prog = getCommissionProgress(state, comm);
                    return (
                      <div key={comm.id} className="phone-item-card">
                        <div className="phone-inline-row">
                          <strong style={{ fontSize: 12, color: '#fca5a5' }}>{comm.title}</strong>
                          <span className="tag illegal">赏 {formatMoney(comm.rewardCash)}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '3px 0 5px' }}>
                          {comm.description}（{prog.label}）
                        </div>
                        <div className="phone-inline-row">
                          <span style={{ fontSize: 10.5, color: '#fbbf24' }}>
                            发布：{comm.issuerName} · 热度 +{comm.rewardHeat ?? 0}
                          </span>
                          {comm.status === 'available' && (
                            <button
                              type="button"
                              className="pixel-btn danger"
                              style={{ padding: '2px 8px', fontSize: 11 }}
                              onClick={() => {
                                const res = acceptPhoneCommission(state, config, comm.id);
                                onApplyState(res.state, res.message);
                              }}
                            >
                              接暗单
                            </button>
                          )}
                          {comm.status === 'active' && (
                            <button
                              type="button"
                              className={`pixel-btn ${prog.completed ? 'primary' : ''}`}
                              style={{ padding: '2px 8px', fontSize: 11 }}
                              disabled={!prog.completed}
                              onClick={() => {
                                const res = claimPhoneCommission(state, config, comm.id);
                                onApplyState(res.state, res.message);
                              }}
                            >
                              {prog.completed ? '结暗账' : '追踪中'}
                            </button>
                          )}
                          {comm.status === 'claimed' && <span className="tag gray">已结清</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {tgTab === 'intel' && (
                <div className="phone-item-card">
                  <strong style={{ fontSize: 12, color: '#c084fc' }}>🕵 地下情报订阅（¥1,800/季）</strong>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', margin: '4px 0 6px' }}>
                    向情报贩子购买片区临检风声与风口窗口，可小幅降热并减压（会在频道留下涉敏对话，用完记得删记录）。
                  </div>
                  <button
                    type="button"
                    className="pixel-btn primary"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    disabled={phone.tgIntelTurn === state.turn || state.cash < 1800}
                    onClick={() => {
                      const res = buyTgUndergroundIntel(state, config);
                      onApplyState(res.state, res.message);
                    }}
                  >
                    {phone.tgIntelTurn === state.turn ? '本季已购买情报' : '购买地下情报 (-¥1,800)'}
                  </button>
                </div>
              )}

              {/* TG 实时聊天记录（含涉敏取证标识） */}
              <div className="phone-tg-chatbox">
                <div style={{ fontSize: 10.5, color: '#94a3b8', marginBottom: 4 }}>
                  加密频道记录（带 [证据] 标记的高热度下可被取证）
                </div>
                {phone.tgMessages.slice(-6).map((m) => (
                  <div key={m.id} className={`phone-tg-msg ${m.incriminating ? 'incriminating' : ''}`}>
                    <strong style={{ color: m.sender === 'system' ? '#38bdf8' : '#fca5a5' }}>
                      {m.senderName}
                    </strong>
                    {m.incriminating && <span className="tg-evidence-pill">证据</span>}
                    ：{m.text}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 底部像素手机 Home 键 */}
        <div className="pixel-phone-chin">
          <button
            type="button"
            className="pixel-phone-home-btn"
            aria-label="返回手机主屏"
            onClick={() => {
              pixelAudio.play('click');
              setRoute('home');
            }}
          >
            ◯ HOME
          </button>
        </div>
      </div>
    </div>
  );
};
