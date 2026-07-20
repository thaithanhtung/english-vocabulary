# English Vocabulary Extension — Implementation Roadmap

Quy ước:

- `[ ]`: chưa triển khai hoặc đang triển khai.
- `[x]`: đã hoàn tất, chạy TypeScript check và production build thành công.

## Kế hoạch chuyển đổi UI sang Tailwind CSS

Quy tắc chuyển đổi:

- Chuyển đổi lần lượt từng khu vực, không viết lại toàn bộ giao diện trong một lần.
- Trong quá trình chuyển đổi vẫn giữ `entrypoints/sidepanel/style.css` và các class CSS cũ
  để tránh làm hỏng những phần chưa được chuyển.
- Mỗi phần chỉ được đánh dấu hoàn thành sau khi chạy TypeScript check, production build
  và kiểm tra giao diện đóng/mở, responsive cùng các trạng thái loading/success/error.
- Chỉ xóa CSS, class, component hoặc dependency cũ sau khi **tất cả** các mục bên dưới
  đã hoàn thành và toàn bộ extension đã được kiểm tra lại.

- [x] Cài đặt và cấu hình Tailwind CSS với WXT/Vite.
- [x] Chuyển layout chung, typography, button, input và các design token.
- [x] Chuyển Profile & cài đặt.
- [x] Chuyển Tiến trình học.
- [x] Chuyển Nhịp học của bạn và lịch sử học.
- [x] Chuyển Từ cần ôn hôm nay.
- [x] Chuyển Flashcard & Quiz.
- [x] Chuyển search, filter, tags và collections.
- [x] Chuyển danh sách ảo và card từ vựng.
- [x] Chuyển modal chỉnh sửa từ.
- [x] Chuyển UI nút lưu từ trong content script; giữ Shadow DOM isolation.
- [x] Kiểm tra responsive, accessibility, animation và các trạng thái tương tác.
- [x] Kiểm tra TypeScript, production build và toàn bộ luồng extension.
- [x] Sau khi tất cả mục trên hoàn thành: xóa CSS/class/code dư thừa và build lại lần cuối.

## Roadmap

- [x] 1. Server-side search, filter và pagination
  - [x] Search toàn bộ dữ liệu theo từ, nghĩa, phiên âm và câu ví dụ.
  - [x] Debounce input trước khi gọi Supabase.
  - [x] Filter trạng thái ngay trên Supabase.
  - [x] Giữ infinite loading và TanStack Virtual.
  - [x] Hiển thị đúng tổng số kết quả của truy vấn.

- [x] 2. Chỉnh sửa từ và lưu ngữ cảnh
  - [x] Sửa từ, nghĩa, phiên âm, câu ví dụ và ghi chú cá nhân.
  - [x] Lưu câu/đoạn văn chứa từ, tiêu đề trang, URL và domain nguồn.
  - [x] Hiển thị ngữ cảnh, ghi chú và link nguồn trên card từ vựng.

- [x] 3. Spaced repetition — Từ cần ôn hôm nay
  - [x] Thêm lịch ôn, độ dễ, khoảng cách và lần ôn gần nhất.
  - [x] Các lựa chọn Quên, Khó, Nhớ, Dễ.
  - [x] Tự động tính ngày ôn tiếp theo và cập nhật trạng thái.
  - [x] Review queue lấy trực tiếp từ toàn bộ Supabase.

- [x] 4. Flashcard và quiz
  - [x] Từ → nghĩa, nghĩa → từ, nghe → nhập từ.
  - [x] Trắc nghiệm và điền từ trong câu.
  - [x] Phiên học ngẫu nhiên tối đa 10 câu, phản hồi đúng/sai và tổng kết điểm.
  - [x] Chỉ tải tối đa 60 từ từ Supabase để tạo mỗi phiên quiz.

- [x] 5. Review history, streak và mục tiêu hằng ngày
  - [x] Lưu lịch sử từng lần ôn và từng câu trả lời quiz.
  - [x] Chuỗi ngày học hiện tại, kỷ lục 12 tháng và tỷ lệ đúng 30 ngày.
  - [x] Mục tiêu số lượt học mỗi ngày và tiến độ hoàn thành hôm nay.
  - [x] Biểu đồ hoạt động 7 ngày và danh sách lịch sử gần đây.

- [x] 6. Supabase Edge Function và dịch theo ngữ cảnh
  - [x] Giấu OpenAI API key trong Supabase secrets.
  - [x] Cache kết quả 30 ngày theo từ và hash ngữ cảnh.
  - [x] Rate limit 20 lượt/phút cho mỗi tài khoản.
  - [x] Dịch đúng nghĩa dựa trên câu/đoạn văn bằng Structured Outputs.
  - [x] Fallback MyMemory chạy server-side khi chưa có OpenAI key.
  - [x] Profile cho phép chọn AI theo ngữ cảnh, tiếng Việt miễn phí hoặc từ điển Anh–Anh.
  - [x] Chế độ Anh–Anh chỉ gọi Dictionary API và không gọi Edge Function/OpenAI.

- [x] 7. Phát âm bằng audio thật
  - [x] Lưu `audio_url` và accent tương ứng từ Dictionary API khi thêm từ.
  - [x] Chọn Anh-Mỹ/Anh-Anh trong Profile.
  - [x] Ưu tiên audio thật ở danh sách, bài ôn và listening quiz; fallback Web Speech API khi audio thiếu hoặc lỗi.

- [x] 8. Tags và collections
  - [x] Gắn tối đa 12 tags như IELTS, TOEIC, Work, Technology cho mỗi từ.
  - [x] Tạo/xóa collection và gắn từ vào bộ từ tùy chỉnh theo chủ đề hoặc nguồn.
  - [x] Filter server-side theo tag/collection, nhóm theo collection và giữ infinite pagination.
  - [x] Hiển thị collection/tag trên card và lọc nhanh khi nhấn tag.

- [ ] 9. Export/import và đồng bộ dữ liệu
  - CSV/JSON export và import.
  - Kiểm tra trùng lặp khi nhập dữ liệu.

- [x] 10. Hoàn thiện trải nghiệm và phát hành
  - [x] Undo sau khi lưu, keyboard shortcut và dark mode.
  - [x] Cấu hình website được phép hiển thị nút nổi.
  - [x] Privacy policy, rate limit và chuẩn bị Chrome Web Store.

- [x] 11. Nhắc học hằng ngày bằng Chrome Notifications
  - [x] Bật/tắt lời nhắc và chọn giờ trong Profile.
  - [x] Lập lịch bằng Chrome Alarms, khôi phục lịch khi service worker chạy lại.
  - [x] Hiển thị số từ đến hạn và mở side panel khi nhấn thông báo.

- [x] 12. Nâng thuật toán ôn tập lên FSRS
  - [x] Dùng FSRS-6 với mức ghi nhớ mục tiêu 90% và giới hạn lịch 10 năm.
  - [x] Chỉ chuyển từng từ sang FSRS sau tối thiểu 3 lần review.
  - [x] Migration trạng thái lịch cũ, lưu stability/difficulty/state và giữ tương thích dữ liệu cũ.

## Nhật ký triển khai

- 2026-07-18: Bắt đầu chuyển UI sang Tailwind CSS v4. Đã nối `@tailwindcss/vite` vào WXT,
  khai báo theme token và đặt CSS cũ trong cascade layer `legacy` để làm fallback. Hoàn tất
  chuyển Profile & cài đặt sang utility classes; chưa xóa CSS cũ. TypeScript/build thành công.
- 2026-07-18: Chuyển Tiến trình học sang Tailwind utilities, gồm collapsible header,
  progress ring, stat cards, progress bar và biểu đồ 7 ngày responsive. CSS legacy vẫn được
  giữ nguyên theo kế hoạch. TypeScript/build thành công.
- 2026-07-18: Chuyển Nhịp học, lịch sử học và Từ cần ôn hôm nay sang Tailwind utilities.
  Giữ lazy-load dashboard, responsive stats, biểu đồ, history states, audio animation,
  reveal answer và bốn mức review. Chưa xóa CSS legacy. TypeScript/build thành công.
- 2026-07-18: Chuyển Flashcard & Quiz sang Tailwind utilities, bao gồm mode selector,
  progress, prompt, listening/audio state, form trả lời, multiple choice, feedback đúng/sai
  và màn hình tổng kết responsive. Chưa xóa CSS legacy. TypeScript/build thành công.
- 2026-07-18: Chuyển search, server-side filters, tags và collection manager sang Tailwind
  utilities. Giữ debounce, pagination query, loading/empty states và responsive filter layout.
  Chưa xóa CSS legacy. TypeScript/build thành công.
- 2026-07-18: Chuyển TanStack Virtual rows, group headers, vocabulary cards, audio/edit/delete
  actions, tag/collection chips, context, notes, metadata và load-more sentinel sang Tailwind.
  Giữ nguyên đo chiều cao động và infinite loading. Chưa xóa CSS legacy. TypeScript/build thành công.
- 2026-07-18: Chuyển modal chỉnh sửa từ sang Tailwind utilities, gồm responsive field grid,
  input/textarea/select focus states, tags, collection, source link, error và saving actions.
  Giữ Escape, scroll lock và backdrop close. Chưa xóa CSS legacy. TypeScript/build thành công.
- 2026-07-18: Chuyển nút lưu từ, loading card và success/error card trong content script
  sang stylesheet Tailwind được nhúng trực tiếp vào Shadow Root. Giữ CSS cũ làm fallback,
  bổ sung focus-visible, live status và reduced motion; không inject CSS vào website. Giới hạn
  Tailwind source để giảm content script từ khoảng 56 KB xuống 23 KB. TypeScript/build thành công.
- 2026-07-18: Hoàn tất layout chung và các thành phần nền tảng Tailwind: shell, màu/font/shadow
  token, header, loading, cảnh báo cấu hình, form đăng nhập, input và primary/secondary/text button.
  Bổ sung responsive form, autocomplete, focus-visible và alert semantics. Chưa xóa CSS legacy.
  TypeScript/build thành công.
- 2026-07-18: Rà responsive và accessibility cho sidepanel/content UI. Bổ sung focus-visible
  toàn cục, reduced motion, live status/alert, liên kết aria-controls và button type. Modal chỉnh
  sửa tự nhận focus, khóa Tab trong dialog, hỗ trợ Escape và trả focus về nút mở khi đóng.
  Xác nhận breakpoint/focus/reduced-motion có trong CSS production. TypeScript/build thành công.
- 2026-07-18: Hoàn tất kiểm tra production và luồng lưu từ. Thêm `npm run verify` để tự động
  kiểm tra manifest MV3, permissions, lazy chunks, Shadow DOM Tailwind, loading state và chuỗi
  message ADD_SELECTED_WORD → VOCABULARY_ADDED → sidepanel. Tách Learning History và Quiz
  bằng React lazy/Suspense, giảm main sidepanel chunk từ khoảng 503 KB xuống 479 KB.
- 2026-07-18: Hoàn tất chuyển đổi Tailwind. Xóa toàn bộ 428 dòng CSS legacy sidepanel và
  fallback CSS inline của content script; chỉ giữ theme, base accessibility, keyframes và styles
  audio thật sự cần thiết. CSS sidepanel giảm từ khoảng 72 KB xuống 40,9 KB, content script
  giảm xuống 18,5 KB. `npm run verify` cuối cùng thành công, tổng build khoảng 785,7 KB.
- 2026-07-18: Thêm Appearance vào Profile với hai kiểu UI Classic/Liquid Glass và bốn palette
  Rừng xanh, Đại dương, Hoàng hôn, Tím. Lựa chọn được preview tức thì, lưu vào Chrome cache và
  `user_profiles`; Liquid Glass dùng nền phản chiếu, transparency, blur và highlight theo palette.
- 2026-07-19: Sửa trạng thái nút Lưu cài đặt Profile. Phân biệt rõ loading/saving với disabled
  do không còn thay đổi; sau khi lưu thành công nút dùng cursor mặc định thay vì cursor loading.
- 2026-07-19: Hoàn tất mục 10. Thêm Undo trong toast lưu từ và message xóa để refresh sidebar;
  command mở sidepanel, dark/system mode cho Classic/Liquid Glass, allow/include/exclude domain,
  bộ icon Chrome 16/32/48/128, Privacy Policy và Chrome Web Store release guide. Mở rộng verify
  để kiểm tra shortcut, icon, Undo, site access và dark mode trong production output.
- 2026-07-19: Sửa virtual list bị trống/mất row khi cuộn. Theo dõi thay đổi chiều cao layout bằng
  ResizeObserver để cập nhật scrollMargin sau khi panel đóng/mở, dùng requestAnimationFrame chống
  layout thrashing, tăng overscan lên 8 và khôi phục cập nhật đồng bộ mặc định của TanStack Virtual.
- 2026-07-19: Hoàn thiện độ tương phản cho Liquid Glass dark mode. Tách hệ màu glass riêng theo
  palette, để nền gradient hiển thị đúng, đồng bộ card/input/filter/profile/quiz/review và đổi các
  trạng thái success/error/selected sang nền tối có chữ dễ đọc. `npm run verify` thành công.
- 2026-07-19: Đồng bộ bảng màu Profile với nút lưu từ trên website. Content script đọc palette
  từ Chrome storage, cập nhật ngay khi cài đặt thay đổi và áp dụng màu tương ứng cho nút, hover,
  loading, success và Undo bên trong Shadow DOM. `npm run verify` thành công.
- 2026-07-19: Sửa loading card của nút lưu từ không thấy nội dung. Cấp vùng flex riêng cho cột
  chữ, đặt màu/size/visibility rõ ràng, giữ chiều cao tối thiểu và bổ sung `aria-busy` cùng nhãn
  trạng thái theo từ đang lưu.
- 2026-07-19: Sửa spinner loading không hiển thị do thẻ `span` inline không nhận đúng width/height.
  Chuyển spinner thành block 21px cố định, tăng tương phản hai cạnh và giữ tâm xoay ổn định.
- 2026-07-19: Thay spinner border bằng SVG 23px sau khi spinner HTML vẫn không hiển thị ổn định.
  SVG dùng cùng cơ chế render với icon success, gồm vòng nền mờ và cung đậm quay liên tục.
- 2026-07-20: Chuyển chuyển động spinner SVG từ CSS keyframe sang Web Animations API vì icon đã
  hiển thị nhưng đứng yên trong content script. SVG được quay trực tiếp 0–360 độ mỗi 720ms.
- 2026-07-20: Thêm cài đặt nguồn phát âm cho mọi nút loa. Người dùng có thể chọn Audio thật từ
  URL (tự fallback Web Speech khi lỗi) hoặc luôn dùng Web Speech API. Cài đặt được lưu trong
  Chrome cache và `user_profiles`, áp dụng cho danh sách, review và listening quiz.
- 2026-07-20: Tối giản card từ vựng bằng cách ẩn nguồn website, thời điểm đã lưu và lịch ôn lại;
  vẫn giữ dropdown thay đổi trạng thái Mới/Đang học/Đã thuộc.
- 2026-07-20: Bổ sung responsive cho card từ vựng. Card/group/loading được căn giữa và giới hạn
  rộng 680px khi side panel mở lớn; màn hình nhỏ giảm padding, cỡ chữ/action gap và chuyển dropdown
  trạng thái sang full width. Nội dung dài được wrap để không làm tràn card.
- 2026-07-20: Hoàn tất nhắc học hằng ngày bằng Chrome Alarms/Notifications. Profile cho phép bật,
  tắt và chọn giờ; alarm được khôi phục khi service worker chạy, notification báo số từ đến hạn
  và mở side panel khi nhấn. Thêm permissions cùng kiểm tra production tương ứng.
- 2026-07-20: Hoàn tất nâng lịch ôn sang FSRS-6 bằng `ts-fsrs`. Mỗi từ dùng lịch cũ trong hai lần
  đầu, tự migrate sang FSRS từ lần thứ ba, lưu stability/difficulty/state/steps/lapses và đặt mức
  nhớ mục tiêu 90%, tối đa 3650 ngày. Tách scheduler thành lazy chunk để main bundle dưới 500 KB.
- 2026-07-20: Chuyển xác nhận đăng ký từ link redirect sang mã OTP 6 số trong Side Panel. Thêm
  màn hình nhập mã, xác nhận bằng `verifyOtp`, gửi lại mã, mở lại màn hình khi đã có mã và trạng
  thái loading riêng cho từng thao tác. Bổ sung hướng dẫn cấu hình Confirm signup template.
- 2026-07-20: Tạm ẩn toàn bộ luồng tự đăng ký do giới hạn gói Supabase. Xóa nút tạo tài khoản,
  màn hình OTP, gửi lại mã và toàn bộ state/handler liên quan khỏi bundle; Side Panel chỉ giữ
  form đăng nhập cho tài khoản đã được tạo sẵn.
- 2026-07-20: Mở lại đăng ký email/mật khẩu không dùng OTP. Thêm tab đăng nhập/đăng ký,
  xác nhận mật khẩu, validation khớp mật khẩu và loading theo thao tác. Đăng ký thành công sẽ
  có session ngay khi Supabase đã bật signup và tắt Confirm email.
- 2026-07-20: Đổi nguồn tra nghĩa mặc định sang Tiếng Việt miễn phí (`free_vi`) cho profile mới,
  fallback khi đọc cài đặt và fallback trực tiếp của luồng tra từ. Cập nhật database default và
  đưa lựa chọn miễn phí lên đầu danh sách; không ghi đè cài đặt đã lưu của người dùng hiện có.
- 2026-07-18: Tạo roadmap. Bắt đầu mục 1.
- 2026-07-18: Hoàn tất mục 1. Thêm server-side OR-search, status filter, exact count,
  pagination 20 từ/trang, debounce 350ms và stale-request guard. TypeScript/build thành công.
- 2026-07-18: Hoàn tất mục 2. Content script tự thu thập context/title/domain/URL;
  thêm modal chỉnh sửa từ, nghĩa, IPA, ví dụ, ngữ cảnh và ghi chú. Bổ sung migration
  nullable cho dữ liệu cũ. TypeScript/build thành công.
- 2026-07-18: Hoàn tất mục 3. Thêm review queue, flashcard ẩn/hiện đáp án,
  bốn mức đánh giá, ease factor, interval và lịch ôn tự động. TypeScript/build thành công.
- 2026-07-18: Hoàn tất mục 4. Thêm năm chế độ quiz: từ sang nghĩa, nghĩa sang từ,
  nghe và nhập, trắc nghiệm, điền từ theo ngữ cảnh; có phản hồi tức thì, tiến độ và
  tổng kết điểm. Mỗi phiên lấy tối đa 60 từ và chọn ngẫu nhiên tối đa 10 câu.
  TypeScript/build thành công.
- 2026-07-18: Hoàn tất mục 5. Thêm review history cho spaced repetition và quiz,
  bảng tổng hợp hoạt động theo ngày, streak hiện tại/kỷ lục 12 tháng, tỷ lệ đúng 30 ngày,
  mục tiêu hằng ngày, biểu đồ 7 ngày và lịch sử gần đây. Dữ liệu được bảo vệ bằng RLS
  và cập nhật atomic qua Supabase RPC. TypeScript/build thành công.
- 2026-07-18: Hoàn tất mục 6. Chuyển dịch nghĩa sang Supabase Edge Function có xác thực JWT,
  OpenAI Structured Outputs theo câu ngữ cảnh, cache 30 ngày, rate limit 20 lượt/phút và
  fallback MyMemory server-side. Loại bỏ quyền host MyMemory khỏi extension; API key chỉ
  nằm trong Supabase secrets. TypeScript/build thành công.
- 2026-07-18: Bổ sung Profile và cài đặt nguồn tra nghĩa. Người dùng có thể bật OpenAI
  theo ngữ cảnh, dùng MyMemory miễn phí qua server hoặc chỉ dùng Dictionary API Anh–Anh.
  Cài đặt đồng bộ Supabase, cache trong Chrome và được áp dụng trước mỗi lần lưu từ.
- 2026-07-18: Hoàn tất mục 7. Lưu URL audio thật và accent từ Dictionary API cho từ mới;
  thêm lựa chọn giọng Anh-Mỹ/Anh-Anh trong Profile; dùng chung bộ phát cho danh sách, ôn tập
  và listening quiz, tự fallback Web Speech khi audio không có hoặc phát lỗi. TypeScript/build thành công.
- 2026-07-18: Hoàn tất mục 8. Thêm bảng collections có RLS, tags dạng mảng có GIN index,
  RPC tổng hợp tag, filter server-side và quản lý collection. Modal chỉnh sửa cho phép gắn tag/
  collection; card hiển thị chip và hỗ trợ lọc nhanh. TypeScript/build thành công.
