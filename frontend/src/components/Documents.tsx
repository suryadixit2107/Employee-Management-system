import { FormEvent, useEffect, useRef, useState } from "react";
import { api, downloadFile } from "../api/client";
import { DocumentInfo } from "../api/types";
import { fileSize, formatDate, labelOf } from "../utils/format";

const MAX_MB = 5;

export default function Documents({ employeeId }: { employeeId: number }) {
  const [docs, setDocs] = useState<DocumentInfo[]>([]);
  const [docType, setDocType] = useState("id_proof");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = () => {
    api<DocumentInfo[]>(`/employees/${employeeId}/documents`).then(setDocs).catch(() => setDocs([]));
  };

  useEffect(load, [employeeId]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const file = fileInput.current?.files?.[0];
    if (!file) {
      setError("Please choose a file");
      return;
    }
    // quick check in the browser; the server checks again
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`File is larger than ${MAX_MB} MB`);
      return;
    }
    const form = new FormData();
    form.append("doc_type", docType);
    form.append("file", file);
    setUploading(true);
    try {
      await api(`/employees/${employeeId}/documents`, { method: "POST", form });
      if (fileInput.current) fileInput.current.value = "";
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <form onSubmit={handleUpload} className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div>
          <label htmlFor="doc_type" className="label">Type</label>
          <select id="doc_type" className="input" value={docType} onChange={(e) => setDocType(e.target.value)}>
            <option value="id_proof">ID proof</option>
            <option value="offer_letter">Offer letter</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="flex-1">
          <label htmlFor="file" className="label">File (PDF, PNG, JPG - max {MAX_MB} MB)</label>
          <input id="file" ref={fileInput} type="file" accept=".pdf,.png,.jpg,.jpeg" className="input" />
        </div>
        <button type="submit" className="btn-primary" disabled={uploading}>
          {uploading ? "Uploading..." : "Upload"}
        </button>
      </form>
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}

      {docs.length === 0 ? (
        <p className="text-sm text-slate-500">No documents uploaded yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {docs.map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="font-medium text-slate-700">{doc.original_name}</p>
                <p className="text-xs text-slate-500">
                  {labelOf(doc.doc_type)} &middot; {fileSize(doc.size_bytes)} &middot; {formatDate(doc.uploaded_at.slice(0, 10))}
                </p>
              </div>
              <button
                className="btn-secondary"
                onClick={() => downloadFile(`/documents/${doc.id}/download`, doc.original_name)}
              >
                Download
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
