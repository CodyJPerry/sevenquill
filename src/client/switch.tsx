export function Switch({ on, label, flip }: { on: boolean; label: string; flip: () => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={flip}><i /></button>;
}
