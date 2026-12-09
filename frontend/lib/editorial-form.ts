import "server-only";
import { AdminApiError } from "./admin-api";

export const formValue = (form: URLSearchParams | FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};
export function formRevision(form: URLSearchParams | FormData) {
  const value = formValue(form, "expected_revision");
  if (!/^(0|[1-9][0-9]{0,8})$/.test(value)) throw new AdminApiError(422);
  return Number(value);
}
