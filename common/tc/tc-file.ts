// Kiểm định dạng file TC đầu vào (TC_FILE) — công cụ đọc / ghi file Excel .xlsx, không đọc được .csv / .xls.
// Kiểm thêm TC_FILE không trỏ vào thư mục của dự án khác (sao chép thư mục dự án mà quên sửa .env → đọc / ghi nhầm Excel của dự án kia, 29/10).
import path from 'path';

const projectsDir = path.join(__dirname, '..', '..', 'projects');

/** Ném lỗi dễ hiểu nếu file TC không phải .xlsx (thay cho lỗi khó hiểu của thư viện Excel, vd. "is this a zip file?") */
export function assertExcelFile(file: string, envVar = 'TC_FILE') {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.xlsx' || ext === '.xlsm') return;
  const how =
    ext === '.csv' ? 'File .csv không chứa định dạng / sheet nên công cụ không đọc được. Mở file bằng Excel (hoặc Google Sheets → Tải xuống → .xlsx) rồi Lưu thành .xlsx, đặt tên sheet cho dễ nhớ (khai trong tcSheet của config.json).'
    : ext === '.xls' ? 'File .xls (Excel cũ) chưa được hỗ trợ. Mở bằng Excel rồi Lưu thành .xlsx.'
    : 'Chỉ đọc được file Excel .xlsx.';
  throw new Error(`${envVar} phải trỏ tới file .xlsx, hiện là "${path.basename(file)}" (${ext || 'không có đuôi'}). ${how}`);
}

/** File nằm trong projects/<dự án khác>/ → tên dự án đó; nằm trong dự án đang chạy hoặc ngoài projects/ → null */
export function otherProjectOf(file: string, project = process.env.PROJECT): string | null {
  if (!project) return null; // chưa biết dự án đang chạy thì không có "dự án khác" để so
  const rel = path.relative(projectsDir, path.resolve(file));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  const parts = rel.split(path.sep);
  if (parts.length < 2) return null; // file nằm thẳng trong projects/, không thuộc thư mục dự án nào
  return parts[0].toLowerCase() !== project.toLowerCase() ? parts[0] : null; // macOS không phân biệt hoa thường tên thư mục
}

/** Ném lỗi nếu file TC thuộc dự án khác, trước khi đọc hay ghi */
export function assertOwnTcFile(file: string, envVar = 'TC_FILE') {
  const other = otherProjectOf(file);
  if (other) throw new Error(`${envVar} trong projects/${process.env.PROJECT}/.env đang trỏ tới file của dự án khác (projects/${other}/…) → dừng, không đọc / ghi file của dự án đó. Sửa ${envVar} thành file trong projects/${process.env.PROJECT}/testcases/.`);
}
