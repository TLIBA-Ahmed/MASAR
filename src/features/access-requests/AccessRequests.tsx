import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Field, PageHeading, Panel } from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useLocale } from '../../i18n';
import { api } from '../../services/api';

interface AccessRequest {
  id: string;
  case_id: string;
  child_code: string;
  form_id: string;
  purpose: string;
  requested_hours: number;
  requested_at: string;
  expires_at: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'revoked' | 'expired';
  can_decide: boolean;
}

export function RequestFormAccess({ caseId, formId }: { caseId: string; formId: string }) {
  const { l } = useLocale();
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState('');
  const [hours, setHours] = useState(24);
  const [status, setStatus] = useState<'sending' | 'sent' | 'error'>();
  const [requestable, setRequestable] = useState(false);
  const resourcePath = `/cases/${encodeURIComponent(caseId)}/forms/${encodeURIComponent(formId)}/access-requests`;
  useEffect(() => {
    const controller = new AbortController();
    void api<{ allowed: boolean }>(resourcePath + '/availability', undefined, {
      signal: controller.signal,
    }).then(
      ({ allowed }) => setRequestable(allowed),
      () => {
        if (!controller.signal.aborted) setRequestable(false);
      },
    );
    return () => controller.abort();
  }, [resourcePath]);
  async function submit() {
    if (purpose.trim().length < 3) return;
    setStatus('sending');
    try {
      await api(resourcePath, {
        purpose: purpose.trim(),
        hours,
      });
      setStatus('sent');
      setPurpose('');
      setOpen(false);
    } catch {
      setStatus('error');
    }
  }
  return (
    <Panel>
      <h2>{l('نفاذ مقيّد', 'Accès restreint')}</h2>
      {status === 'sent' ? (
        <>
          <p role="status">{l('تم تسجيل طلب النفاذ.', 'Demande d’accès enregistrée.')}</p>
          <Link to="/access-requests">{l('طلباتي', 'Mes demandes')}</Link>
        </>
      ) : requestable ? (
        <Button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
          {l('طلب النفاذ', 'Demander l’accès')}
        </Button>
      ) : (
        <p>
          {l(
            'هذا المورد غير متاح ضمن صلاحياتك الحالية.',
            'Cette ressource est indisponible avec vos autorisations actuelles.',
          )}
        </p>
      )}
      {open && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="form-grid"
        >
          <Field label={l('المبرر المهني', 'Motif professionnel')}>
            <textarea
              required
              minLength={3}
              maxLength={800}
              value={purpose}
              onChange={(event) => setPurpose(event.target.value)}
            />
          </Field>
          <Field label={l('المدة بالساعات', 'Durée en heures')}>
            <input
              required
              type="number"
              min={1}
              max={168}
              value={hours || ''}
              onChange={(event) => setHours(event.target.valueAsNumber)}
            />
          </Field>
          <Button type="submit" disabled={status === 'sending'}>
            {l('إرسال الطلب', 'Envoyer la demande')}
          </Button>
          {status === 'error' && (
            <p role="alert">
              {l(
                'تعذّر طلب النفاذ لهذا المورد.',
                'La demande n’est pas disponible pour cette ressource.',
              )}
            </p>
          )}
        </form>
      )}
    </Panel>
  );
}

export default function AccessRequests() {
  const { session, refresh } = useWorkspace();
  const { l, date, number } = useLocale();
  const [data, setData] = useState<AccessRequest[]>();
  const [failed, setFailed] = useState(false);
  const [workingId, setWorkingId] = useState('');
  const [revision, setRevision] = useState(0);
  const [decisionFailed, setDecisionFailed] = useState(false);
  useEffect(() => {
    if (!session?.sessionId) return;
    const controller = new AbortController();
    const load = () => {
      void api<{ requests: AccessRequest[] }>('/form-access-requests', undefined, {
        signal: controller.signal,
      }).then(
        ({ requests }) => {
          setData(requests);
          setFailed(false);
        },
        () => {
          if (!controller.signal.aborted) {
            setData(undefined);
            setFailed(true);
          }
        },
      );
    };
    load();
    const timer = window.setInterval(load, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [revision, session?.sessionId]);
  const labels = {
    pending: l('قيد المراجعة', 'En attente'),
    approved: l('مقبول', 'Approuvée'),
    rejected: l('مرفوض', 'Refusée'),
    revoked: l('ملغى', 'Révoquée'),
    expired: l('منتهي الصلاحية', 'Expirée'),
  };
  async function review(id: string, decision: 'approved' | 'rejected' | 'revoked') {
    setWorkingId(id);
    setDecisionFailed(false);
    try {
      await api('/form-access-requests/' + encodeURIComponent(id) + '/review', { decision });
      setRevision((value) => value + 1);
      await refresh();
    } catch {
      setDecisionFailed(true);
    } finally {
      setWorkingId('');
    }
  }
  return (
    <>
      <PageHeading title={l('طلبات ترخيص النفاذ', 'Demandes d’autorisation d’accès')} />
      {failed && (
        <p role="alert">{l('تعذّر تحميل الطلبات.', 'Impossible de charger les demandes.')}</p>
      )}
      {!data && !failed && <p role="status">{l('جار التحميل…', 'Chargement…')}</p>}
      {decisionFailed && (
        <p role="alert">{l('تعذّر تسجيل القرار.', 'Impossible d’enregistrer la décision.')}</p>
      )}
      {data?.length === 0 && <p>{l('لا توجد طلبات.', 'Aucune demande.')}</p>}
      {data?.map((request) => (
        <Panel key={request.id} className="stack">
          <h2>
            <bdi>
              {request.child_code} · {request.form_id}
            </bdi>
          </h2>
          <p>
            <strong>{labels[request.status]}</strong> · {date(request.requested_at)} ·{' '}
            {number(request.requested_hours)} {l('ساعة', 'h')}
          </p>
          <p>{request.purpose}</p>
          {request.expires_at && (
            <p>
              {l('تنتهي في', 'Expire le')}{' '}
              {new Intl.DateTimeFormat(undefined, {
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(request.expires_at))}
            </p>
          )}
          {request.status === 'approved' && (
            <Link
              to={`/documents/${encodeURIComponent(request.case_id)}/${encodeURIComponent(request.form_id)}`}
            >
              {l('فتح النموذج', 'Ouvrir le formulaire')}
            </Link>
          )}
          {request.can_decide && request.status === 'pending' && (
            <div className="button-row">
              <Button
                type="button"
                disabled={!!workingId}
                onClick={() => void review(request.id, 'approved')}
              >
                {l('الموافقة', 'Approuver')}
              </Button>
              <Button
                type="button"
                disabled={!!workingId}
                onClick={() => void review(request.id, 'rejected')}
              >
                {l('الرفض', 'Refuser')}
              </Button>
            </div>
          )}
          {request.can_decide && request.status === 'approved' && (
            <Button
              type="button"
              disabled={!!workingId}
              onClick={() => void review(request.id, 'revoked')}
            >
              {l('إلغاء الترخيص', 'Révoquer')}
            </Button>
          )}
        </Panel>
      ))}
    </>
  );
}
