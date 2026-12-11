import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { FileQuestion } from "@/components/icons";

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/**
 * Empty state component for pages / sections with no data.
 */
export function EmptyState({
  title: titleProp,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  const t = useTranslations("shell.emptyState");
  const title = titleProp ?? t("title");
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50/50 px-6 py-16 text-center dark:border-gray-700 dark:bg-gray-900/50",
        className,
      )}
      role="status"
      aria-label={title}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-500">
        {icon ?? <FileQuestion className="h-7 w-7" />}
      </div>
      <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">{description ?? t("description")}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
