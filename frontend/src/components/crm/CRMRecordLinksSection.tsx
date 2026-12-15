import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { apiRequest } from "../../api/client";

export type CRMRecordLinkModule = "leads" | "contacts" | "accounts";

type CRMRecordLink = {
  id: string | number;
  label: string;
  url: string;
};

type CRMRecordLinksSectionProps = {
  module: CRMRecordLinkModule;
  recordId: string;
};

const inputClassName =
  "rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500";

export default function CRMRecordLinksSection({
  module,
  recordId,
}: CRMRecordLinksSectionProps) {
  const [links, setLinks] = useState<CRMRecordLink[]>([]);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLinks = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await apiRequest<CRMRecordLink[]>(
        `/${module}/${recordId}/links/`
      );
      setLinks(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load links.");
    } finally {
      setLoading(false);
    }
  }, [module, recordId]);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError(null);
      await apiRequest(`/${module}/${recordId}/links/`, {
        method: "POST",
        body: JSON.stringify({ label: label.trim(), url: url.trim() }),
      });
      setLabel("");
      setUrl("");
      await loadLinks();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add link.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="mb-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto]"
      >
        <input
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Link name (optional)"
          aria-label="Link name"
          maxLength={255}
          className={inputClassName}
        />
        <input
          type="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://example.com"
          aria-label="Link URL"
          required
          className={inputClassName}
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {saving ? "Adding..." : "Add Link"}
        </button>
      </form>

      {error ? (
        <p role="alert" className="mb-3 text-sm text-rose-600">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500">Loading links...</p>
      ) : links.length ? (
        <div className="space-y-2">
          {links.map((link) => (
            <div
              key={link.id}
              className="rounded-md border border-slate-200 p-3 text-sm"
            >
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
              >
                {link.label || link.url}
                <ExternalLink size={13} aria-hidden="true" />
              </a>
              <p className="mt-1 break-all text-xs text-slate-500">{link.url}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-500">No links added yet.</p>
      )}
    </div>
  );
}
