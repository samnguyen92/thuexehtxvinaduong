import type { Bank } from "./settings";

/**
 * Ảnh mã VietQR động (dịch vụ công khai img.vietqr.io): khách quét bằng app ngân hàng,
 * số tiền và nội dung chuyển khoản điền sẵn. Không xác nhận tự động được việc đã chuyển.
 */
export function vietQrImageUrl(bank: Bank, amount: number, content: string) {
  if (!bank.bankBin || !bank.accountNumber) return null;
  const params = new URLSearchParams({
    amount: String(amount),
    addInfo: content,
    accountName: bank.accountName,
  });
  return `https://img.vietqr.io/image/${bank.bankBin}-${bank.accountNumber}-compact2.png?${params}`;
}

/** Nội dung chuyển khoản: chỉ chữ và số để ngân hàng không cắt bớt. */
export function transferContent(orderCode: string) {
  return orderCode.replace(/[^A-Za-z0-9]/g, "");
}
