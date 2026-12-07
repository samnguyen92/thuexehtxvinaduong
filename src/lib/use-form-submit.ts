"use client";

import { useState, useTransition, type FormEvent } from "react";

/**
 * Gửi form qua server action mà KHÔNG để React tự xoá các ô đã nhập.
 * (`<form action={...}>` của React 19 luôn reset form sau khi chạy xong, kể cả khi lưu bị lỗi.)
 * Muốn xoá form sau khi lưu thành công thì đổi `key` của form trong `onDone`.
 */
export function useFormSubmit<R extends { ok: boolean }>(
  fn: (prev: R | undefined, fd: FormData) => Promise<R>,
  onDone?: (res: R) => void,
) {
  const [state, setState] = useState<R>();
  const [pending, start] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const res = await fn(state, fd);
      setState(res);
      onDone?.(res);
    });
  }

  return [state, onSubmit, pending] as const;
}
