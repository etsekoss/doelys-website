import { ApplicationPage, applicationMetadata } from "@/components/careers/application-page";
export const dynamic = "force-dynamic";
export const metadata = applicationMetadata("fr");
export default function Page(props: PageProps<"/[locale]/candidature">) { return ApplicationPage(props, "fr"); }
