"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** Các mốc giờ cách nhau 15 phút: "00:00", "00:15", ... "23:45". */
const TIMES = Array.from({ length: 96 }, (_, i) => {
  const h = String(Math.floor(i / 4)).padStart(2, "0");
  const m = String((i % 4) * 15).padStart(2, "0");
  return `${h}:${m}`;
});

/**
 * Chọn ngày + giờ (bước 15 phút). Giá trị dạng "2026-12-24T07:30" (giờ VN), như ô datetime-local,
 * nhưng giờ chọn từ danh sách 00/15/30/45 phút cho nhanh trên điện thoại.
 * `name`: gửi kèm form qua ô ẩn.
 */
export function DateTimePicker({
  id,
  name,
  value,
  onChange,
  minDate,
  invalid,
  className,
}: {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  /** "2026-12-24": ngày sớm nhất được chọn. */
  minDate?: string;
  invalid?: boolean;
  className?: string;
}) {
  const t = useT();
  const [date = "", time = ""] = value.split("T");
  const set = (d: string, t: string) => onChange(d && t ? `${d}T${t}` : d ? `${d}T` : t ? `T${t}` : "");
  return (
    <div className={cn("grid grid-cols-[1fr_7rem] gap-2", className)}>
      {name && <input type="hidden" name={name} value={date && time ? value : ""} />}
      <Input
        id={id}
        type="date"
        value={date}
        min={minDate}
        onChange={(e) => set(e.target.value, time)}
        aria-invalid={invalid || undefined}
        aria-label={t.common.day}
        className="h-11 text-base"
      />
      <NativeSelect
        value={time}
        onChange={(e) => set(date, e.target.value)}
        aria-invalid={invalid || undefined}
        aria-label={t.common.time}
        className="h-11 text-base"
      >
        <option value="">{t.common.time}</option>
        {TIMES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
