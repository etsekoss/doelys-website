import { ApplicationProfile, recruitmentMetadata } from "@/components/admin/careers/application-pages";
export const generateMetadata = recruitmentMetadata;
export default function Page(props:PageProps<"/[locale]/admin/applications/[id]">) { return ApplicationProfile(props); }
