# English Vocabulary Extension

Chrome Extension dùng WXT, React, TypeScript và Supabase để lưu từ vựng khi duyệt web.

## Thiết lập Supabase

1. Tạo project tại Supabase.
2. Mở **SQL Editor**, chạy toàn bộ file `supabase/schema.sql`.
3. Vào **Project Settings → API**, lấy Project URL và anon/public key.
4. Sao chép `.env.example` thành `.env` và điền hai giá trị:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Không dùng `service_role` key trong extension.

### Đăng ký và đăng nhập không cần OTP

Side Panel cho phép tạo tài khoản bằng email, mật khẩu và xác nhận mật khẩu. Để người dùng
đăng nhập ngay sau khi đăng ký mà không nhận email hoặc nhập OTP:

1. Vào **Supabase Dashboard → Authentication → Providers → Email**.
2. Bật **Allow new users to sign up** và email provider.
3. Tắt **Confirm email** rồi lưu cấu hình.

Nếu **Confirm email** còn bật, Supabase sẽ tạo user nhưng không trả về session; extension sẽ
hiển thị cảnh báo cấu hình thay vì mở luồng OTP.

Khi cập nhật từ phiên bản cũ, hãy chạy lại `supabase/schema.sql`. File sử dụng
`add column if not exists` và policy được tạo lại an toàn, nên không xóa dữ liệu hiện có.
Migration cũng thiết lập lịch ôn ban đầu cho dữ liệu cũ, vì vậy các từ hiện có sẽ xuất hiện
trong mục **Từ cần ôn hôm nay** sau khi cập nhật.

Schema mới bổ sung cài đặt **Nhắc học hằng ngày** và trạng thái **FSRS-6**. Sau khi chạy lại
`supabase/schema.sql`, bật lời nhắc và chọn giờ trong Profile. Mỗi từ tiếp tục dùng lịch cũ trong
hai lần ôn đầu rồi tự chuyển sang FSRS từ lần thứ ba; dữ liệu lịch cũ không bị xóa.

Phiên bản có **Review history, streak và mục tiêu hằng ngày** bổ sung các bảng
`review_history`, `daily_learning_progress`, `learning_goals` và hàm
`record_learning_activity`. Vì vậy, sau khi cập nhật source code, bắt buộc chạy lại toàn bộ
`supabase/schema.sql` trong SQL Editor trước khi reload extension. Thao tác này không xóa
từ vựng hoặc lịch ôn hiện có.

## Deploy Edge Function dịch theo ngữ cảnh

Extension gọi function `translate-word` bằng phiên đăng nhập hiện tại. Function xác thực JWT,
giới hạn 20 lượt/phút cho mỗi tài khoản và cache kết quả 30 ngày. OpenAI API key chỉ được lưu
trong Supabase secrets, không nằm trong source code hoặc bundle của Chrome Extension.

1. Chạy lại toàn bộ `supabase/schema.sql` trong Supabase SQL Editor để tạo bảng cache và
   hàm rate limit.
2. Cài/login Supabase CLI rồi liên kết project:

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

3. Thiết lập secret. Có thể đổi `OPENAI_MODEL`; mặc định trong function là `gpt-5-mini`:

```bash
npx supabase secrets set OPENAI_API_KEY=YOUR_OPENAI_API_KEY OPENAI_MODEL=gpt-5-mini
```

4. Deploy function:

```bash
npx supabase functions deploy translate-word
```

Nếu chưa đặt `OPENAI_API_KEY`, function vẫn hoạt động bằng MyMemory ở phía server nhưng chỉ
dịch nghĩa phổ biến. Để chọn đúng nghĩa theo câu/đoạn văn, cần cấu hình OpenAI secret.

Trong **Profile & cài đặt**, người dùng có thể chọn nguồn tra nghĩa:

- **Tiếng Việt miễn phí (mặc định)**: gọi Edge Function với `useAI: false`, chỉ dùng MyMemory và không
  phát sinh request OpenAI.
- **AI theo ngữ cảnh**: gọi Edge Function; cache miss mới gọi OpenAI.
- **Từ điển Anh–Anh**: chỉ gọi `dictionaryapi.dev`; không gọi Edge Function hoặc OpenAI.
  Nghĩa lưu trong chế độ này là định nghĩa tiếng Anh.

Sau khi cập nhật tính năng Profile, cần chạy lại `supabase/schema.sql`, deploy lại
`translate-word`, build và reload Chrome Extension. Nếu chỉ cập nhật extension mà chưa deploy
function mới, tùy chọn tiếng Việt miễn phí vẫn có thể bị function cũ gửi sang OpenAI.

Khi phát triển local, sao chép `supabase/functions/example.env` sang một file env riêng,
điền key và chạy `npx supabase functions serve translate-word --env-file <duong-dan-env>`.
Không đưa file chứa secret lên Git.

Trong lúc phát triển có thể tắt xác nhận email cho các tài khoản test được tạo thủ công.

## Chạy dự án

```bash
npm install
npm run dev
```

WXT sẽ mở một trình duyệt có extension được cài sẵn. Đăng nhập trong Side Panel trước, sau đó:

1. Bôi đen một từ tiếng Anh trên website.
2. Bấm nút **Thêm vào từ điển** xuất hiện cạnh từ đó.
3. Extension tự động lấy nghĩa tiếng Việt và phiên âm, sau đó lưu vào Supabase.

Phiên âm được lấy từ Free Dictionary API. Nghĩa tiếng Việt được xử lý qua Supabase Edge
Function; khi có OpenAI secret, câu/đoạn văn đang đọc được dùng để xác định đúng nghĩa của từ.
MyMemory chỉ là fallback server-side khi chưa cấu hình OpenAI.

## Kiểm tra production build

```bash
npm run compile
npm run build
npm run zip
```
