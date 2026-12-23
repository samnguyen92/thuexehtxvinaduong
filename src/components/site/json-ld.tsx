/** Dữ liệu có cấu trúc cho công cụ tìm kiếm. Mã hoá "<" để nội dung không đóng được thẻ script. */
export function JsonLd({ graph }: { graph: object[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
