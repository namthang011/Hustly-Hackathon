import { z } from "zod";
export const questionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(10, "Nhập ít nhất 10 ký tự.")
    .max(4000, "Tối đa 4.000 ký tự."),
  consent: z.literal(true, {
    error: "Chỉ gửi dữ liệu công khai hoặc giả lập và xác nhận trước khi gửi.",
  }),
});
