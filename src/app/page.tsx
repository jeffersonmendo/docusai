import { redirect } from "next/navigation";
import i18nConfig from "@/i18n-config";

export default function Page() {
  redirect(i18nConfig.defaultLocale);
}
