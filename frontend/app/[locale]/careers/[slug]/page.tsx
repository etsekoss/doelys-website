import { JobPage, jobMetadata, type JobProps } from "@/components/careers/public-pages";
export const dynamic = "force-dynamic";
export const generateMetadata = (props: JobProps) => jobMetadata(props, "en");
export default function Page(props: JobProps) { return JobPage(props, "en"); }
