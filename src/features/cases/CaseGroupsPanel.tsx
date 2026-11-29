import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import {
  Badge,
  Button,
  Field,
  Info,
  Modal,
  Panel,
  SectionHeading,
  useAction,
} from '../../components/ui';
import { useWorkspace } from '../../hooks/useWorkspace';
import { useLocale } from '../../i18n';
import { api } from '../../services/api';
import type { Bi } from '../../types';
import { useJourneyResource } from '../child-journey/useJourneyResource';

interface GroupMembership {
  id: string;
  groupId: string;
  groupName: Bi;
  validFrom: string;
  validTo: string | null;
  status: string;
  professionals?: { id: string; name: Bi; role: string }[];
}

interface CaseGroupMemberships {
  memberships: GroupMembership[];
  eligibleGroups: { id: string; name: Bi }[];
  canChange: boolean;
}

function EditMembership({
  caseId,
  data,
  onClose,
  onSaved,
}: {
  caseId: string;
  data: CaseGroupMemberships;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { l, b, t } = useLocale();
  const run = useAction();
  const active = data.memberships.filter((value) => value.status === 'ACTIVE');
  const [from, setFrom] = useState(active[0]?.groupId ?? '');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const destinations = data.eligibleGroups.filter(
    (group) => !active.some((entry) => entry.groupId === group.id),
  );
  return (
    <Modal
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      title={l('تغيير موضع الطفل', 'Modifier la position de l’enfant')}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (pending || (!from && !to) || reason.trim().length < 3) return;
          setPending(true);
          void Promise.resolve(
            run(
              () =>
                api(`/cases/${encodeURIComponent(caseId)}/group-transfer`, {
                  from_group_id: from || null,
                  to_group_id: to || null,
                  reason: reason.trim(),
                }),
              l(
                'حُفظ التغيير في سجل المجموعة.',
                'Le changement a été enregistré dans l’historique du groupe.',
              ),
            ),
          )
            .then((result) => {
              if (result) onSaved();
            })
            .finally(() => setPending(false));
        }}
      >
        <div className="dialog-body">
          <Field label={l('المجموعة الحالية', 'Groupe actuel')}>
            <select
              value={from}
              disabled={pending}
              onChange={(event) => setFrom(event.target.value)}
            >
              <option value="">{l('إضافة عضوية', 'Ajouter une appartenance')}</option>
              {active.map((entry) => (
                <option key={entry.id} value={entry.groupId}>
                  {b(entry.groupName)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={l('المجموعة الجديدة', 'Nouveau groupe')}>
            <select value={to} disabled={pending} onChange={(event) => setTo(event.target.value)}>
              <option value="">
                {from
                  ? l('إنهاء العضوية', 'Terminer l’appartenance')
                  : l('اختر مجموعة', 'Choisir un groupe')}
              </option>
              {destinations.map((group) => (
                <option key={group.id} value={group.id}>
                  {b(group.name)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={l('المبرر المهني', 'Motif professionnel')} required>
            <textarea
              value={reason}
              disabled={pending}
              minLength={3}
              maxLength={1000}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </Field>
        </div>
        <div className="dialog-footer">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={pending || (!from && !to) || reason.trim().length < 3}>
            {pending ? t('loading') : l('تأكيد التغيير', 'Confirmer le changement')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function CaseGroupsPanel({ caseId }: { caseId: string }) {
  const { refresh } = useWorkspace();
  const { l, b, t, date } = useLocale();
  const [editing, setEditing] = useState(false);
  const { data, error, retry } = useJourneyResource<CaseGroupMemberships>(
    `/cases/${encodeURIComponent(caseId)}/group-memberships`,
  );
  return (
    <Panel className="case-group-panel">
      <SectionHeading
        title={l('المجموعات', 'Groupes')}
        actions={
          data?.canChange && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <ArrowLeftRight size={16} />
              {l('تغيير موضع الطفل', 'Modifier la position de l’enfant')}
            </Button>
          )
        }
      />
      {error ? (
        <Info tone="orange">
          {l(
            'لا تتوفر عضويات مؤكدة ضمن نطاق الوصول الحالي.',
            'Les appartenances sont indisponibles dans votre périmètre actuel.',
          )}
        </Info>
      ) : !data ? (
        <p role="status">{t('loading')}</p>
      ) : !data.memberships.length ? (
        <p>{l('لا توجد عضوية مسجلة.', 'Aucune appartenance enregistrée.')}</p>
      ) : (
        <ul className="case-group-history">
          {data.memberships.map((entry) => (
            <li key={entry.id}>
              <strong>{b(entry.groupName)}</strong>
              <Badge tone={entry.status === 'ACTIVE' ? 'green' : 'neutral'}>
                {entry.status === 'ACTIVE' ? l('نشطة', 'Active') : l('منتهية', 'Terminée')}
              </Badge>
              <small>
                {date(entry.validFrom)}
                {entry.validTo ? ` – ${date(entry.validTo)}` : ''}
              </small>
              {!!entry.professionals?.length && (
                <span>
                  {entry.professionals
                    .map((professional) => `${b(professional.name)} · ${t(professional.role)}`)
                    .join(' / ')}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing && data?.canChange && (
        <EditMembership
          caseId={caseId}
          data={data}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            retry();
            void refresh();
          }}
        />
      )}
    </Panel>
  );
}
