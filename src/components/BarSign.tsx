import { useEffect } from 'react';
import './barSign.css';

interface BarSignProps {
  hours: string;
  onClose: () => void;
  paused?: boolean;
}

export function BarSign({ hours, onClose, paused }: BarSignProps) {
  useEffect(() => {
    if (paused) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose, paused]);

  return (
    <section className="bar-shutter" aria-label="酒吧营业时间">
      <div className="bar-hours">
        <strong>夜市霓虹酒吧</strong>
        <h2>休息中</h2>
        <p>{hours}</p>
        <button type="button" onClick={onClose}>返回街道 · Esc</button>
      </div>
    </section>
  );
}
