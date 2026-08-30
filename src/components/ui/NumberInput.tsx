"use client";

export default function NumberInput({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  suffix,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="block text-sm text-fog mb-1">{label}</span>
      <span className="flex items-center gap-2">
        <input
          type="number"
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => {
            const v = e.target.valueAsNumber;
            onChange(Number.isFinite(v) ? v : 0);
          }}
          min={min}
          max={max}
          step={step}
          className="w-full bg-glade/50 border border-thicket rounded-lg px-3 py-2 text-bone focus:outline-none focus:border-canopy focus:bg-glade/80 transition-all focus:ring-1 focus:ring-canopy/30 [appearance:textfield]"
        />
        {suffix && <span className="text-sm text-fog shrink-0">{suffix}</span>}
      </span>
      {hint && <span className="block text-xs text-fog/80 mt-1">{hint}</span>}
    </label>
  );
}
