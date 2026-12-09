import { CareersPage, careersMetadata, type IndexProps } from "@/components/careers/public-pages";
export const dynamic = "force-dynamic";
export const generateMetadata = (props: IndexProps) => careersMetadata(props, "en");
export default function Page(props: IndexProps) { return CareersPage(props, "en"); }
