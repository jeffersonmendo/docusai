"use client";

import type { Resource } from "i18next";
import { createInstance } from "i18next";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";

export function TranslationsProvider({
  children,
  locale,
  namespaces,
  resources,
}: {
  children: ReactNode;
  locale: string;
  namespaces: string[];
  resources: Resource;
}) {
  const i18n = useMemo(() => {
    const instance = createInstance();

    instance.use(initReactI18next).init({
      lng: locale,
      resources,
      fallbackLng: "es",
      supportedLngs: ["es", "en"],
      defaultNS: namespaces[0],
      fallbackNS: namespaces[0],
      ns: namespaces,
      interpolation: {
        escapeValue: false,
      },
      keySeparator: false,
    });

    return instance;
  }, [locale, namespaces, resources]);

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
