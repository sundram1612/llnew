import { z } from "zod";

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(2, "Please enter your email or Student ID").optional(),
    email: z.string().trim().min(2, "Please enter your email or Student ID").optional(),
    password: z.string().min(6, "Password must be at least 6 characters"),
    captchaToken: z.string().min(1, "Please wait for CAPTCHA to load and try again"),
    captchaInput: z.string().trim().min(1, "Please enter the CAPTCHA code"),
  })
  .refine((data) => Boolean(data.identifier || data.email), {
    message: "Please enter your email or Student ID",
    path: ["identifier"],
  });

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  studentId: z.string().trim().min(3, "Student ID is required (at least 3 characters)"),
  phone: z.string().optional().or(z.literal("")),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
