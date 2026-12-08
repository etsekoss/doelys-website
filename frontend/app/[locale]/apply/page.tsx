import { ApplicationPage, applicationMetadata } from "@/components/careers/application-page";
export const dynamic = "force-dynamic";
export const metadata = applicationMetadata("en");
export default function Page(props: PageProps<"/[locale]/apply">) { return ApplicationPage(props, "en"); }
