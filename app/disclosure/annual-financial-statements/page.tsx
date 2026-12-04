import FinancialDocuments from "@/components/FinancialDocuments";
import { listFinancialDocuments, type FinancialDocument } from "@/lib/documents";
import { getSession } from "@/lib/auth";

export default async function AnnualFinancialStatementsPage() {
  let documents: FinancialDocument[] = [];
  let error: string | null = null;

  try {
    documents = await listFinancialDocuments("annual");
  } catch {
    error = "No documents available yet.";
  }

  const session = await getSession();

  return (
    <FinancialDocuments
      category="annual"
      initialDocuments={documents}
      initialError={error}
      isAdmin={!!session}
    />
  );
}
