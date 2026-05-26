import { z } from "zod";

export const updateProfileSchema = z.object({
  full_name: z
    .string()
    .max(100, "Full name must be at most 100 characters")
    .optional(),
  bio: z.string().max(500, "Bio must be at most 500 characters").optional(),
  avatar_url: z
    .string()
    .url("Invalid avatar URL")
    .regex(/^https?:\/\//, "Avatar URL must start with http:// or https://")
    .max(255)
    .optional()
    .nullable(),
  cover_url: z
    .string()
    .url("Invalid cover URL")
    .regex(/^https?:\/\//, "Cover URL must start with http:// or https://")
    .max(255)
    .optional()
    .nullable(),
  gender: z
    .enum(["male", "female", "other", "prefer_not_to_say"])
    .optional()
    .nullable(),
  dob: z
    .string()
    .refine((val) => {
      const date = new Date(val);
      return !isNaN(date.getTime()) && date < new Date();
    }, "Date of birth must be a valid past date")
    .optional()
    .nullable(),
  location: z
    .string()
    .max(100, "Location must be at most 100 characters")
    .optional()
    .nullable(),
  website: z
    .string()
    .url("Invalid website URL")
    .regex(/^https?:\/\//, "Website must start with http:// or https://")
    .max(255)
    .optional()
    .nullable(),
});
