"use client";

import { useState, useTransition, type ReactElement } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { CSV_FIELDS, csvToLeads, guessMapping, parseCsv, type CsvField, type CsvMapping } from "@/lib/leads/parse";
import { importCsvBatch } from "./actions";

const MAX_ROWS = 1000;
const BATCH = 10;
const FIELDS = Object.keys(CSV_FIELDS) as CsvField[];

type Loaded = { fileName: string; header: string[]; rows: string[][] };

export function CsvDialog({ trigger }: { trigger: ReactElement }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<Loaded | null>(null);
  const [map, setMap] = useState<CsvMapping>({});
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [pending, start] = useTransition();
  const leads = file ? csvToLeads(file.rows, map) : [];
  const used = leads.length > MAX_ROWS ? [] : leads;

  async function load(f: File) {
    setError(null);
    setFile(null);
    if (f.size > 5 * 1024 * 1024) return setError("File quá lớn (trên 5 MB)");
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer());
    } catch {
      return setError("File không phải mã UTF-8. Trong Excel, chọn Lưu thành “CSV UTF-8” rồi thử lại.");
    }
    const [header, ...rows] = parseCsv(text);
    if (!header || !rows.length) return setError("File không có dòng dữ liệu nào");
    setMap(guessMapping(header));
    setFile({ fileName: f.name, header, rows });
  }

  const run = () =>
    start(async () => {
      setError(null);
      const sum = { added: 0, hot: 0, duplicate: 0, blocked: 0 };
      let warning: string | null = null;
      for (let i = 0; i < used.length; i += BATCH) {
        setProgress(i);
        const res = await importCsvBatch(used.slice(i, i + BATCH)).catch(() => ({ ok: false as const, error: "Mất kết nối giữa chừng" }));
        // Nhập lại cả file không sao: khách đã có sẽ được bỏ qua.
        if (!res.ok) return setError(`${res.error}. Đã thêm ${sum.added} khách, bấm Nhập lần nữa để làm tiếp.`);
        for (const k of ["added", "hot", "duplicate", "blocked"] as const) sum[k] += res[k];
        warning ??= res.warning;
      }
      toast.success(`Đã thêm ${sum.added} khách, ${sum.hot} khách Nóng. Bỏ qua ${sum.duplicate} trùng${sum.blocked ? `, ${sum.blocked} đã từ chối` : ""}.`);
      if (warning) toast.warning(`Một phần chưa được AI lọc: ${warning}`);
      setOpen(false);
      setFile(null);
    });

  return (
    <Dialog open={open} onOpenChange={(v) => !pending && setOpen(v)}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nhập khách từ CSV</DialogTitle>
          <DialogDescription>Dòng đầu là tên cột. AI đọc từng dòng để xếp loại; khách trùng hoặc đã từ chối được bỏ qua.</DialogDescription>
        </DialogHeader>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center focus-within:border-primary hover:border-primary/50 has-disabled:cursor-default has-disabled:opacity-60">
          <FileUp className="size-6 text-muted-foreground" />
          <span className="text-sm font-medium break-all">{file?.fileName ?? "Bấm để chọn file CSV"}</span>
          <input
            type="file"
            accept=".csv,.txt,text/csv"
            disabled={pending}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void load(f);
            }}
          />
        </label>
        {file && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <Field key={f} label={CSV_FIELDS[f]} wide={f === "content"}>
                  <NativeSelect value={map[f] ?? ""} disabled={pending} onChange={(e) => setMap({ ...map, [f]: e.target.value === "" ? undefined : Number(e.target.value) })}>
                    <option value="">Không có</option>
                    {file.header.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Cột ${i + 1}`}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              {map.content === undefined
                ? "Chọn cột nội dung để tiếp tục."
                : `${leads.length} dòng có nội dung.${leads.length > MAX_ROWS ? ` Mỗi file tối đa ${MAX_ROWS} dòng, hãy tách nhỏ rồi nhập từng file.` : ""}`}
            </p>
            {used[0] && <p className="line-clamp-3 rounded-lg bg-muted p-3 text-sm break-words">Dòng đầu: {[used[0].name, used[0].phone, used[0].content].filter(Boolean).join(" · ")}</p>}
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="button" disabled={pending || !used.length} onClick={run}>
            {pending && <Loader2 className="animate-spin" />} {pending ? `Đang lọc ${progress}/${used.length}` : `Nhập ${used.length || ""} khách`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
