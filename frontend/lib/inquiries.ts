export const inquiryFields = ["name", "email", "message"] as const;

export type InquiryField = (typeof inquiryFields)[number];

export type InquiryResult = {
  status: "success" | "invalid" | "too-many" | "failure";
  invalidFields?: InquiryField[];
  /** What the visitor typed, to fill the form again when scripts are disabled. */
  values?: Partial<Record<InquiryField, string>>;
};
