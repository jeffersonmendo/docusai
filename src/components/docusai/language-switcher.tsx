"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { useTranslation } from "react-i18next";
import { IconLanguage } from "@/components/icons/reicon";
import {
  DropdownMenuGroup,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import type { Locale } from "@/i18n-config";
import { withLocalePathname } from "@/lib/locale-path";

const languageOptions: Array<{ label: string; locale: Locale }> = [
  { label: "Español", locale: "es" },
  { label: "English", locale: "en" },
];

export function LanguageMenuItems() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { i18n, t } = useTranslation("common");
  const [isPending, startTransition] = useTransition();
  const currentLocale = i18n.language === "en" ? "en" : "es";

  const changeLocale = (locale: Locale) => {
    if (locale === currentLocale || isPending) {
      return;
    }

    startTransition(async () => {
      const response = await fetch("/api/locale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });

      if (!response.ok) {
        return;
      }

      await i18n.changeLanguage(locale);

      const nextPathname = withLocalePathname(locale, pathname || "/");
      const queryString = searchParams.toString();
      window.location.href = queryString
        ? `${nextPathname}?${queryString}`
        : nextPathname;
    });
  };

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <IconLanguage />
        {t("Idioma")}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-36">
        <DropdownMenuGroup>
          <DropdownMenuRadioGroup
            onValueChange={(value) => changeLocale(value as Locale)}
            value={currentLocale}
          >
            {languageOptions.map((option) => (
              <DropdownMenuRadioItem
                disabled={isPending}
                key={option.locale}
                value={option.locale}
              >
                {t(option.label)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
