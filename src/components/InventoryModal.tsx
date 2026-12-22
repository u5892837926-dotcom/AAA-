import React, { useState } from 'react';
import type { GameConfigBundle, GameState } from '../types/game';
import { formatMoney, getNetWorth } from '../engine/formatters';
import {
  getInventoryCapacity,
  getInventoryState,
  getUsedInventorySlots,
} from '../engine/inventoryEngine';

interface InventoryModalProps {
  state: GameState;
  config: GameConfigBundle;
  onUseItem: (itemId: string) => void;
  onBankDeposit: (amount: number) => void;
  onBankWithdraw: (amount: number) => void;
  onBankTakeLoan: (amount: number) => void;
  onBankRepayDebt: (amount: number) => void;
  onClose: () => void;
}

type AppTab = 'bag' | 'phone' | 'bank';

export const InventoryModal: React.FC<InventoryModalProps> = ({
  state,
  config,
  onUseItem,
  onBankDeposit,
  onBankWithdraw,
  onBankTakeLoan,
  onBankRepayDebt,
  onClose,
}) => {
  const [tab, setTab] = useState<AppTab>('bag');
  const [bankAmount, setBankAmount] = useState<number>(5000);

  const inv = getInventoryState(state);
  const used = getUsedInventorySlots(state, config);
  const capacity = getInventoryCapacity(state, config);
  const itemMap = new Map(config.items.map((i) => [i.id, i]));

  const activeTrends = state.activeTrends
    .map((at) => ({
      def: config.trends.find((t) => t.id === at.trendId),
      rem: at.remainingQuarters,
    }))
    .filter((x) => x.def);

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 760 }}>
        <div className="panel-heading">
          <span>🎒 随身背包与工具（{used}/{capacity} 格）</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className={`pixel-btn ${tab === 'bag' ? 'primary' : ''}`}
              onClick={() => setTab('bag')}
            >
              🎒 格子背包
            </button>
            <button
              className={`pixel-btn ${tab === 'phone' ? 'primary' : ''}`}
              onClick={() => setTab('phone')}
            >
              📱 智能手机
            </button>
            <button
              className={`pixel-btn ${tab === 'bank' ? 'primary' : ''}`}
              onClick={() => setTab('bank')}
            >
              💳 银行卡
            </button>
            <button className="pixel-btn" onClick={onClose}>
              ✕ 关闭
            </button>
          </div>
        </div>

        {inv.nicotineAddicted && (
          <div className="pixel-card" style={{ borderColor: 'var(--neon-red)', fontSize: 12 }}>
            🚬 <strong>已染上烟瘾</strong>：每季度未抽烟会额外增加 3 点压力（可前往产业区「中心医院」做戒烟门诊治愈）。
          </div>
        )}

        {tab === 'bag' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
              <span>钱包现金：<strong style={{ color: 'var(--neon-green)' }}>{formatMoney(state.cash)}</strong></span>
              <span>
                银行存款：<strong style={{ color: 'var(--neon-cyan)' }}>{formatMoney(inv.bankSavings)}</strong>
                {inv.bankFrozen && <span style={{ color: 'var(--neon-red)', marginLeft: 6 }}>[已冻结]</span>}
              </span>
            </div>

            <div className="inventory-grid">
              {inv.items.map((slot, idx) => {
                const def = itemMap.get(slot.itemId);
                if (!def) return null;
                const openTarget = def.effects?.openApp;
                return (
                  <div key={`${slot.itemId}_${idx}`} className="pixel-card inv-slot-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 18 }}>{def.icon}</span>
                      <span className="tag">
                        {slot.quantity > 1 ? `×${slot.quantity}` : def.category === 'loot' ? '赃物' : def.category === 'trash' ? '废品' : '1格'}
                      </span>
                    </div>
                    <strong style={{ fontSize: 12, color: 'var(--neon-amber)' }}>{def.name}</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', flex: 1 }}>
                      {def.id === 'cash_wallet'
                        ? `随身现金：${formatMoney(state.cash)}`
                        : def.id === 'bank_card'
                          ? `活期存款：${formatMoney(inv.bankSavings)}${inv.bankFrozen ? '（风控冻结中）' : ''}`
                          : def.description}
                    </div>
                    {def.category === 'consumable' && (
                      <button
                        className="pixel-btn primary"
                        onClick={() => onUseItem(def.id)}
                      >
                        使用
                      </button>
                    )}
                    {openTarget === 'phone' && (
                      <button className="pixel-btn primary" onClick={() => setTab('phone')}>
                        打开手机
                      </button>
                    )}
                    {openTarget === 'bank' && (
                      <button className="pixel-btn primary" onClick={() => setTab('bank')}>
                        打开网银
                      </button>
                    )}
                  </div>
                );
              })}

              {Array.from({ length: Math.max(0, capacity - used) }).map((_, i) => (
                <div key={`empty_${i}`} className="inv-empty-slot">
                  空格
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'phone' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="pixel-card">
              <strong style={{ color: 'var(--neon-cyan)' }}>📰 都市商业快讯（当季风口）</strong>
              {activeTrends.map(({ def, rem }) => (
                <div key={def!.id} style={{ marginTop: 6, fontSize: 12 }}>
                  <strong>🔥 {def!.name}</strong>（余 {rem} 季 · 收益 ×{def!.revenueMultiplier}）
                  <div style={{ color: 'var(--text-secondary)' }}>{def!.description}</div>
                </div>
              ))}
            </div>
            <div className="pixel-card" style={{ fontSize: 12 }}>
              <strong style={{ color: 'var(--neon-amber)' }}>📊 资产与股市备忘</strong>
              <div style={{ marginTop: 4 }}>
                当前净资产：{formatMoney(getNetWorth(state))} · 持有产业：{state.businesses.length} 项
              </div>
              <div style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
                提示：炒股与创业请前往「产业区 · CBD写字楼」；接外卖或生活减压请点地图边缘箭头切至「生活区」。
              </div>
            </div>
          </div>
        )}

        {tab === 'bank' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {inv.bankFrozen && (
              <div className="pixel-card" style={{ borderColor: 'var(--neon-red)', color: 'var(--neon-red)' }}>
                ⚠ 警方热度达「专案高压」，名下银行账户已被风控冻结！请先压低热度至 55 以下解冻。
              </div>
            )}
            <div className="stat-grid">
              <div className="stat-cell">
                <div className="stat-label">可用现金</div>
                <div className="stat-val" style={{ color: 'var(--neon-green)' }}>{formatMoney(state.cash)}</div>
              </div>
              <div className="stat-cell">
                <div className="stat-label">银行存款（季息 +2.5%）</div>
                <div className="stat-val" style={{ color: 'var(--neon-cyan)' }}>{formatMoney(inv.bankSavings)}</div>
              </div>
              <div className="stat-cell">
                <div className="stat-label">当前总负债</div>
                <div className="stat-val" style={{ color: 'var(--neon-magenta)' }}>{formatMoney(state.debt)}</div>
              </div>
              <div className="stat-cell">
                <div className="stat-label">快捷金额</div>
                <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                  {[1000, 5000, 20000, 50000].map((amt) => (
                    <button
                      key={amt}
                      className={`pixel-btn ${bankAmount === amt ? 'primary' : ''}`}
                      style={{ padding: '3px 6px', fontSize: 11 }}
                      onClick={() => setBankAmount(amt)}
                    >
                      {formatMoney(amt)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="pixel-btn primary" disabled={inv.bankFrozen} onClick={() => onBankDeposit(bankAmount)}>
                存入 {formatMoney(bankAmount)}
              </button>
              <button className="pixel-btn" disabled={inv.bankFrozen} onClick={() => onBankWithdraw(bankAmount)}>
                取出 {formatMoney(bankAmount)}
              </button>
              <button className="pixel-btn auto" disabled={inv.bankFrozen} onClick={() => onBankTakeLoan(bankAmount)}>
                申请贷款 {formatMoney(bankAmount)}
              </button>
              <button className="pixel-btn" onClick={() => onBankRepayDebt(bankAmount)}>
                偿还债务 {formatMoney(bankAmount)}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
