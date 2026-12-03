import { useEffect, useState } from 'react';
import { formatChecklistText, parseChecklistText } from '../lib/format';
import { ALL_WINDOWS_SYMPTOMS, WINDOWS_SYMPTOM_GROUPS } from '../types/crm';

interface SymptomChecklistFieldProps {
  value: string;
  onCommit: (nextValue: string) => void;
  commitOnType?: boolean;
  required?: boolean;
}

export function SymptomChecklistField({
  value,
  onCommit,
  commitOnType = false,
  required = false,
}: SymptomChecklistFieldProps) {
  const parsed = parseChecklistText(value, ALL_WINDOWS_SYMPTOMS);
  const [selected, setSelected] = useState<string[]>(parsed.selected);
  const [remark, setRemark] = useState<string>(parsed.remark);

  useEffect(() => {
    const next = parseChecklistText(value, ALL_WINDOWS_SYMPTOMS);
    setSelected(next.selected);
    setRemark(next.remark);
  }, [value]);

  const toggleItem = (item: string) => {
    const exists = selected.includes(item);
    const nextSelected = exists ? selected.filter((s) => s !== item) : [...selected, item];
    setSelected(nextSelected);
    onCommit(formatChecklistText(nextSelected, remark));
  };

  const handleRemarkChange = (nextRemark: string) => {
    setRemark(nextRemark);
    if (commitOnType) {
      onCommit(formatChecklistText(selected, nextRemark));
    }
  };

  const handleRemarkBlur = () => {
    if (!commitOnType) {
      const nextVal = formatChecklistText(selected, remark);
      if (nextVal !== value) {
        onCommit(nextVal);
      }
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {WINDOWS_SYMPTOM_GROUPS.map((group) => (
          <div
            key={group.group}
            className="rounded-lg border border-slate-200 bg-white p-2.5"
          >
            <div className="mb-1.5 text-[11px] font-bold text-slate-700">{group.group}</div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const checked = selected.includes(item);
                return (
                  <label
                    key={item}
                    className={`flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs transition ${
                      checked
                        ? 'bg-blue-50 font-semibold text-blue-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>{item}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-slate-600">
          補充故障描述 / 客戶口述 Remark（可配合上方勾選使用）
        </label>
        <textarea
          rows={2}
          required={required && selected.length === 0}
          value={remark}
          onChange={(e) => handleRemarkChange(e.target.value)}
          onBlur={handleRemarkBlur}
          placeholder="例如：客人話尋晚更新 Windows 後藍屏、或入過少少水..."
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-blue-500 focus:outline-none"
        />
      </div>
    </div>
  );
}

interface ChipChecklistFieldProps {
  label: string;
  presets: string[];
  value: string;
  placeholder: string;
  onCommit: (nextValue: string) => void;
  commitOnType?: boolean;
}

export function ChipChecklistField({
  label,
  presets,
  value,
  placeholder,
  onCommit,
  commitOnType = false,
}: ChipChecklistFieldProps) {
  const parsed = parseChecklistText(value, presets);
  const [selected, setSelected] = useState<string[]>(parsed.selected);
  const [remark, setRemark] = useState<string>(parsed.remark);

  useEffect(() => {
    const next = parseChecklistText(value, presets);
    setSelected(next.selected);
    setRemark(next.remark);
  }, [value, presets]);

  const toggleItem = (item: string) => {
    const exists = selected.includes(item);
    const nextSelected = exists ? selected.filter((s) => s !== item) : [...selected, item];
    setSelected(nextSelected);
    onCommit(formatChecklistText(nextSelected, remark));
  };

  return (
    <div className="space-y-1.5">
      <div className="text-xs font-semibold text-slate-700">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((item) => {
          const checked = selected.includes(item);
          return (
            <label
              key={item}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition ${
                checked
                  ? 'border-blue-500 bg-blue-50 font-semibold text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleItem(item)}
                className="h-3 w-3 rounded border-slate-300 text-blue-600"
              />
              <span>{item}</span>
            </label>
          );
        })}
      </div>
      <input
        type="text"
        value={remark}
        onChange={(e) => {
          setRemark(e.target.value);
          if (commitOnType) {
            onCommit(formatChecklistText(selected, e.target.value));
          }
        }}
        onBlur={() => {
          if (!commitOnType) {
            const nextVal = formatChecklistText(selected, remark);
            if (nextVal !== value) onCommit(nextVal);
          }
        }}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
      />
    </div>
  );
}
