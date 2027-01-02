type DeskKey = Pick<KeyboardEvent, 'key' | 'repeat' | 'isComposing' | 'ctrlKey' | 'altKey' | 'metaKey' | 'defaultPrevented'>;

export function canToggleDesk(e: DeskKey, blocked: boolean) {
  return !blocked && e.key.toLowerCase() === 't' && !e.repeat && !e.isComposing &&
    !e.ctrlKey && !e.altKey && !e.metaKey && !e.defaultPrevented;
}
