/** Bỏ dấu, chữ thường, chỉ giữ chữ và số: để so khớp không phụ thuộc cách gõ dấu. */
export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
