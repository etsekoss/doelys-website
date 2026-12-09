import type { ApplicationsContent } from "./applications-fr";

/** Proposals for local review; privacy terms require approval before public release. */
export const applicationsEn: ApplicationsContent = {
  title: "Your application", apply: "Apply", spontaneous: "Unsolicited application",
  intro: "Tell us about your experience and attach your CV. No account is needed.",
  required: "Fields marked with an asterisk (*) are required.",
  fields: { first_name: "First name", last_name: "Last name", email: "Email address", phone: "Phone number", cover_letter: "Cover letter", linkedin: "LinkedIn profile", portfolio: "Portfolio or GitHub", desired_role: "Preferred role or field", cv: "CV", privacy: "Privacy" },
  optional: "optional", cvHint: "One PDF file, up to 5 MB. Encrypted PDFs, attachments and active content are not accepted.",
  upload: { choose: "Select a PDF", drop: "or drag and drop your CV here", replace: "Replace file", remove: "Remove file", empty: "No file selected.", bytes: "bytes", kilobytes: "KB", megabytes: "MB" },
  privacy: "I have read the privacy rules concerning the processing of my application.", privacyLink: "Read the privacy rules",
  contact: "Contact",
  privacyNotice: "DOELYS uses this form and your CV to receive and review your application. Access is limited to authorized recruitment personnel. Required fields are needed to process your application. You can request access, correction or erasure of your data at privacy@doelys.com. No agreement to receive marketing communications is requested.",
  privacyPending: "Policy pending legal approval: unsuccessful applications have a 12-month period after closure, subject to a justified purpose and legal basis.",
  submit: "Send my application", pending: "Sending…",
  received: "Your application has been received. Thank you for your interest in DOELYS.",
  closed: "This application route is no longer available. View our current opportunities.",
  failure: "Your application could not be recorded. Please try again shortly.", tooMany: "You have made too many attempts. Please try again later.",
  check: "Check the highlighted fields below.", back: "Back to opportunities",
  errors: { required: "Complete this field.", email: "Enter a valid email address.", link: "Enter a full URL starting with https:// or http://.", invalid: "Check this field and its length.", privacy: "Confirm that you have read the privacy rules.", cv: "Attach a valid PDF up to 5 MB, without encryption or active content.", unsafe: "This file was rejected by the security check. Attach another PDF." },
  settingsHint: "Enable this option to show the unsolicited application form on the Careers page.", settingsSave: "Save setting", settingsSaved: "The setting has been saved.",
};
