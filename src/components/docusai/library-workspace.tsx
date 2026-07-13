"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DocumentCard } from "@/components/docusai/document-card";
import {
  IconAdjustmentsHorizontal,
  IconSearch,
} from "@/components/icons/reicon";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DocusDocumentRecord } from "@/lib/docusai/schemas";

export function LibraryWorkspace() {
  const { t } = useTranslation("common");
  const [documents, setDocuments] = useState<DocusDocumentRecord[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadDocuments() {
      const response = await fetch("/api/documents");
      const data = (await response.json()) as {
        documents?: DocusDocumentRecord[];
        error?: string;
      };

      if (!response.ok) {
        setError(t(data.error || "No pude cargar documentos."));
        toast.error(t(data.error || "No pude cargar documentos."));
        return;
      }

      setDocuments(data.documents || []);
    }

    loadDocuments();
  }, [t]);

  const filteredDocuments = documents.filter((document) =>
    `${document.title} ${document.category} ${document.tags.join(" ")}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  return (
    <div className="flex min-h-screen flex-col gap-6 p-4 md:p-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("Todos los documentos")}</CardTitle>
          <CardDescription>
            {t(
              "Biblioteca conectada a Supabase, filtrada por organización activa.",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button disabled>
            <IconAdjustmentsHorizontal data-icon="inline-start" />
            {t("Filtros avanzados")}
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4">
        <InputGroup>
          <InputGroupAddon>
            <IconSearch />
          </InputGroupAddon>
          <InputGroupInput
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Buscar facturas, contratos, fechas o etiquetas")}
          />
        </InputGroup>

        {error ? (
          <Card>
            <CardContent>
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <IconSearch />
                  </EmptyMedia>
                  <EmptyTitle>{t("Biblioteca no disponible")}</EmptyTitle>
                  <EmptyDescription>{error}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="cards">
            <TabsList>
              <TabsTrigger value="cards">{t("Cards")}</TabsTrigger>
              <TabsTrigger value="table">{t("Data table")}</TabsTrigger>
            </TabsList>

            <TabsContent value="cards">
              {filteredDocuments.length ? (
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {filteredDocuments.map((document) => (
                    <DocumentCard document={document} key={document.id} />
                  ))}
                </div>
              ) : (
                <Card>
                  <CardContent>
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <IconSearch />
                        </EmptyMedia>
                        <EmptyTitle>{t("Sin documentos")}</EmptyTitle>
                        <EmptyDescription>
                          {t("Sube un PDF o imagen desde Home.")}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="table">
              <Card>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("Documento")}</TableHead>
                        <TableHead>{t("Categoría")}</TableHead>
                        <TableHead>{t("Estado")}</TableHead>
                        <TableHead>{t("Fecha")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredDocuments.map((document) => (
                        <TableRow key={document.id}>
                          <TableCell>{document.title}</TableCell>
                          <TableCell>{document.category}</TableCell>
                          <TableCell>{document.status}</TableCell>
                          <TableCell>{document.detectedDate || "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}
