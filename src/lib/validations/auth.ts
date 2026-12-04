import { z } from "zod";
import { fiscalFields } from "@/lib/validations/profile";

export const usernameSchema = z
  .string()
  .min(3, "El nombre de usuario debe tener al menos 3 caracteres")
  .max(30, "El nombre de usuario debe tener menos de 30 caracteres")
  .regex(/^[a-z0-9_-]+$/, "Solo minúsculas, números, guiones y guiones bajos");

export const loginSchema = z.object({
  email: z.string().email("Ingresá un correo válido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Ingresá un correo válido"),
});

export const newPasswordSchema = z
  .object({
    password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export const agentSignupSchema = z.object({
  email: z.string().email("Ingresá un correo válido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
  username: usernameSchema,
  fullName: z.string().min(2, "Ingresá tu nombre completo"),
  phone: z.string().min(6, "Ingresá un teléfono de contacto"),
  city: z.string().min(2, "Ingresá tu ciudad"),
  ruc: z
    .string()
    .min(5, "Ingresá un RUC válido")
    .regex(/^[\d.-]+$/, "El RUC solo puede tener números, puntos y guiones"),
  // Billing data for the electronic invoice (see lib/billing/taxpayer.ts).
  ...fiscalFields,
});

export const userSignupSchema = z.object({
  email: z.string().email("Ingresá un correo válido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
  username: usernameSchema,
  fullName: z.string().min(2, "Ingresá tu nombre completo"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type AgentSignupInput = z.infer<typeof agentSignupSchema>;
export type UserSignupInput = z.infer<typeof userSignupSchema>;
