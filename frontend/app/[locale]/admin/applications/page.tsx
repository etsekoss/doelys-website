import { ApplicationsList, recruitmentMetadata } from "@/components/admin/careers/application-pages";
export const generateMetadata = recruitmentMetadata;
export default function Page(props:PageProps<"/[locale]/admin/applications">) { return ApplicationsList(props); }
