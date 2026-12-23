
import { FormEvent, useCallback, useEffect, useState } from 'react';
import MapPicker from '../components/MapPicker';
import {
  api,
  errorText,
  analyzeComplaint
} from '../services/api';
import type { AIAnalysisResult } from '../services/api';
import type { Point } from '../types';

const CATEGORIES = [
  'Water Leakage',
  'Water Pollution',
  'Water Shortage',
  'Pipeline Damage',
  'Water Wastage',
  'Drainage Issues',
  'Other'
];

export default function Report() {
  const [point, setPoint] = useState<Point | null>(null);
  const [address, setAddress] = useState('');
  const [categories, setCategories] = useState(CATEGORIES);
  const [error, setError] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<AIAnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState('');

  const handleAddressChange = useCallback((value: string) => setAddress(value), []);

  useEffect(() => {
    api.get<string[]>('/complaints/categories').then(r => { if (r.data.length) setCategories(r.data); }).catch(() => {});
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!point) {
      return setError('Enter a full address or click the map to set the location.');
    }

    setBusy(true);
    setError('');
    setAiError('');
    setAiResult(null);
    setSuccess('');

    const data = new FormData(e.currentTarget);

    data.set('latitude', String(point.latitude));
    data.set('longitude', String(point.longitude));
    data.set('address', address);

    try {
      // Step 1: Save complaint in MySQL
      const response = await api.post<{ id: number; possibleDuplicate?: boolean }>(
        '/complaints',
        data
      );

      const complaintId = response.data.id;

      setSuccess(response.data.possibleDuplicate
        ? `Complaint #${complaintId} submitted. A possible repeat issue at another location was flagged for review.`
        : `Complaint #${complaintId} submitted successfully!`);

      // Step 2: Analyse complaint using Gemini AI
      try {
        const result = await analyzeComplaint(complaintId);
        setAiResult(result);
      } catch (err) {
        setAiError(
          'Complaint saved, but AI analysis failed. You can try again later.'
        );
      }

    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="panel" onSubmit={submit}>
        <h1>Report a water issue</h1>

        <label>
          Title
          <input name="title" maxLength={150} required />
        </label>

        <label>
          Category
          <select name="category">
            {categories.map(c => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>

        <label>
          Description
          <textarea name="description" rows={4} required />
        </label>

        <label>
          Photo (optional, up to 5 MB)
          <input
            type="file"
            name="image"
            accept="image/jpeg,image/png,image/webp"
          />
        </label>

        <label>
          Address
          <input name="address" value={address} onChange={e => setAddress(e.target.value)} maxLength={255} required />
        </label>

        <MapPicker value={point} onChange={setPoint} address={address} onAddressChange={handleAddressChange} />

        {error && <p className="error">{error}</p>}

        <button disabled={busy}>
          {busy ? 'Submitting and analysing…' : 'Submit complaint'}
        </button>
      </form>

      {success && (
        <section className="panel">
          <h2>{success}</h2>
        </section>
      )}

      {aiError && (
        <section className="panel">
          <p className="error">{aiError}</p>
        </section>
      )}

      {aiResult && (
        <section className="panel">
          <h2>AI Complaint Analysis</h2>

          <p>
            <strong>Detected Category:</strong> {aiResult.category}
          </p>

          <p>
            <strong>Severity:</strong> {aiResult.severity}
          </p>

          <p>
            <strong>Summary:</strong> {aiResult.summary}
          </p>

          <p>
            <strong>Suggested Action:</strong> {aiResult.suggested_action}
          </p>
        </section>
      )}
    </>
  );
}
