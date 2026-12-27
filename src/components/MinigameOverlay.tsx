import {rollCash} from './settlement';
import { createRoad, type Traffic } from './deliveryRoad';
import './deliveryRoad.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { pixelAudio } from '../engine/audio';
import { clamp, formatMoney } from '../engine/formatters';
import {
  MINIGAME_META,
  type MinigameLaunchSpec,
  type MinigamePlayOutcome,
  type MinigameSettlementReport,
} from '../engine/minigameEngine';

function CashTotal({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => rollCash(ref.current!, value), [value]);
  return <span ref={ref}>{formatMoney(value)}</span>;
}

interface MinigameOverlayProps {
  launch: MinigameLaunchSpec;
  speedMultiplier?: number;
  report: MinigameSettlementReport | null;
  onCompletePlay: (outcome: MinigamePlayOutcome) => void;
  onCloseReport: () => void;
}

interface TutorQuestion {
  mode: 'find_error' | 'match';
  prompt: string;
  options: string[];
  correctIdx: number;
}

const TUTOR_QUESTIONS: TutorQuestion[] = [
  {
    mode: 'find_error',
    prompt: '请点击下面有错别字或明显逻辑错误的一项：',
    options: ['刻舟求剑', '百闻不如一贱', '画蛇添足', '雪中送炭'],
    correctIdx: 1,
  },
  {
    mode: 'find_error',
    prompt: '初中数学随堂批改：点出算错的一题！',
    options: ['3² + 4² = 25', '√81 = 9', '2⁵ = 64', '(a+b)² = a²+2ab+b²'],
    correctIdx: 2,
  },
  {
    mode: 'find_error',
    prompt: '语文常识辨析：哪个作家作品对应写错了？',
    options: ['鲁迅《朝花夕拾》', '老舍《骆驼祥子》', '巴金《边城》', '朱自清《背影》'],
    correctIdx: 2,
  },
  {
    mode: 'find_error',
    prompt: '物理实验卷纠错：点出不成立的表达！',
    options: ['标准大气压约 101kPa', '水的沸点在高山更高', '真空不能传声', '串联电路电流处处相等'],
    correctIdx: 1,
  },
  {
    mode: 'match',
    prompt: '英语词汇快速配对：哪个翻译正确对应 “entrepreneur”？',
    options: ['街头巡警', '创业者 / 企业家', '外卖骑手', '物业队长'],
    correctIdx: 1,
  },
  {
    mode: 'find_error',
    prompt: '病句快诊：点出语义自相矛盾的一句！',
    options: ['今晚夜色真美', '全班同学几乎全部到了', '认真复习成绩进步快', '雨夜路滑小心慢行'],
    correctIdx: 1,
  },
  {
    mode: 'match',
    prompt: '心算速答：125 × 8 − 250 = ？',
    options: ['650', '750', '850', '900'],
    correctIdx: 1,
  },
  {
    mode: 'find_error',
    prompt: '化学批改：哪条公式元素符号写错了？',
    options: ['水 H₂O', '二氧化碳 CO₂', '氯化钠 NaCl', '氧气 O₃'],
    correctIdx: 3,
  },
];

const BARTEND_NOTES = [
  { key: 'Q', label: '琥珀朗姆', color: '#f59e0b' },
  { key: 'W', label: '青柠冻液', color: '#4ade80' },
  { key: 'E', label: '冰镇苏打', color: '#38bdf8' },
];

const COOK_STEPS = [
  { key: '1', label: '下主料(鱿鱼/河粉)', color: '#fb923c' },
  { key: '2', label: '撒葱花辣椒粉', color: '#ef4444' },
  { key: '3', label: '淋秘制烧烤酱', color: '#fbbf24' },
];

export const MinigameOverlay: React.FC<MinigameOverlayProps> = ({
  launch,
  speedMultiplier = 1,
  report,
  onCompletePlay,
  onCloseReport,
}) => {
  const meta = MINIGAME_META[launch.minigameId];
  const [timeLeft, setTimeLeft] = useState<number>(meta.durationSec);
  const [score, setScore] = useState<number>(12);
  const [combo, setCombo] = useState<number>(0);
  const [floatTip, setFloatTip] = useState<string>('');
  const endedRef = useRef(false);
  const scoreRef = useRef(12);
  const nearMissRef = useRef(0);
  const greedyRef = useRef(false);

  scoreRef.current = score;

  const addScore = useCallback((delta: number, tip?: string, bumpCombo?: boolean) => {
    setScore((prev) => {
      const next = clamp(prev + delta, 0, 100);
      scoreRef.current = next;
      return next;
    });
    if (bumpCombo === true) setCombo((c) => c + 1);
    else if (bumpCombo === false) setCombo(0);
    if (tip) setFloatTip(tip);
  }, []);

  const finishOnce = useCallback(
    (outcome: MinigamePlayOutcome) => {
      if (endedRef.current) return;
      endedRef.current = true;
      onCompletePlay(outcome);
    },
    [onCompletePlay],
  );

  // Global 30s countdown clock (stops immediately when report shown or completed)
  useEffect(() => {
    if (report) return;
    const iv = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(iv);
          finishOnce({
            score: scoreRef.current,
            nearMissCount: nearMissRef.current,
            greedyBonus: greedyRef.current,
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [report, finishOnce]);

  // ========== 1. THIEF STATE ==========
  const [stealPct, setStealPct] = useState(0);
  const [thiefHolding, setThiefHolding] = useState(false);
  const [npcState, setNpcState] = useState<'calm' | 'warning' | 'looking'>('calm');

  useEffect(() => {
    if (launch.minigameId !== 'thief' || report) return;
    let phaseTimer = 0;
    const tick = window.setInterval(() => {
      phaseTimer += 100;
      setNpcState((cur) => {
        if (cur === 'calm' && phaseTimer >= 1800) {
          phaseTimer = 0;
          return 'warning';
        }
        if (cur === 'warning' && phaseTimer >= 1100) {
          phaseTimer = 0;
          return 'looking';
        }
        if (cur === 'looking' && phaseTimer >= 1000) {
          phaseTimer = 0;
          return 'calm';
        }
        return cur;
      });
    }, 100);
    return () => window.clearInterval(tick);
  }, [launch.minigameId, report]);

  useEffect(() => {
    if (launch.minigameId !== 'thief' || report) return;
    const iv = window.setInterval(() => {
      if (!thiefHolding) return;
      if (npcState === 'looking') {
        pixelAudio.play('click');
        finishOnce({ score: Math.max(15, scoreRef.current), caught: true });
        return;
      }
      setStealPct((p) => {
        const np = Math.min(130, p + 4.5 * speedMultiplier);
        if (np > 100) greedyRef.current = true;
        const nextScore = Math.min(98, Math.round(15 + np * 0.65));
        scoreRef.current = nextScore;
        setScore(nextScore);
        return np;
      });
    }, 90);
    return () => window.clearInterval(iv);
  }, [launch.minigameId, thiefHolding, npcState, report, speedMultiplier, finishOnce]);

  // ========== 2. SECURITY CCTV GRID ==========
  const [camCursor, setCamCursor] = useState(0);
  const [threatCell, setThreatCell] = useState(2);

  useEffect(() => {
    if (launch.minigameId !== 'security' || report) return;
    const iv = window.setInterval(() => {
      setThreatCell(Math.floor(Math.random() * 6));
    }, Math.round(2300 / speedMultiplier));
    return () => window.clearInterval(iv);
  }, [launch.minigameId, speedMultiplier, report]);

  const triggerSecurityLock = useCallback(
    (idx = camCursor) => {
      if (idx === threatCell) {
        pixelAudio.play('coin');
        addScore(18, '🎯 监控精准锁定！连击+1', true);
        setThreatCell(Math.floor(Math.random() * 6));
      } else {
        pixelAudio.play('click');
        addScore(-4, '误报空格，再盯仔细点！', false);
      }
    },
    [camCursor, threatCell, addScore],
  );

  // ========== 3. DELIVERY HIGHWAY CANVAS ==========
  const deliveryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const laneRef = useRef(1);
  const boostBar=useRef<HTMLProgressElement>(null);
  const boostTime=useRef<HTMLElement>(null);
  const dashTimerRef = useRef(0);

  useEffect(() => {
    if (launch.minigameId !== 'delivery' || report) return;
    const canvas = deliveryCanvasRef.current;
    if (!canvas) return;
    const obs:Traffic[]=[];
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const paint=createRoad(ctx);
    let impact=0,serial=0;
    let spawnAccum = 0;
    let last = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (dashTimerRef.current > 0) dashTimerRef.current = Math.max(0, dashTimerRef.current - dt);

      const speedMult = (dashTimerRef.current > 0 ? 1.9 : 1.0) * speedMultiplier;
      spawnAccum += dt;
      const interval = launch.deliveryZone === 'upscale_residence' ? 0.65 : 0.85;
      if (spawnAccum >= interval) {
        spawnAccum = 0;
        obs.push({
          kind:[2,3,1,4][serial++%4],
          x: 680,
          lane: Math.floor(Math.random() * 3),
          passed: false,
          speed: 240 + Math.random() * 90,
          isGreenZone: Math.random() < 0.25,
        });
      }

      const heroX = 110;
      const heroLane = laneRef.current;

      for (let i = obs.length - 1; i >= 0; i--) {
        const o = obs[i];
        o.x -= o.speed * speedMult * dt;
        if (!o.passed && o.x <= heroX + 26 && o.x >= heroX - 28) {
          if (o.lane === heroLane) {
            o.passed = true;
            if (o.isGreenZone) {
              pixelAudio.play('coin');
              addScore(11, '⚡ 绿灯加速带！派送加速', true);
            } else {
              pixelAudio.play('click');
              impact=.45;
              addScore(-10, '💥 剐蹭减速 (-10)', false);
            }
          } else if (!o.isGreenZone && Math.abs(o.lane - heroLane) === 1 && o.x <= heroX + 12) {
            o.passed = true;
            nearMissRef.current += 1;
            pixelAudio.play('coin');
            addScore(13, `⚡ NEAR MISS 擦车超车 x${nearMissRef.current}! (+赏金)`, true);
          }
        }
        if (o.x < -60) obs.splice(i, 1);
      }

      // Passive ride points
      scoreRef.current = clamp(scoreRef.current + dt * 2.2 * speedMult, 0, 100);
      setScore(Math.round(scoreRef.current));

      // Keep collisions, scoring and the race clock in the original simulation coordinates.
      impact=Math.max(0,impact-dt);
      const dash=dashTimerRef.current;
      paint(dt,speedMult,obs,heroLane,dash,impact);
      if(boostBar.current)boostBar.current.value=dash||.8;
      if(boostTime.current)boostTime.current.textContent=dash?dash.toFixed(1)+' s':'就绪';
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [launch.minigameId, launch.deliveryZone, speedMultiplier, report, addScore]);

  // ========== 4. CLEANER WIPING SPOTS ==========
  const [spots, setSpots] = useState<Array<{ id: number; x: number; y: number; icon: string }>>(() =>
    Array.from({ length: 7 }, (_, i) => ({
      id: i + 1,
      x: 12 + ((i * 23) % 76),
      y: 18 + ((i * 29) % 64),
      icon: i % 3 === 0 ? '🛢️' : i % 3 === 1 ? '🗑️' : '🦠',
    })),
  );

  const wipeSpot = useCallback(
    (id: number) => {
      pixelAudio.play('coin');
      addScore(9, '✨ 干净利落！Combo 持续攀升', true);
      setSpots((prev) => {
        const rem = prev.filter((s) => s.id !== id);
        if (rem.length > 0) return rem;
        const base = Date.now();
        return Array.from({ length: 7 }, (_, i) => ({
          id: base + i,
          x: 10 + Math.random() * 80,
          y: 16 + Math.random() * 68,
          icon: i % 2 === 0 ? '🛢️' : '🗑️',
        }));
      });
    },
    [addScore],
  );

  // ========== 5 & 9. BARTENDER / NIGHT HELPER RHYTHM ==========
  const [recipeSeq, setRecipeSeq] = useState<number[]>([0, 1, 2]);
  const [recipeCursor, setRecipeCursor] = useState<number>(0);
  const [barNeedle, setBarNeedle] = useState<number>(15);

  useEffect(() => {
    if ((launch.minigameId !== 'bartender' && launch.minigameId !== 'night_helper') || report) {
      return;
    }
    let dir = 1;
    const iv = window.setInterval(() => {
      setBarNeedle((p) => {
        const np = p + dir * 4.2 * speedMultiplier;
        if (np >= 96) {
          dir = -1;
          return 96;
        }
        if (np <= 4) {
          dir = 1;
          return 4;
        }
        return np;
      });
    }, 45);
    return () => window.clearInterval(iv);
  }, [launch.minigameId, speedMultiplier, report]);

  const pressStepKey = useCallback(
    (idx: number) => {
      if (recipeCursor >= recipeSeq.length) return;
      if (recipeSeq[recipeCursor] === idx) {
        pixelAudio.play('click');
        const nextC = recipeCursor + 1;
        setRecipeCursor(nextC);
        addScore(6, nextC >= recipeSeq.length ? '🔥 备料齐活！快卡中绿区出杯/出锅！' : '配料准确 +6！');
      } else {
        pixelAudio.play('click');
        addScore(-3, '拿错原料了！按高亮顺序点', false);
      }
    },
    [recipeCursor, recipeSeq, addScore],
  );

  const strikeGauge = useCallback(() => {
    if (recipeCursor < recipeSeq.length) {
      addScore(-2, '先把 3 步备料点齐才能出餐！', false);
      return;
    }
    const inGreen = barNeedle >= 36 && barNeedle <= 64;
    if (inGreen) {
      pixelAudio.play('coin');
      addScore(22, '✨ 黄金火候/完美摇杯！大客户疯狂打赏 +22', true);
    } else {
      pixelAudio.play('click');
      addScore(8, '火候勉强过关 +8（卡进绿区更高分）', false);
    }
    setRecipeCursor(0);
    setRecipeSeq([
      Math.floor(Math.random() * 3),
      Math.floor(Math.random() * 3),
      Math.floor(Math.random() * 3),
    ]);
  }, [recipeCursor, recipeSeq.length, barNeedle, addScore]);

  // ========== 6. CLUB BOUNCER ==========
  const [attacker, setAttacker] = useState<{ side: 'left' | 'right'; state: 'rush' | 'stunned' }>({
    side: 'left',
    state: 'rush',
  });

  const blockDirection = useCallback(
    (dir: 'left' | 'right') => {
      if (attacker.state !== 'rush') return;
      if (attacker.side === dir) {
        pixelAudio.play('click');
        setAttacker((a) => ({ ...a, state: 'stunned' }));
        addScore(8, '🛡️ 格挡成功！趁硬直按 Space / 点反推！');
      } else {
        addScore(-5, '防反方向错了！看准红闪来向', false);
      }
    },
    [attacker, addScore],
  );

  const shoveAttacker = useCallback(() => {
    if (attacker.state !== 'stunned') {
      addScore(-4, '对方还没被格挡出硬直，别乱推！', false);
      return;
    }
    pixelAudio.play('coin');
    addScore(15, '💥 反手推离全场！连击+1', true);
    setAttacker({ side: Math.random() < 0.5 ? 'left' : 'right', state: 'rush' });
  }, [attacker.state, addScore]);

  // ========== 7. HOME TUTOR ==========
  const [qIdx, setQIdx] = useState(0);
  const currentQuestion = TUTOR_QUESTIONS[qIdx % TUTOR_QUESTIONS.length];

  const answerTutor = (optIdx: number) => {
    if (optIdx === currentQuestion.correctIdx) {
      pixelAudio.play('coin');
      addScore(18, '📝 精准批改！家长满意打赏', true);
    } else {
      pixelAudio.play('click');
      addScore(-6, '这题判断反了，再看仔细些！', false);
    }
    setQIdx((i) => i + 1);
  };

  // ========== 8. NIGHT DRIVER BALANCE ==========
  const [bubbleX, setBubbleX] = useState(0);
  const [accelerating, setAccelerating] = useState(false);

  useEffect(() => {
    if (launch.minigameId !== 'night_driver' || report) return;
    const iv = window.setInterval(() => {
      setBubbleX((b) => {
        const sway = (Math.random() - 0.5) * (accelerating ? 22 : 14) * speedMultiplier;
        const nb = clamp(b + sway, -95, 95);
        const calm = Math.abs(nb) <= 35;
        scoreRef.current = clamp(
          scoreRef.current + (calm ? (accelerating ? 1.85 : 1.15) : -0.7),
          0,
          100,
        );
        setScore(Math.round(scoreRef.current));
        return nb;
      });
    }, 180);
    return () => window.clearInterval(iv);
  }, [launch.minigameId, accelerating, speedMultiplier, report]);

  // Global keyboard bindings for active minigame
  useEffect(() => {
    if (report) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === ' ') e.preventDefault();

      if (launch.minigameId === 'thief' && k === ' ') {
        setThiefHolding(true);
      } else if (launch.minigameId === 'security') {
        if (k === 'a' || k === 'arrowleft') setCamCursor((c) => Math.max(0, c - 1));
        else if (k === 'd' || k === 'arrowright') setCamCursor((c) => Math.min(5, c + 1));
        else if (k === 'w' || k === 'arrowup') setCamCursor((c) => (c >= 3 ? c - 3 : c));
        else if (k === 's' || k === 'arrowdown') setCamCursor((c) => (c < 3 ? c + 3 : c));
        else if (k === ' ') triggerSecurityLock();
      } else if (launch.minigameId === 'delivery') {
        if (k === 'w' || k === 'arrowup') laneRef.current = Math.max(0, laneRef.current - 1);
        else if (k === 's' || k === 'arrowdown') laneRef.current = Math.min(2, laneRef.current + 1);
        else if (k === ' ') dashTimerRef.current = 0.8;
      } else if (launch.minigameId === 'bartender') {
        if (k === 'q') pressStepKey(0);
        else if (k === 'w') pressStepKey(1);
        else if (k === 'e') pressStepKey(2);
        else if (k === ' ') strikeGauge();
      } else if (launch.minigameId === 'night_helper') {
        if (k === '1') pressStepKey(0);
        else if (k === '2') pressStepKey(1);
        else if (k === '3') pressStepKey(2);
        else if (k === ' ') strikeGauge();
      } else if (launch.minigameId === 'club_bouncer') {
        if (k === 'a' || k === 'arrowleft') blockDirection('left');
        else if (k === 'd' || k === 'arrowright') blockDirection('right');
        else if (k === ' ') shoveAttacker();
      } else if (launch.minigameId === 'night_driver') {
        if (k === 'a' || k === 'arrowleft') setBubbleX((b) => clamp(b - 18, -95, 95));
        else if (k === 'd' || k === 'arrowright') setBubbleX((b) => clamp(b + 18, -95, 95));
        else if (k === 'w' || k === 'arrowup') setAccelerating(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (launch.minigameId === 'thief' && k === ' ') setThiefHolding(false);
      if (launch.minigameId === 'night_driver' && (k === 'w' || k === 'arrowup')) {
        setAccelerating(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    launch.minigameId,
    report,
    triggerSecurityLock,
    pressStepKey,
    strikeGauge,
    blockDirection,
    shoveAttacker,
  ]);

  if (launch.minigameId === 'delivery') {
    return (
      <div className="ride-stage" role="dialog" aria-modal="true" aria-label={meta.title}>
        {report ? (
          <section className="ride-receipt minigame-report-card">
            <small>东桥快送　/　派送回执</small>
            <div className="ride-grade">{report.grade}</div>
            <h2>{report.headline}</h2>
            <p>{report.streetRideDetail ?? (report.skipped ? '已跳过骑行 · B 档 ×1.0' : report.subline)}</p>
            <div className="ride-pay"><CashTotal value={report.cashDelta}/></div>
            <div className="settlement-lines">
              <span>职业经验 <b>+{report.xpGained}</b></span>
              <span>口碑 <b>{report.legalReputationDelta > 0 ? '+' : ''}{report.legalReputationDelta}</b></span>
              <span>热度 <b>+{report.heatDelta}</b></span>
            </div>
            <button onClick={onCloseReport}>确认结算并返回</button>
          </section>
        ) : (
          <>
            <canvas width={600} height={720} ref={deliveryCanvasRef} className="ride-road" />
            <aside className="ride-hud">
              <small>东桥快送　/　骑手</small>
              <h2>路线冲刺</h2>
              <div className="ride-readout">
                <div>
                  得分<b>{score}</b>
                </div>
                <div>
                  剩余秒数<b>{timeLeft}</b>
                </div>
              </div>
              <div className="ride-charge">
                冲刺 <strong ref={boostTime}>就绪</strong>
              </div>
              <progress ref={boostBar} max={0.8} defaultValue={0.8} />
              <p>
                绿灯加速带 +11
                <br />
                擦车超越 +13
                <br />
                碰撞 −10
              </p>
              <button onClick={() => finishOnce({ score: 50, skipped: true })}>跳过 · B 档 ×1.0</button>
            </aside>
            <div className="ride-keys">
              <button onClick={() => (laneRef.current = Math.max(0, laneRef.current - 1))}>
                左移　W / ↑
              </button>
              <button onClick={() => (dashTimerRef.current = 0.8)}>冲刺　空格</button>
              <button onClick={() => (laneRef.current = Math.min(2, laneRef.current + 1))}>
                右移　S / ↓
              </button>
            </div>
            {floatTip && (
              <div key={floatTip + combo} className="ride-tip">
                {floatTip}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="minigame-backdrop" role="dialog" aria-modal="true" aria-label={meta.title}>
      <div className="minigame-modal" style={{ borderColor: meta.accentColor }}>
        {/* Header Bar */}
        <div className="minigame-header">
          <div>
            <strong style={{ fontSize: 17, color: '#fef08a' }}>
              {meta.icon} {meta.title}
            </strong>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{meta.subtitle}</div>
          </div>

          {!report && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="tag amber" style={{ fontSize: 13 }}>
                ⏱️ {timeLeft}s
              </span>
              <span className="tag legal" style={{ fontSize: 13 }}>
                当前得分 {score}
              </span>
              {combo > 1 && <span className="tag cyan">Combo ×{combo}</span>}
              <button
                type="button"
                className="pixel-btn amber"
                onClick={() =>
                  finishOnce({
                    score: 50,
                    skipped: true,
                  })
                }
                title="跳过互动，直接按 B 档 (1.0x) 基准收益结算"
              >
                ⏭️ 跳过 (B档1.0x结算)
              </button>
            </div>
          )}
        </div>

        {/* Countdown Progress Track */}
        {!report && (
          <div className="vital-track" style={{ height: 8, marginBottom: 10 }}>
            <div
              className="vital-fill"
              style={{
                width: `${(timeLeft / meta.durationSec) * 100}%`,
                background: timeLeft <= 6 ? '#ef4444' : meta.accentColor,
              }}
            />
          </div>
        )}

        {/* Settlement Screen */}
        {report ? (
          <div className="minigame-report-card">
            <div className={`minigame-grade-badge grade-${report.grade}`}>
              {report.grade}
            </div>
            <strong style={{ fontSize: 18, color: '#fef08a' }}>{report.headline}</strong>
            <p style={{ fontSize: 13, color: 'var(--text-primary)', margin: '6px 0 12px' }}>
              {report.subline}
            </p>
            <div className="minigame-report-stats">
              {report.cashDelta !== 0 && (
                <span className="tag legal">现金 <CashTotal value={report.cashDelta}/></span>
              )}
              {report.legalReputationDelta !== 0 && (
                <span className="tag cyan">
                  口碑 {report.legalReputationDelta > 0 ? `+${report.legalReputationDelta}` : report.legalReputationDelta}
                </span>
              )}
              {report.heatDelta !== 0 && (
                <span className="tag illegal">热度 +{report.heatDelta}</span>
              )}
              {report.xpGained > 0 && <span className="tag amber">职业经验 +{report.xpGained}</span>}
            </div>
            <button
              type="button"
              className="pixel-btn primary"
              style={{ marginTop: 14, padding: '8px 22px', fontSize: 13 }}
              onClick={onCloseReport}
            >
              ✔ 确认结算并返回
            </button>
          </div>
        ) : (
          <div className="minigame-arena">
            {floatTip && <div className="minigame-float-tip">{floatTip}</div>}

            {/* 1. THIEF */}
            {launch.minigameId === 'thief' && (
              <div className="minigame-panel-center">
                <div className={`thief-npc-status ${npcState}`}>
                  <span style={{ fontSize: 32 }}>
                    {npcState === 'looking' ? '❗ 回头盯梢！' : npcState === 'warning' ? '❓ 似乎起疑…' : '👀 背对你忙着'}
                  </span>
                </div>
                <div className="vital-track" style={{ width: '80%', height: 18, margin: '12px auto' }}>
                  <div
                    className="vital-fill"
                    style={{
                      width: `${Math.min(100, stealPct)}%`,
                      background: stealPct > 100 ? '#fbbf24' : '#ff3e8a',
                    }}
                  />
                </div>
                <div style={{ fontSize: 12, color: 'var(--neon-amber)' }}>
                  摸包进度：{Math.round(stealPct)}% {stealPct >= 100 ? '（已满格！可继续贪满翻倍或直接撤退）' : ''}
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
                  <button
                    type="button"
                    className="pixel-btn danger"
                    style={{ padding: '12px 24px', fontSize: 14 }}
                    onMouseDown={() => setThiefHolding(true)}
                    onMouseUp={() => setThiefHolding(false)}
                    onMouseLeave={() => setThiefHolding(false)}
                  >
                    {thiefHolding ? '🤏 正在暗手蓄力...' : '🤏 按住偷窃 (或按住 Space)'}
                  </button>
                  {stealPct >= 65 && (
                    <button
                      type="button"
                      className="pixel-btn primary"
                      onClick={() =>
                        finishOnce({
                          score: scoreRef.current,
                          greedyBonus: greedyRef.current,
                        })
                      }
                    >
                      💨 见好就收撤离
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 2. SECURITY */}
            {launch.minigameId === 'security' && (
              <div className="security-cctv-wrap">
                <div className="security-cctv-grid">
                  {['#1 东大门', '#2 地库口', '#3 电梯厅', '#4 快递架', '#5 南围墙', '#6 天台梯'].map(
                    (label, idx) => (
                      <button
                        key={label}
                        type="button"
                        className={`cctv-cell ${camCursor === idx ? 'selected' : ''} ${threatCell === idx ? 'alert' : ''}`}
                        onClick={() => {
                          setCamCursor(idx);
                          if (idx === threatCell) triggerSecurityLock(idx);
                        }}
                      >
                        <div className="cctv-cam-label">{label}</div>
                        <div style={{ fontSize: 24 }}>
                          {threatCell === idx ? '🚨 黑影侵入!' : '🟢 正常'}
                        </div>
                      </button>
                    ),
                  )}
                </div>
                <button
                  type="button"
                  className="pixel-btn primary"
                  style={{ marginTop: 10 }}
                  onClick={() => triggerSecurityLock(camCursor)}
                >
                  🎯 锁定当前画面抓贼 [Space]
                </button>
              </div>
            )}

            {/* 4. CLEANER */}
            {launch.minigameId === 'cleaner' && (
              <div className="cleaner-floor-board">
                {spots.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    className="cleaner-spot-btn"
                    style={{ left: `${sp.x}%`, top: `${sp.y}%` }}
                    onMouseEnter={() => wipeSpot(sp.id)}
                    onClick={() => wipeSpot(sp.id)}
                  >
                    {sp.icon}
                  </button>
                ))}
              </div>
            )}

            {/* 5 & 9. BARTENDER & NIGHT HELPER */}
            {(launch.minigameId === 'bartender' || launch.minigameId === 'night_helper') && (() => {
              const items = launch.minigameId === 'bartender' ? BARTEND_NOTES : COOK_STEPS;
              return (
                <div className="minigame-panel-center">
                  <div style={{ fontSize: 13, marginBottom: 8, color: '#fef08a' }}>
                    {launch.minigameId === 'bartender' ? '🍸 本单鸡尾酒顺序：' : '🍳 食客订单步骤：'}
                  </div>
                  <div className="rhythm-order-row">
                    {recipeSeq.map((stepIdx, i) => (
                      <div
                        key={i}
                        className={`rhythm-step-badge ${i < recipeCursor ? 'done' : i === recipeCursor ? 'active' : ''}`}
                      >
                        [{items[stepIdx].key}] {items[stepIdx].label}
                      </div>
                    ))}
                  </div>
                  <div className="rhythm-btn-row">
                    {items.map((it, idx) => (
                      <button
                        key={it.key}
                        type="button"
                        className="pixel-btn cyan"
                        onClick={() => pressStepKey(idx)}
                      >
                        [{it.key}] {it.label}
                      </button>
                    ))}
                  </div>
                  <div className="rhythm-gauge-track">
                    <div className="rhythm-green-zone" />
                    <div className="rhythm-needle" style={{ left: `${barNeedle}%` }} />
                  </div>
                  <button
                    type="button"
                    className="pixel-btn amber"
                    style={{ marginTop: 10 }}
                    onClick={strikeGauge}
                  >
                    {launch.minigameId === 'bartender' ? '🍸 卡点绿区摇杯出酒 [Space]' : '🔥 卡点金色火候出锅 [Space]'}
                  </button>
                </div>
              );
            })()}

            {/* 6. CLUB BOUNCER */}
            {launch.minigameId === 'club_bouncer' && (
              <div className="minigame-panel-center">
                <div className="bouncer-stage">
                  <div className={`bouncer-threat-badge ${attacker.side === 'left' ? 'active' : ''}`}>
                    {attacker.side === 'left'
                      ? attacker.state === 'stunned'
                        ? '😵 左侧醉汉硬直！'
                        : '💢 左侧醉汉冲撞！'
                      : '走廊左侧'}
                  </div>
                  <div style={{ fontSize: 28 }}>🛡️</div>
                  <div className={`bouncer-threat-badge ${attacker.side === 'right' ? 'active' : ''}`}>
                    {attacker.side === 'right'
                      ? attacker.state === 'stunned'
                        ? '😵 右侧醉汉硬直！'
                        : '💢 右侧醉汉冲撞！'
                      : '走廊右侧'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 12 }}>
                  <button type="button" className="pixel-btn" onClick={() => blockDirection('left')}>
                    🛡️ 左格挡 [A/←]
                  </button>
                  <button type="button" className="pixel-btn danger" onClick={shoveAttacker}>
                    💥 反推清场 [Space]
                  </button>
                  <button type="button" className="pixel-btn" onClick={() => blockDirection('right')}>
                    🛡️ 右格挡 [D/→]
                  </button>
                </div>
              </div>
            )}

            {/* 7. HOME TUTOR */}
            {launch.minigameId === 'home_tutor' && (
              <div className="minigame-panel-center">
                <div style={{ fontSize: 15, fontWeight: 700, color: '#fef08a', marginBottom: 12 }}>
                  第 {qIdx + 1} 题：{currentQuestion.prompt}
                </div>
                <div className="tutor-options-grid">
                  {currentQuestion.options.map((opt, idx) => (
                    <button
                      key={opt}
                      type="button"
                      className="pixel-btn cyan"
                      style={{ padding: '12px 10px', fontSize: 13 }}
                      onClick={() => answerTutor(idx)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 8. NIGHT DRIVER */}
            {launch.minigameId === 'night_driver' && (
              <div className="minigame-panel-center">
                <div style={{ fontSize: 13, color: '#fef08a', marginBottom: 8 }}>
                  🍸 后排老板晕车防晃表：{Math.abs(bubbleX) <= 35 ? '✅ 极其平稳 (+计费!)' : '⚠️ 车身晃动 (-好评!)'}
                </div>
                <div className="driver-balance-track">
                  <div className="driver-safe-zone" />
                  <div
                    className="driver-bubble"
                    style={{ left: `${50 + bubbleX * 0.48}%` }}
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
                  <button
                    type="button"
                    className="pixel-btn"
                    onClick={() => setBubbleX((b) => clamp(b - 22, -95, 95))}
                  >
                    ⬅️ 左打方向 [A/←]
                  </button>
                  <button
                    type="button"
                    className={`pixel-btn ${accelerating ? 'amber' : 'cyan'}`}
                    onMouseDown={() => setAccelerating(true)}
                    onMouseUp={() => setAccelerating(false)}
                    onMouseLeave={() => setAccelerating(false)}
                  >
                    🏎️ 踩油门冲单价 [W]
                  </button>
                  <button
                    type="button"
                    className="pixel-btn"
                    onClick={() => setBubbleX((b) => clamp(b + 22, -95, 95))}
                  >
                    ➡️ 右打方向 [D/→]
                  </button>
                </div>
              </div>
            )}

            <div className="minigame-controls-foot">{meta.controlsHint}</div>
          </div>
        )}
      </div>
    </div>
  );
};
