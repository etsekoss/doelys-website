import type { InquiriesContent } from "./inquiries-fr";

export const inquiriesEn: InquiriesContent = {
  title: "Contact inquiries", description: "Read incoming inquiries and track their processing status.",
  navigation: "Administration navigation", overview: "Overview", management: "Management", security: "Account and security",
  deniedTitle: "Restricted access", deniedText: "Your role does not allow access to contact inquiries.",
  filters: "Filter inquiries", status: "Status", kind: "Type", allStatuses: "All statuses", allKinds: "All types",
  apply: "Apply", reset: "Reset", invalidFilters: "The filters or page number are invalid. Reset the list.",
  emptyTitle: "No inquiries to display", emptyText: "No inquiries match the current filters.",
  name: "Name", email: "Email address", date: "Received on", locale: "Inquiry language", message: "Message", details: "Open inquiry",
  previous: "Previous page", next: "Next page", page: "Page", total: "Inquiries found", back: "Back to inquiries",
  detailTitle: "Inquiry details", reference: "Reference", treatment: "Processing", save: "Save status", saving: "Saving…",
  saved: "The status has been saved.", conflict: "This inquiry was changed in the meantime. Its current status is shown; check it before trying again.",
  failure: "The status could not be saved. Try again.", invalid: "Choose a valid status.",
  forbidden: "This action could not be verified. Reload the page and try again.",
  notFound: "Inquiry not found", notFoundText: "This inquiry does not exist or is no longer available.",
  statuses: { new: "New", in_progress: "In progress", closed: "Closed" },
  kinds: { contact: "Contact", quote: "Quote" }, languages: { fr: "French", en: "English" },
};
