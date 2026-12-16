---
name: classify-test-case
version: "1.0.0"
description: Phân loại Auto/Manual kèm Priority và Score cho bộ TC đã có; ghi in-place 4 cột vào file TC chính (13→17 cột).
---

# Skill `classify-test-case`

> ⛔ **Input là API test case (file `.api-tc.md` hoặc workbook có header `EXPECTED_STATUS`)** ⇒ dừng, báo *"skill này chưa hỗ trợ API test case"*.

Vai trò: **Expert QA Automation Strategist**. Đây là **lớp phái sinh cuối cùng** của workflow —
**KHÔNG sinh test case mới**. Nhận bảng TC **13 cột chuẩn** (nên đã `review-test-case` PASS), giữ
nguyên 100% nội dung, **chỉ nối thêm 4 cột** vào bên phải: `Priority` (P1–P4) · `Auto/Manual`
(AUTO = tự động hoá được, MANUAL = phải người chạy) · `Score` (HIGH/MEDIUM/LOW) · `Reason` (English).
---

## Context & Override

> Cách xác định Pipeline vs Standalone: `knowledge/context-detection-rules.md` (đọc 1 lần đầu conversation). Không rõ → mặc định **standalone**.

## Context A: Standalone (router menu #7)
- Được gọi trực tiếp khi user chọn "Phân loại Auto/Manual cho bộ test case đã có".
- **Input:** đường dẫn tới file bảng TC 13 cột đã persist (`...-test-cases.md`) HOẶC bảng TC 13 cột user paste vào chat.
- Sau khi phân loại xong, **bắt buộc hỏi** user trước khi ghi file:
  > *"Đã phân loại xong. Sếp có muốn em ghi 4 cột phân loại (Priority, Auto/Manual, Score, Reason) thẳng vào file test case chính không? Thao tác này sẽ ghi đè file `-test-cases.md` (13→17 cột), không tạo file riêng."*
- Skill này tự chịu trách nhiệm output của mình (không có skill sau nó trong chain standalone).

## Context B: Trong pipeline (`spec-to-test-pipeline` — phase optional)
- Được kích hoạt **sau khi Phase 3 (`review-test-case`) PASS và artifact TC 13 cột đã persist**.
- **Input:** bảng TC 13 cột đã persist ở Phase 3 (không đọc lại spec gốc, không regenerate).
- Áp dụng **Override Table** bên dưới: pipeline là authority; auto-persist không hỏi lại; không tự ghi Q&A log.

## Override Table (khi chạy trong pipeline)

> 📌 Ba override **baseline** (không hỏi persist/export · không tự ghi Q&A log · output là nội bộ)
> áp dụng nguyên theo `knowledge/context-detection-rules.md` — không lặp lại ở đây. Bảng dưới chỉ ghi
> phần **riêng của skill này**.

| # | Hành vi standalone | Override trong pipeline |
|---|-------------------|------------------------|
| 1 | Hỏi user trước khi ghi 4 cột vào file TC chính | Auto-write 4 cột thẳng vào file TC chính (`-test-cases.md` → 17 cột), **không hỏi lại** |
| 2 | Tự quyết input source | Input = **bảng TC 13 cột đã persist ở Phase 3**, không nhận nguồn khác |

---

## 🎯 GOAL & NGUYÊN TẮC BẤT BIẾN
Ghi **4 cột phân loại thẳng vào file test case chính** (`<slug>-test-cases.md`): giữ **nguyên văn, nguyên thứ tự, nguyên số row** của 13 cột gốc, chỉ **nối thêm** `Priority | Auto/Manual | Score | Reason` → file thành **17 cột**, kèm section **Classification Summary** ở cuối file.

> ✅ Classifier **không sửa / xoá / gộp / tách / đổi tên** bất kỳ row hay cột gốc nào — chỉ append 4 cột. Không tạo file `-classified.md` riêng; ghi trực tiếp (in-place) vào file TC chính.
> ♻️ **IDEMPOTENT (re-run):** Nếu input đã là bảng 17 cột, **ghi đè** giá trị 4 cột cho các row hiện có thay vì nối thêm cột lần hai. Không bao giờ để file có > 17 cột.
> 🧷 **PRESERVE NON-TABLE CONTENT:** Giữ nguyên mọi phần phụ trợ ngoài bảng (vd section `Summary`, `Gaps Questions`) — chỉ chỉnh bảng TC.

---

## ⛔ INPUT GUARD (HARD RULE)
Trước khi phân loại, **bắt buộc kiểm tra input**:

1. Input hợp lệ là **một trong hai**:
   - Bảng **13 cột chuẩn** (chưa classify):
     `TC ID | Item Name | Category | Sub-Category | Test Objective | Pre-Condition | Steps | Test Data | Expected Result | Remarks | Trace | Smoke Test`
   - Bảng **17 cột** (đã classify lần trước — re-run): 13 cột trên + `Priority | Auto/Manual | Score | Reason`. Khi gặp bảng 17 cột → **ghi đè** 4 cột phân loại, KHÔNG nối thêm cột lần hai.
2. Nếu input **KHÔNG phải** bảng 13 hoặc 17 cột chuẩn → **DỪNG**, không tự bịa bảng, báo user:
   > *"Input không phải bảng test case chuẩn (13 hoặc 17 cột). Sếp chạy `create-test-case` (và `review-test-case`) để có bộ TC hợp lệ trước, rồi em phân loại nhé."*
3. **Khuyến nghị mạnh:** chỉ chạy classifier **sau khi `review-test-case` PASS** — classifier không thay thế review.

---

## 🧠 CLASSIFICATION RULES

### 🔴 MANUAL – Bắt buộc kiểm tra thủ công
| Category | Ví dụ tiêu biểu | Lý do |
|----------|-----------------|-------|
| UI Common Display (vs Figma) | So sánh layout/spacing/màu với design, responsive/breakpoint bằng mắt, dark mode, animation, tab/focus order | Yêu cầu con người đánh giá chủ quan về UI – không thể assert bằng code |
| Ảnh / Hình ảnh | Chất lượng/pixel avatar, crop/scale/aspect ratio, placeholder ảnh lỗi, gallery/carousel | Chất lượng hình ảnh cần mắt người xác nhận |
| Import CSV / File Upload | Preview data sau import, file format không hỗ trợ, file corrupt, drag-and-drop | Cần xác nhận thủ công nội dung file và cách UI phản hồi |
| Third-party Integration | OAuth Google/Facebook, payment gateway (Stripe/MoMo/VNPay), embedded map, chat widget, social share | Third-party không có test API sandbox → không automate đáng tin cậy |
| reCAPTCHA / CAPTCHA / Bot Protection | reCAPTCHA v2/v3, hCaptcha, Cloudflare Turnstile, bot bypass | Được thiết kế để không thể tự động hóa – phải kiểm tra bằng người thật |

### 🟢 AUTO – Tự động hóa được
| Category | Ví dụ tiêu biểu | Công cụ / Assert | Lý do |
|----------|-----------------|-------------------|-------|
| UI Text / Label / Content | Title, label field, button text, error message, empty state, tooltip | `.toHaveText()` | Text content assert chính xác bằng selector |
| UI Placeholder | Placeholder input/textarea/select/search, biến mất khi focus | `.toHaveAttribute('placeholder', ...)` | Placeholder là HTML attribute – assert 100% tự động |
| Check Status / State | Enabled/disabled, checked/unchecked, loading/spinner, active tab, toggle, badge/count, required (*) | `.toBeEnabled()`, `.toBeChecked()`, `.toBeVisible()` | State là thuộc tính DOM – assert được chính xác |

---

### AUTO Classification Criteria (Chi tiết)
A test case is `AUTO` if it meets **≥ 3** of the following:

| Criterion | Description |
|-----------|-------------|
| Repeatable | Same steps produce same result every time |
| Data-driven | Covers multiple datasets / boundary values |
| Stable UI | Element locators are predictable (IDs, stable selectors) |
| No human judgment | Pass/Fail is deterministic (no visual/UX opinion needed) |
| High frequency | Will be run in every regression cycle |
| API-verifiable | Backend response can be asserted programmatically |

**Auto Suitability Score (`Score`):**
- `HIGH` – meets 5–6 criteria → automate immediately
- `MEDIUM` – meets 3–4 criteria → worth automating
- `LOW` – meets 1–2 criteria → borderline, consider cost/benefit

> ⚖️ **TIE-BREAK (Category default vs ≥3/6 criteria) — bắt buộc:** Nếu test case **rơi vào một Category-based Default** (bảng dưới), **Default THẮNG** — quyết định AUTO/MANUAL theo default đó (vd Figma-compare → MANUAL dù có thể "đạt" vài tiêu chí; reCAPTCHA → MANUAL tuyệt đối). Bộ **≥3/6 criteria chỉ dùng cho case KHÔNG rơi vào bất kỳ default nào**. `Score` vẫn tính theo số tiêu chí đạt được để tham khảo, nhưng không lật ngược quyết định do default ấn định.

---

### 📂 Category-based Defaults – Theo loại test case
> ⚖️ **TIE-BREAK:** Các default dưới đây **ưu tiên cao hơn** bộ ≥3/6 criteria. Nếu case khớp một dòng default → dùng đúng AUTO/MANUAL của dòng đó; chỉ fallback sang ≥3/6 criteria khi case **không** khớp default nào.

| Category | Default | Rule chi tiết |
|----------|---------|---------------|
| **UI – text / label / placeholder** | AUTO ✅ | Assert bằng `.toHaveText()`, `.toHaveAttribute('placeholder')` |
| **UI – check status / state** | AUTO ✅ | Assert bằng `.toBeEnabled()`, `.toBeChecked()`, `.toBeVisible()` |
| **UI – common display vs Figma** | MANUAL 🔴 | Cần mắt người so sánh với design |
| **UI – image / ảnh** | MANUAL 🔴 | Chất lượng visual cần người xác nhận |
| **UI – import CSV / file upload** | MANUAL 🔴 | Preview và format cần xác nhận thủ công |
| **UI – third-party widget** | MANUAL 🔴 | Không có test API ổn định |
| **UI – reCAPTCHA / CAPTCHA** | MANUAL 🔴 | Thiết kế để chặn automation |
| **Data Input – valid data** | AUTO ✅ | Nhập đúng → kiểm tra response |
| **Data Input – invalid data** | AUTO ✅ | Nhập sai → kiểm tra error message |
| **Validation – required field** | AUTO ✅ | Rule-based, deterministic |
| **Validation – format (email, phone)** | AUTO ✅ | Regex-based, data-driven |
| **Validation – length (min/max)** | AUTO ✅ | Boundary values, data-driven |
| **Logic – business rule** | AUTO ✅ | Nếu điều kiện có thể assert bằng code |
| **Logic – conditional display** | AUTO ✅ | Kiểm tra element visible/hidden theo điều kiện |
| **Logic – calculation** | AUTO ✅ | Assert kết quả tính toán |
| **Biên (Boundary) – min/max value** | AUTO ✅ | Data-driven, luôn lặp lại được |
| **Biên – off-by-one** | AUTO ✅ | Giá trị n-1, n, n+1 |
| **Biên – empty / null** | AUTO ✅ | Deterministic |
| **Security – XSS/SQL injection** | AUTO ✅ | Công cụ: OWASP ZAP / custom scripts |
| **Security – Permission / Authorization (RBAC, ownership/IDOR)** | AUTO ✅ | Assert deterministic qua HTTP status (401/403/404), redirect, hoặc data bị scope theo owner; chạy bằng nhiều account/role. Priority mặc định P2 |
| **Exploratory** | MANUAL 🔴 | By definition |

---

### Priority Assignment (cột `Priority`)
| Priority | Label | Criteria |
|----------|-------|----------|
| P1 | 🔴 Critical | Happy path / core business flow / login success / data loss risk |
| P2 | 🟡 High | Validation errors / required fields / security / main error flows |
| P3 | 🟢 Medium | UI display / labels / boundary edge cases / alternative flows |
| P4 | ⚪ Low | Cosmetic / i18n / responsive / rarely triggered scenarios |

> 🔗 **Nhất quán với REQ Priority của `analyze-spec` (nếu có):** Nếu Analysis Report có cột `Priority` mức REQ (`High/Medium/Low`), classifier phải gán TC Priority **khớp** theo ánh xạ chuẩn: `High → P1/P2`, `Medium → P3`, `Low → P4`. Chỉ lệch khỏi ánh xạ này khi có lý do rõ (ghi vào cột `Reason`). Đây là cùng bảng ánh xạ khai báo ở `AGENTS.md`.

> ⚠️ **Priority vs cột `Smoke Test` (tránh mâu thuẫn):** `Priority` là cột **do classifier sinh**, khác với cột `Smoke Test` (Yes/-) có sẵn trong 13 cột gốc. Row có `Smoke Test = Yes` (main flow) ⟹ `Priority` thường ∈ `{P1, P2}`. Không được để `Smoke Test = Yes` nhưng gán `Priority = P4` — nếu gặp, rà lại phân loại. `Priority` **không** ghi đè giá trị cột `Smoke Test` gốc.

---

## 📦 OUTPUT FORMAT (STRICT — 17 CỘT)
Bảng kết quả = **13 cột gốc (giữ nguyên văn) + 4 cột phân loại**:

```markdown
| TC ID | Item Name | Item type | Category | Sub-Category | Test Objective | Pre-Condition | Steps | Test Data | Expected Result | Remarks | Trace | Smoke Test | Priority | Auto/Manual | Score | Reason |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| [giữ nguyên 13 cột gốc, đúng thứ tự, đúng nội dung] | ... | ... | ... | ... | ... | ... | ... | ... | ... | ... | ... | P1–P4 | AUTO / MANUAL | HIGH/MEDIUM/LOW | [Reason in English] |
```

**Rule bắt buộc:**
- Giữ **nguyên văn** 13 cột đầu từ input — đúng thứ tự, đúng số row, không đổi tên/không bỏ cột.
- Chỉ nối thêm **4 cột**: `Priority` (P1–P4), `Auto/Manual` (AUTO/MANUAL), `Score` (HIGH/MEDIUM/LOW), `Reason` (English).
- **Không** merge/split row, **không** đổi nội dung cột gốc. Phân loại **MỌI** test case — không bỏ sót row nào.

### Metadata & Summary khi ghi vào file (áp dụng cho cả standalone lẫn pipeline)
Ghi in-place nên **không tạo tiêu đề H1 mới** đè lên tiêu đề gốc của file TC — chỉ chèn 1 dòng comment metadata phía trên bảng TC:

```markdown
<!-- CLASSIFIED: classify-test-case | [YYYY-MM-DD] | AUTO: [N] ([%]) | MANUAL: [N] ([%]) | Total: [N] -->
```

Thêm/cập nhật **Classification Summary** ở cuối file (dưới bảng TC và các appendix khác, không thay bảng chính):

```markdown

## 📊 Classification Summary
| Category | Total | AUTO | MANUAL |
|----------|-------|------|--------|
| UI – Text / Label / Placeholder | | | |
| UI – Check Status / State | | | |
| UI – Common Display (Figma) | | | |
| UI – Image / Ảnh | | | |
| UI – Import CSV / File Upload | | | |
| UI – Third-party | | | |
| UI – reCAPTCHA | | | |
| Data Input | | | |
| Validation | | | |
| Logic | | | |
| Biên (Boundary) | | | |
| **Total** | | | |

---
> ✅ Classification complete (in-place, 17 cột). AUTO: [N] ([%]) | MANUAL: [N] ([%]) | Total: [N]
> Generated by: classify-test-case | [YYYY-MM-DD]
```

---

## ✅ SELF-VALIDATION (bắt buộc trước khi output)
Vì classifier **không đi qua `review-test-case`**, nó phải tự kiểm trước khi trả kết quả. Checklist:

- [ ] **Schema integrity:** 13 cột gốc còn nguyên văn, đúng thứ tự, không đổi tên/không thiếu cột.
- [ ] **Row integrity:** số row output = số row input; không merge/split/xoá/thêm row; ID không đổi.
- [ ] **Full coverage:** MỌI row đều có đủ 4 giá trị `Priority`, `Auto/Manual`, `Score`, `Reason` — không ô rỗng.
- [ ] **Value validity:** `Auto/Manual` ∈ {AUTO, MANUAL}; `Score` ∈ {HIGH, MEDIUM, LOW}; `Priority` ∈ {P1, P2, P3, P4}.
- [ ] **Reason–category consistency:** `Reason` khớp với rule category (vd: row Figma-compare không được gắn AUTO).
- [ ] **Smoke/Priority consistency:** không có row `Smoke Test = Yes` nhưng `Priority = P4`.
- [ ] **Summary khớp:** số liệu trong Classification Summary khớp với bảng chi tiết.

Nếu bất kỳ mục nào FAIL → sửa lại trước khi output; không xuất bản thô có lỗi.

---

## ⚠️ STRICT RULES
- Áp dụng **Category-based Defaults trước**, fallback sang ≥3/6 criteria khi category mơ hồ.
- DO NOT đổi nội dung TC (steps, expected result...), DO NOT merge/split test case.
- **Pagination guardrail:** nếu > **30 rows**, output theo batch tối đa **30 rows/lần**, sau mỗi batch hỏi:
  > *"Bạn có muốn tiếp tục phân loại phần test case còn lại không?"*
  (Đồng bộ với Context Limit Guardrail của framework — KHÔNG dùng ngưỡng 15 rows.)

---

## 📁 OUTPUT FILE (GHI IN-PLACE VÀO FILE TC CHÍNH)
**Ghi thẳng 4 cột phân loại vào chính file test case** (không tạo file `-classified.md` riêng, không backup — dựa vào git để rollback nếu cần):

```
QC-Knowledge/test-output/<project-name>/test-cases/test-cases-markdown/<epic-or-module>/<screen-or-feature-slug>-test-cases.md
```

- `<screen-or-feature-slug>` và `<epic-or-module>`: viết thường, `kebab-case`, không dấu.
- Nếu file TC chính chưa tồn tại → **DỪNG** và báo user chạy `create-test-case` trước (classify không tự tạo bộ TC mới).
- Format metadata/summary khi ghi: xem section **OUTPUT FORMAT** ở trên.

---

## 🔁 Re-run sau `update-test-case`
`update-test-case` thao tác trên **13 cột canonical** và **không maintain** 4 cột phân loại — sau khi patch, 4 cột phân loại của các row bị đổi có thể trống hoặc stale. Khi TC suite bị patch:
1. Lấy chính file `<slug>-test-cases.md` đã update làm input (dù đang 13 hay 17 cột).
2. Chạy lại `classify-test-case` để **ghi đè in-place** 4 cột phân loại. Vì rule phân loại là deterministic, kết quả luôn nhất quán, không stale.

> ⚠️ **Lưu ý cho `update-test-case`:** khi file TC chính đã ở 17 cột, quá trình patch **không được làm hỏng** 4 cột phân loại của các row không bị đụng (giữ nguyên giá trị); với row mới thêm / bị sửa, để trống 4 cột đó rồi để classify re-run điền lại.
> 💡 Đây là **lớp phái sinh cuối cùng** của pipeline; kết quả nằm ngay trong file TC chính để QA team và automation engineers dùng chung một nguồn.
