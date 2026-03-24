"use client";

import { CURRENCIES } from "@/lib/currencies";
import type { Currency } from "@/types";

interface CurrencySelectorProps {
  label: string;
  value: string;
  onChange: (code: string) => void;
}

export default function CurrencySelector({
  label,
  value,
  onChange,
}: CurrencySelectorProps) {
  const selected = CURRENCIES.find((c) => c.code === value);

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-gray-500">{label}</label>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none bg-white border border-gray-200 rounded-xl
                     py-3 pl-4 pr-10 text-base font-medium text-gray-800
                     focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          {CURRENCIES.map((currency) => (
            <option key={currency.code} value={currency.code}>
              {currency.flag} {currency.name} ({currency.code})
            </option>
          ))}
        </select>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-gray-400"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </div>
      </div>
      {selected && (
        <span className="text-xs text-gray-400">
          {selected.flag} {selected.symbol} - {selected.name}
        </span>
      )}
    </div>
  );
}
