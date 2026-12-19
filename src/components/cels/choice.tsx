export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: Partial<Record<T, string>>; onChange: (key: T) => void;
}) {
  return <label className="timing-fields">
    <span className="text-control-muted">{label}</span>
    <select aria-label={label} className="control cursor-pointer" value={value} onChange={event => onChange(event.target.value as T)}>
      {Object.keys(options).map(key => <option key={key} value={key}>{options[key as T]}</option>)}
    </select>
  </label>;
}
