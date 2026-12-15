import type { CSSProperties, ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MONTHS, WEEKDAYS_SHORT, daysInMonth, fromKey, shiftMonth, todayKey } from "../lib/dates";

export interface DayCell { style?: CSSProperties; className?: string; content?: ReactNode; label?: string }

export function MonthCalendar({ ym, onChange, cell, onDay, selected }: { ym: string; onChange: (ym: string) => void; cell: (date: string) => DayCell; onDay?: (date: string) => void; selected?: string }) {
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const n = daysInMonth(ym);
  const today = todayKey();
  const cells: (string | null)[] = [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <button className="h-9 w-9 rounded-full bg-raised flex items-center justify-center" aria-label="Mês anterior" onClick={() => onChange(shiftMonth(ym, -1))}><ChevronLeft size={18} /></button>
        <div className="font-display font-bold capitalize">{MONTHS[m - 1]} {y}</div>
        <button className="h-9 w-9 rounded-full bg-raised flex items-center justify-center" aria-label="Próximo mês" onClick={() => onChange(shiftMonth(ym, 1))}><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAYS_SHORT.map((d, i) => <div key={i} className="label !text-[10px] pb-1">{d}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const c = cell(d);
          const isToday = d === today, sel = d === selected;
          return (
            <button key={d} type="button" onClick={() => onDay?.(d)} aria-label={c.label ?? d} disabled={!onDay}
              className={`aspect-square rounded-lg text-xs font-semibold flex flex-col items-center justify-center relative transition ${c.className ?? "bg-raised text-mute"} ${isToday ? "ring-2 ring-accent" : ""} ${sel ? "outline outline-2 outline-ink" : ""}`} style={c.style}>
              <span>{fromKey(d).getDate()}</span>
              {c.content}
            </button>
          );
        })}
      </div>
    </div>
  );
}
