"use client";

import { useState, useTransition } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { newExtensionToken } from "../actions";

/** Mã chỉ hiện một lần, ngay sau khi tạo. */
export function ExtensionToken({ connected }: { connected: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        type="button"
        disabled={pending}
        onClick={() => {
          if (connected && !confirm("Tạo mã mới? Các máy đang dùng mã cũ phải dán lại mã.")) return;
          start(async () => {
            try {
              setToken((await newExtensionToken()).token);
            } catch {
              toast.error("Không tạo được mã, hãy thử lại");
            }
          });
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <KeyRound />} {connected ? "Tạo mã mới" : "Tạo mã kết nối"}
      </Button>
      {token && connected && (
        <>
          <span className="flex max-w-full items-center gap-2 rounded-lg bg-muted p-2">
            <code className="min-w-0 break-all">{token}</code>
            <CopyButton text={token} size="icon-sm" label="Sao chép mã" />
          </span>
          <p className="text-amber-700">Chép ngay: mã không hiện lại sau khi rời trang. Chỉ đưa cho người được giao tìm khách.</p>
        </>
      )}
    </div>
  );
}
