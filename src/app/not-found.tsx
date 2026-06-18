import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <SearchX className="mb-4 h-10 w-10 text-slate-300" />
      <h1 className="text-lg font-semibold text-ink">Not found</h1>
      <p className="mt-1 max-w-sm text-sm text-muted">
        The agent or page you are looking for doesn’t exist, isn’t certified, or hasn’t been
        published to the marketplace.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
