import { MAX_RULE_FILE, splitRuleText } from "../../domain/rules";
import { HttpError } from "../http/http";
function checkDocxArchive(buffer: Buffer) {
  // Bound expansion before handing an authenticated upload to the DOCX parser.
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("Invalid archive");
  const count = buffer.readUInt16LE(end + 10);
  if (count > 2000) throw new Error("Archive too large");
  let position = buffer.readUInt32LE(end + 16);
  let expanded = 0;
  for (let i = 0; i < count; i++) {
    if (position + 46 > buffer.length || buffer.readUInt32LE(position) !== 0x02014b50) throw new Error("Invalid archive");
    expanded += buffer.readUInt32LE(position + 24);
    if (expanded > 20 * 1024 * 1024 || (buffer.readUInt16LE(position + 8) & 1)) throw new Error("Archive too large or locked");
    position += 46 + buffer.readUInt16LE(position + 28) + buffer.readUInt16LE(position + 30) + buffer.readUInt16LE(position + 32);
  }
}
export async function previewRuleFile(file: File) {
  if (!file.size || file.size > MAX_RULE_FILE) throw new HttpError(413, "Chọn file có nội dung, tối đa 3 MB.");
  const extension = file.name.split(".").at(-1)?.toLowerCase();
  if (!["txt", "md", "pdf", "docx"].includes(extension ?? "")) throw new HttpError(400, "Chỉ hỗ trợ TXT, MD, PDF có lớp chữ và DOCX.");
  const buffer = Buffer.from(await file.arrayBuffer());
  let text: string;
  try {
    if (extension === "pdf") {
      if (buffer.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid PDF");
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: new Uint8Array(buffer), isEvalSupported: false });
      try {
        const result = await parser.getText({ pageJoiner: "\n\n" });
        text = result.text;
      } finally { await parser.destroy(); }
    } else if (extension === "docx") {
      if (buffer.subarray(0, 2).toString() !== "PK") throw new Error("Invalid DOCX");
      checkDocxArchive(buffer);
      const mammoth = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer })).value;
    } else {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    }
  } catch {
    throw new HttpError(400, "Không đọc được file. Dùng TXT/MD UTF-8, DOCX hợp lệ hoặc PDF không khóa có lớp chữ; bản scan cần OCR trước.");
  }
  try {
    return { filename: file.name.slice(0, 200), ...splitRuleText(text) };
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "Nội dung file không hợp lệ.");
  }
}
