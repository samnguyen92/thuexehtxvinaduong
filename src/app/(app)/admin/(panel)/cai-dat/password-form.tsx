"use client";

import { useState } from "react";
import { Field } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";
import { changePassword } from "./actions";
import { SettingsForm } from "./settings-form";

export function PasswordForm({ email }: { email: string }) {
  // Đổi key để xoá các ô mật khẩu sau khi lưu thành công.
  const [saved, setSaved] = useState(0);

  async function submit(prev: ActionResult | undefined, fd: FormData) {
    const res = await changePassword(prev, fd);
    if (res.ok) setSaved((n) => n + 1);
    return res;
  }

  return (
    <SettingsForm
      title="Mật khẩu đăng nhập"
      description={`Đổi mật khẩu của tài khoản ${email}. Các thiết bị khác đang đăng nhập sẽ bị đăng xuất.`}
      action={submit}
      submitLabel="Đổi mật khẩu"
    >
      <div key={saved} className="contents">
        {/* Để trình quản lý mật khẩu biết đang đổi cho tài khoản nào. */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <Field label="Mật khẩu hiện tại" wide>
          <Input name="current" type="password" autoComplete="current-password" required />
        </Field>
        <Field label="Mật khẩu mới (ít nhất 8 ký tự)">
          <Input name="next" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <Field label="Nhập lại mật khẩu mới">
          <Input name="confirm" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
      </div>
    </SettingsForm>
  );
}
