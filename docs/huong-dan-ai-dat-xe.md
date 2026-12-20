# AI đặt xe (website và Zalo OA)

## Chat trên website

Bật ở admin → **AI đặt xe** → **Khung chat trên website**. Chỉ cần API key OpenRouter, không cần Zalo OA. Nút **Chat đặt xe** hiện ở mọi trang khách (Việt và Anh), thay cho nút Zalo.

- AI báo giá, tìm chuyến có sẵn, tạo đơn thật sau khi khách xác nhận và gửi link theo dõi. Đơn có nguồn **WEB**, theo đúng các giới hạn của biểu mẫu đặt xe.
- Khách đòi gặp người, khiếu nại, AI lỗi hoặc hết hạn mức tin: hội thoại thành **Chờ nhân viên**. Admin đã liên kết Zalo nhận tin báo; menu **Chat khách hàng** hiện số hội thoại đang chờ. AI vẫn trả lời cho đến khi nhân viên bấm **Tiếp nhận** hoặc gửi tin.
- Nhân viên xong việc bấm **Trả cho AI** hoặc **Đóng**. AI đọc được những gì nhân viên đã nhắn.
- **Dạy AI** dưới mỗi câu trả lời lưu câu đó thành **câu trả lời mẫu** (sửa ở trang AI đặt xe), dùng cho cả website và Zalo. Nhớ bỏ thông tin riêng của khách.
- Chống spam: mỗi khách 20 tin / 5 phút, mỗi mạng 80 tin / giờ, và hạn mức tổng mỗi 24 giờ sửa được trong cài đặt.

## Nạp tài liệu cho AI

Admin → **Tài liệu cho AI**. Thêm bằng ba cách: tải file (PDF, DOCX, TXT, MD, CSV, tối đa 4 MB mỗi file), dán link trang web, hoặc gõ văn bản. AI dùng ngay cho cả website và Zalo.

- **Không nạp tài liệu nội bộ** (lương, hợp đồng riêng, thông tin khách): AI có thể nói lại cho khách.
- Bấm **Xem / sửa** để kiểm tra chữ đọc được từ file và sửa chỗ sai. PDF scan hoặc ảnh chụp không có chữ nên không nạp được.
- Link web chỉ được đọc lúc thêm. Trang đổi nội dung thì bấm **Tải lại**.
- Giá chuyến luôn lấy từ **Vùng & bảng giá**, không lấy từ tài liệu. Câu trả lời mẫu được ưu tiên hơn tài liệu.
- Tài liệu ngắn (tổng dưới 8.000 ký tự) được đưa hết cho AI mỗi lượt; dài hơn thì AI tự tìm đoạn liên quan. Nên đặt tiêu đề rõ, vì AI dựa vào đó để biết khi nào cần tìm.

## Chat trên Zalo OA

Khách nhắn tự do vào Zalo OA của app đặt xe ("mai đi Vũng Tàu 4 người bao nhiêu?"), AI:

- báo giá tham khảo và giá thấp nhất được trả theo bảng giá;
- gợi ý chuyến tài xế đã đăng ("chuyến có sẵn") đúng tuyến;
- hỏi đủ giờ đón, địa chỉ đón/trả, số khách, họ tên, SĐT;
- đọc lại thông tin, khách xác nhận thì tạo đơn (hoặc giữ chỗ chuyến có sẵn) và gửi link theo dõi;
- xem trạng thái các đơn khách đã đặt qua Zalo;
- báo admin qua Zalo khi khách khiếu nại, muốn đổi/huỷ đơn đã thanh toán hoặc hỏi ngoài phạm vi.

Đơn AI tạo có nguồn **ZALO** và tự gắn Zalo của khách, nên khách nhận mọi thông báo (có tài xế, đã nhận tiền, nhắc chuyến) ngay trong cuộc chat đó.

Tài xế và admin đã liên kết Zalo không đi qua AI (tài xế vẫn nhắn **DON** để xem đơn).

## Cài đặt

1. Cần kết nối Zalo OA trước (xem `huong-dan-zalo-oa.md`).
2. Trang admin → **AI đặt xe**:
   - **API key OpenRouter**: dán cùng key đang dùng cho chatbot (openrouter.ai → Keys). Trên trang thống kê của OpenRouter, chi phí app này hiện tên "Vinaduong Dat Xe" để tách với chatbot.
   - **Model**: để mặc định `anthropic/claude-haiku-5.5`.
   - **Trả lời trên Zalo OA**: chọn **Bật** → **Lưu**.
3. Dùng khung **Chat thử** ngay trên trang để thử vài câu như khách. Chạy thử không tạo đơn thật.

## Chi phí

Mỗi tin khách nhắn tốn một đến vài lượt gọi model (khi AI tra giá, tìm chuyến). Trang **AI đặt xe** hiện tổng chi phí; nên đặt hạn mức chi tiêu cho key trên OpenRouter.

## Giới hạn

- AI chỉ trả lời trong khung 7 ngày Zalo cho phép (khách vừa nhắn thì luôn trả lời được).
- Hội thoại im lặng quá số giờ cài đặt (mặc định 12) thì AI bắt đầu lại từ đầu.
- Khi OpenRouter lỗi (hết credit, key sai), khách nhận tin hướng dẫn đặt trên web và lỗi hiện ở trang **AI đặt xe**.
