# Rà TC — MB02 Member management

Spec: `spec/Member-management-spec.md` (mục Member list, Create member).

## 0. Việc chung

| # | Loại | Chỗ chưa rõ | Đề xuất |
|---|---|---|---|
| 0.1 | Chưa biết tạo / dọn data | MB02-009 / 013: tạo rồi xoá hội viên trên môi trường dùng chung | Mỗi TC tạo hội viên có tên + email kèm ngày-giờ và tự xoá sau TC. Đúng không? **Có / Không** |
| 0.2 | Pre-Condition | MB02-015, 016, 017 cần đăng nhập vai trò User (không phải Admin) | Dùng tài khoản `user` đã khai trong biểu mẫu. Không cần làm gì |

## MB02 — Member management

### Khác spec

| TC | Chỗ chưa rõ (trích) | Đề xuất |
|---|---|---|
| MB02-004 | Expected: "5 rows are displayed". Spec: 10 dòng / trang (cùng ý với MB02-002) | TC cũ / trùng MB02-002 → (a) bỏ TC, hoặc (b) sửa Expected thành 10 dòng. Chọn **a / b** |
| MB02-018 | Objective: xuất CSV. Spec: "There is NO CSV export in this version" | (a) để TC chờ bản có chức năng (không auto), hoặc (b) bỏ TC. Chọn **a / b** |

### Thiếu Test Data

| TC | Chỗ chưa rõ (trích) | Đề xuất |
|---|---|---|
| MB02-012 | "Email: an existing email" | Dùng email của hội viên đầu tiên trong danh sách lúc chạy (script đọc từ bảng). Đúng không? **Có / Không** |
| MB02-014 | "Member: Abe Chika" — hội viên có sẵn, không ghi trong spec | Dùng đúng tên này nếu có trên môi trường; nếu không có thì TC Blocked. Đúng không? **Có / Không** |

## TC MANUAL (không auto)

| TC | Lý do |
|---|---|
| MB02-019 | UI – so với design |
| MB02-020 | UI – "dễ đọc / dễ dùng" không có tiêu chí cụ thể |

## Nhật ký duyệt
- 2026-10-18 22:05 · MB02 (20 TC: AUTO 17 · MANUAL 3) · tester OK: 0.1 Có; MB02-004 bỏ (xếp MANUAL, TC cũ); MB02-018 chờ bản có chức năng (pending); MB02-012, 014 Có (tự duyệt theo /uat)
