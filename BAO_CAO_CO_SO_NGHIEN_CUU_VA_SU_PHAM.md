# THUYẾT MINH CƠ SỞ KHOA HỌC & THIẾT KẾ HỆ THỐNG
## ELECTRO-QUEST 3D: ĐẤU TRƯỜNG TĨNH ĐIỆN — PHÁ GIÁP NGỤY BIỆN
**Đề tài NCKH cấp Trường (Mã số 503) — Khoa Vật lý, Trường ĐHSP, Đại học Huế**  
**Chủ đề:** Điện trường – Vật lý 11 (Chương trình GDPT 2018)

---

## 1. Tính nhất quán giữa Cơ sở Lý luận và Sản phẩm Thực nghiệm 3D

Sản phẩm chính thức của đề tài là hệ thống mô phỏng tương tác **3D WebGL (`index.html`, `scene-3d.js`, `electro-quest-data.js`, `game.js`, `styles.css`)**, vận hành thuần túy bằng **Hệ chuyên gia dựa trên luật ràng buộc (*Constraint-Based Modeling* — Ohlsson, 1994; VanLehn et al., 2005)** kết hợp cơ chế **Dự đoán – Quan sát – Giải thích (*POE*, White & Gunstone, 1992)**.

- **Tính trung thực về công nghệ:** Toàn bộ quá trình dẫn dắt 4 Pha, bẫy ngộ nhận của cố vấn đội hình, gợi ý 3 mức và phản hồi giải thích sai trong phiên bản lớp học chạy **100% theo mô hình kịch bản ràng buộc kiểm duyệt sẵn (Rule-based Symbolic Agent)** để bảo đảm **0% ảo giác kiến thức vật lý**, không lộ khóa API trên trình duyệt học sinh và hoạt động ổn định tại phòng máy THPT không cần Internet. Cổng Giáo Viên ẩn (`Ctrl + Shift + G`) cho phép tích hợp thêm Webhook Google Sheets / Proxy server khi triển khai thu thập dữ liệu tập trung.
- **Tối ưu hiệu năng phòng máy THPT:** Bộ dựng `scene-3d.js` tách riêng vòng đời đối tượng Boss khỏi khung mô phỏng (`enemyRootGroup` vs `simGroup`), giải phóng bộ nhớ hình học và vật liệu WebGL (`geometry.dispose()`, `material.dispose()`) sau mỗi khung cập nhật và giới hạn `pixelRatio ≤ 1.5`, `shadowMap 512×512` để chạy mượt trên card đồ họa tích hợp Intel HD.

---

## 2. Cấu trúc 03 Phụ bản — Vòng lặp 4 Pha — 6 Thẻ Định Luật

| Phụ bản | Đối tượng trong game | Thí nghiệm 3D & Bản chất Vật lý 11 | Ngộ nhận cần phản biện |
| :--- | :--- | :--- | :--- |
| **PB1: Trường Tĩnh Điện** | 1. *Khủng Long Bạo Chúa*<br>2. *Khủng Long (Bóng Ma)* | • Định luật Coulomb & Newton III: đo $|\vec{F}_{12}| = |\vec{F}_{21}| = \frac{k|q_1 q_2|}{\varepsilon r^2}$ theo $r$ (m) và môi trường $\varepsilon$ (Không khí $\varepsilon=1$, Nước cất $\varepsilon=81$).<br>• Khái niệm cường độ điện trường: thử $q=+2\text{ nC}, q=-2\text{ nC}$ và rút bỏ $q=0$ để thấy $\vec{E}$ độc lập với $q$. | • Tưởng lực tác dụng lên điện tích nhỏ lớn hơn.<br>• Tưởng rút bỏ $q$ thì $\vec{E}=0$ hoặc đổi dấu $q$ làm $\vec{E}$ đảo chiều. |
| **PB2: Vectơ & Quỹ Đạo** | 1. *Voi Siêu To*<br>2. *Voi (Pháo Thủ)* | • Chồng chất điện trường $\vec{E} = \vec{E}_1 + \vec{E}_2$ dọc trục nối $+Q$ và $-Q$ với độ lớn mũi tên tỉ lệ $1/r^2$ thực.<br>• Quỹ đạo Parabol $y = \frac{|q|UL^2}{2mdv_0^2}$ của chùm $e^-$ trong tụ phẳng + bay thẳng tiếp tuyến tới bia $(+2{,}0\text{ cm})$. | • Cộng đại số $(+Q)+(-Q)=0$ tại trung điểm.<br>• Nhầm chiều lệch của electron theo chiều $\vec{E}$. |
| **PB3: Chúa Tể Tụ Điện** | *Sư Tử Chúa Tể* (200 HP, 2 lớp giáp) | • Bảo toàn điện tích $Q = \text{const}$ khi **Ngắt K** (kéo giãn $d \Rightarrow C$ giảm, $U$ và $W = \frac{Q^2}{2C}$ tăng).<br>• **Pha Hóa Cuồng (≤ 50% HP):** Đảo sang **Đóng K** ($U = \text{const}$) và chèn tấm điện môi thủy tinh ($\varepsilon=2$, bề dày cố định) $\Rightarrow Q = CU$ và $W = \frac{1}{2}CU^2$ tăng. | • Đánh tráo điều kiện biên $Q = \text{const}$ với $U = \text{const}$ khi tính năng lượng tụ điện. |

---

## 3. Thiết kế Đo lường Chống Nhiễu Dữ liệu & Triangulation (SPSS)

1. **Chống hiệu ứng Hawthorne & Che khuất mô hình:**
   - Gỡ bỏ hoàn toàn các nhãn nghiên cứu (`SPSS`, `Rubric`, `Xuất CSV`, `Giàn giáo`) khỏi màn hình học sinh; chuyển vào **Cổng Giáo Viên ẩn (`Ctrl + Shift + G`)**.
   - Tách `.phase-dock` thành khung độc lập bên dưới Canvas 3D nên trên màn hình `1366×768` mô hình 3D không bị câu hỏi che khuất.
2. **Kiểm soát thiên kiến & Thử-sai (Anti-Gaming):**
   - Toàn bộ câu hỏi ở Pha 2, Pha 3, Pha 4 đều qua hàm `shuffleChoices()` để loại bỏ thiên kiến vị trí đáp án.
   - Bắt buộc nhập Họ tên/Mã số (kèm `Session_UUID` duy nhất) và khóa tuyến tính `PB1 → PB2 → PB3`.
   - Nhật kí `.csv` tách bạch **`First_Attempt_Score`** (không bị ghi đè khi bấm thử lại) với `Best_Score`, đồng thời ghi nhận `Retries`, `Hints_Used`, `Fast_Guesses` (`< 2.5s`) và `Think_Time_Sec` để tự động hạ trần điểm Rubric `TC1–TC4` khi phát hiện đoán mò.
   - **Thẩm định chéo (Triangulation):** Trong thực nghiệm sư phạm, điểm Rubric hành vi trong game được đối chiếu chéo với **bài kiểm tra độc lập Pre-test / Post-test** trên giấy/Google Form để kiểm định độ tin cậy trước khi xử lý thống kê.
