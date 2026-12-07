import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { CheckCircle2, CircleAlert, KeyRound } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { formatVnd } from "@/lib/labels";
import { getSetting } from "@/lib/settings";
import { formatDateTime, nowMs, timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import { generateSepayKey } from "./actions";
import { AssignTransaction, IgnoreButton } from "./transaction-controls";

export const metadata: Metadata = { title: "Thanh toán tự động" };

const TABS = [
  { key: "chua-khop", label: "Chưa khớp đơn", status: "UNMATCHED" as const },
  { key: "da-khop", label: "Đã ghi vào đơn", status: "MATCHED" as const },
  { key: "bo-qua", label: "Đã bỏ qua", status: "IGNORED" as const },
];

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/thanh-toan">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const [sepay, bank, counts, rows] = await Promise.all([
    getSetting("sepay"),
    getSetting("bank"),
    db
      .select({ status: schema.bankTransactions.status, n: sql<number>`count(*)::int` })
      .from(schema.bankTransactions)
      .groupBy(schema.bankTransactions.status),
    db.query.bankTransactions.findMany({
      where: eq(schema.bankTransactions.status, tab.status),
      orderBy: [desc(schema.bankTransactions.transactionAt)],
      limit: 100,
      with: { order: { columns: { id: true, code: true } } },
    }),
  ]);
  const count = new Map(counts.map((c) => [c.status, c.n]));
  const now = nowMs();
  const webhookUrl = `${process.env.APP_URL ?? ""}/api/sepay/webhook`;

  return (
    <>
      <PageHeader
        title="Thanh toán tự động"
        description="Sepay báo tiền vào tài khoản HTX. Nội dung chuyển khoản có mã đơn thì đơn tự xác nhận, không cần bấm tay."
      />
      <div className="grid min-w-0 grid-cols-1 gap-6">
        <section className="grid gap-4 rounded-xl border bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {sepay.apiKey && sepay.lastWebhookAt ? (
                <CheckCircle2 className="size-5 text-emerald-600" />
              ) : (
                <CircleAlert className="size-5 text-amber-600" />
              )}
              <div>
                <p className="font-medium">
                  {!sepay.apiKey ? "Chưa cấu hình Sepay" : sepay.lastWebhookAt ? "Sepay đang hoạt động" : "Đã có API key, chưa nhận giao dịch nào"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {sepay.lastWebhookAt
                    ? `Nhận giao dịch lần cuối ${timeAgo(new Date(sepay.lastWebhookAt), now)}`
                    : `Tài khoản nhận tiền: ${bank.bankName || "chưa nhập"} ${bank.accountNumber}`}
                </p>
              </div>
            </div>
            <form action={generateSepayKey}>
              <Button type="submit" variant={sepay.apiKey ? "outline" : "default"}>
                <KeyRound /> {sepay.apiKey ? "Đổi API key" : "Tạo API key"}
              </Button>
            </form>
          </div>
          <div className="grid gap-2 text-sm">
            <Row label="Webhook URL (dán vào Sepay)" value={webhookUrl} />
            {sepay.apiKey && <Row label="API key (Sepay → Webhook → Kiểu chứng thực: API Key)" value={sepay.apiKey} />}
          </div>
          <p className="text-xs text-muted-foreground">
            Đổi API key thì phải dán key mới vào Sepay, nếu không Sepay gửi giao dịch sẽ bị từ chối. Xem hướng dẫn trong
            docs/huong-dan-sepay.md.
          </p>
        </section>

        <section className="min-w-0 rounded-xl border bg-background">
          <div className="flex flex-wrap gap-1 border-b p-2">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={`/admin/thanh-toan?tab=${t.key}`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm",
                  t.key === tab.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {t.label}
                {count.get(t.status) ? <span className="ml-1.5 opacity-80">{count.get(t.status)}</span> : null}
              </Link>
            ))}
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lúc</TableHead>
                  <TableHead className="text-right">Số tiền</TableHead>
                  <TableHead>Nội dung</TableHead>
                  <TableHead>Xử lý</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      {tab.status === "UNMATCHED" ? "Không có giao dịch nào cần xử lý." : "Chưa có giao dịch."}
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDateTime(r.transactionAt)}
                      <div className="text-muted-foreground">{r.gateway}</div>
                    </TableCell>
                    <TableCell className="text-right font-medium whitespace-nowrap">{formatVnd(r.amount)}</TableCell>
                    <TableCell className="max-w-72 text-xs whitespace-normal break-words">{r.content || "—"}</TableCell>
                    <TableCell className="max-w-64 text-xs whitespace-normal">
                      {r.order && (
                        <Link href={`/admin/don-hang/${r.order.id}`} className="font-medium text-primary hover:underline">
                          {r.order.code}
                        </Link>
                      )}
                      {r.note && <div className="text-muted-foreground">{r.note}</div>}
                      {!r.handledBy && r.status === "MATCHED" && <Badge variant="secondary">Tự động</Badge>}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {r.status === "UNMATCHED" && <AssignTransaction txId={r.id} amount={r.amount} content={r.content} />}
                      {r.status !== "MATCHED" && <IgnoreButton txId={r.id} ignored={r.status === "IGNORED"} />}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg bg-muted p-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-xs">{value}</p>
      </div>
      <CopyButton text={value} size="icon-sm" label={`Sao chép ${label}`} />
    </div>
  );
}
