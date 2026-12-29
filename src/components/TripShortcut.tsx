import '../styles/tripDock.css';

const shortcuts = {
  act: ['进入行动', 'M4 12h15m-6-6 6 6-6 6M4 5v14'],
  finish: ['结束本季', 'M4 5h16v15H4zM8 3v4m8-4v4M4 10h16M9 15l2 2 4-4'],
  auto: ['自动推进', 'M4 5l8 7-8 7zM13 5l8 7-8 7z'],
  bag: ['背包', 'M5 20V9a7 7 0 0 1 14 0v11zM8 20v-7h8v7M9 8h6'],
  profile: ['档案', 'M4 3h16v18H4zM9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0M7 18a5 4 0 0 1 10 0'],
};

export function TripShortcut({ kind }: { kind: keyof typeof shortcuts }) {
  const [label, path] = shortcuts[kind];
  return <>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
    {label}
    {kind === 'bag' && <kbd>B</kbd>}
    {kind === 'profile' && <kbd>C</kbd>}
  </>;
}
