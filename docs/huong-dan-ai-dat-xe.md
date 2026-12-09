# AI đặt xe qua Zalo OA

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
   - **Trạng thái**: chọn **Bật** → **Lưu**.
3. Dùng khung **Chat thử** ngay trên trang để thử vài câu như khách. Chạy thử không tạo đơn thật.

## Chi phí

Mỗi tin khách nhắn tốn một đến vài lượt gọi model (khi AI tra giá, tìm chuyến). Trang **AI đặt xe** hiện tổng chi phí; nên đặt hạn mức chi tiêu cho key trên OpenRouter.

## Giới hạn

- AI chỉ trả lời trong khung 7 ngày Zalo cho phép (khách vừa nhắn thì luôn trả lời được).
- Hội thoại im lặng quá số giờ cài đặt (mặc định 12) thì AI bắt đầu lại từ đầu.
- Khi OpenRouter lỗi (hết credit, key sai), khách nhận tin hướng dẫn đặt trên web và lỗi hiện ở trang **AI đặt xe**.
