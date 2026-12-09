import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DynamicField } from '../src/components/forms/DynamicField';
import { getForm } from '../src/data/form-definitions';
import i18n from '../src/i18n';
import { captureVoice, transcribeVoice, voiceStatus } from '../src/services/voice';
import { bi, type FieldDefinition, type FormValue } from '../src/types';

vi.mock('../src/services/voice', () => ({
  captureVoice: vi.fn(),
  transcribeVoice: vi.fn(),
  voiceStatus: vi.fn(),
}));
const target = {
  caseId: 'CDIS-024',
  formId: 'F18',
  stage: 3,
  cycle: 1,
  definitionVersion: 1,
} as const;
const field: FieldDefinition = { key: 'note', type: 'textarea', label: bi('ملاحظة', 'Note') };
const audio = new Blob([], { type: 'audio/wav' });

beforeEach(async () => {
  vi.resetAllMocks();
  await i18n.changeLanguage('fr');
  vi.mocked(voiceStatus).mockResolvedValue({ available: true, max_seconds: 60 });
  vi.mocked(captureVoice).mockResolvedValue({ stop: async () => audio });
});
afterEach(cleanup);

function Editor({ onEdit = () => undefined }: { onEdit?: (value: FormValue) => void }) {
  const [value, setValue] = useState<FormValue>('Avant après');
  return (
    <DynamicField
      field={field}
      value={value}
      voiceTarget={target}
      onChange={(next) => {
        setValue(next);
        onEdit(next);
      }}
    />
  );
}

async function startRecording() {
  fireEvent.click(screen.getByRole('button', { name: 'Saisie vocale' }));
  fireEvent.click(screen.getByRole('button', { name: 'Démarrer l’enregistrement' }));
  return screen.findByRole('button', { name: 'Arrêter l’enregistrement' });
}

it('exclut les champs projetés, techniques, non textuels et en lecture seule', () => {
  const noop = vi.fn();
  render(
    <>
      <DynamicField field={{ ...field, type: 'text' }} voiceTarget={target} onChange={noop} />
      <DynamicField field={field} voiceTarget={target} onChange={noop} disabled />
      <DynamicField field={{ ...field, shared: 'name' }} voiceTarget={target} onChange={noop} />
      <DynamicField field={{ ...field, type: 'date' }} voiceTarget={target} onChange={noop} />
      <DynamicField
        field={{ ...field, type: 'text', key: 'demoIdentity' }}
        voiceTarget={target}
        onChange={noop}
      />
      <DynamicField field={field} onChange={noop} />
    </>,
  );
  expect(screen.getAllByRole('button', { name: 'Saisie vocale' })).toHaveLength(1);
});

it.each([
  ['F01', 'notes'],
  ['F17', 'summary'],
  ['F15', 'notes'],
  ['F08', 'summary'],
  ['F18', 'interviews'],
])('propose la dictée sur le champ narratif %s/%s du catalogue', (formId, key) => {
  const definition = getForm(formId)!;
  const field = definition.sections.flatMap((section) => section.fields).find((item) => item.key === key)!;
  render(<DynamicField field={field} voiceTarget={{ ...target, formId }} onChange={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Saisie vocale' })).toBeTruthy();
});

it('transcrit dans la langue choisie et insère la correction sans modifier le champ auparavant', async () => {
  const changed = vi.fn();
  vi.mocked(transcribeVoice).mockResolvedValue({ text: 'نص تجريبي', language_mismatch: false });
  render(<Editor onEdit={changed} />);
  const note = screen.getByRole('textbox', { name: 'Note' }) as HTMLTextAreaElement;
  note.focus();
  note.setSelectionRange(6, 6);
  fireEvent.select(note);
  fireEvent.click(screen.getByRole('button', { name: 'Saisie vocale' }));
  expect((screen.getByLabelText('Langue de transcription') as HTMLSelectElement).value).toBe('fr');
  fireEvent.change(screen.getByLabelText('Langue de transcription'), { target: { value: 'ar' } });
  fireEvent.click(screen.getByRole('button', { name: 'Démarrer l’enregistrement' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Arrêter l’enregistrement' }));
  const preview = await screen.findByRole('textbox', { name: 'Relire ou corriger le texte' });
  expect(changed).not.toHaveBeenCalled();
  expect(captureVoice).toHaveBeenCalledWith(60, expect.any(AbortSignal));
  expect(transcribeVoice).toHaveBeenCalledWith(
    target,
    'note',
    'ar',
    audio,
    expect.any(AbortSignal),
    undefined,
  );
  fireEvent.change(preview, { target: { value: 'ملاحظة ١، Atelier' } });
  fireEvent.click(screen.getByRole('button', { name: 'Insérer le texte' }));
  expect(changed).toHaveBeenCalledOnce();
  expect(note.value).toBe('Avant ملاحظة ١، Atelier après');
});

it('annule une transcription française sans insérer le résultat', async () => {
  const changed = vi.fn();
  vi.mocked(transcribeVoice).mockResolvedValue({
    text: 'Atelier de lecture.',
    language_mismatch: false,
  });
  render(<Editor onEdit={changed} />);
  fireEvent.click(await startRecording());
  await screen.findByDisplayValue('Atelier de lecture.');
  expect(transcribeVoice).toHaveBeenCalledWith(
    target,
    'note',
    'fr',
    audio,
    expect.any(AbortSignal),
    undefined,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(changed).not.toHaveBeenCalled();
  expect(screen.getByDisplayValue('Avant après')).toBeTruthy();
});

it('interrompt la requête quand le professionnel annule pendant la transcription', async () => {
  const changed = vi.fn();
  vi.mocked(transcribeVoice).mockImplementation(
    (_target, _field, _language, _audio, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }),
  );
  render(<Editor onEdit={changed} />);
  fireEvent.click(await startRecording());
  await waitFor(() => expect(transcribeVoice).toHaveBeenCalled());
  const signal = vi.mocked(transcribeVoice).mock.calls[0][4];
  fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(signal.aborted).toBe(true);
  expect(changed).not.toHaveBeenCalled();
});

it('garde la saisie en cas de refus du microphone ou de modèle indisponible', async () => {
  vi.mocked(captureVoice).mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'));
  render(<Editor />);
  fireEvent.click(screen.getByRole('button', { name: 'Saisie vocale' }));
  fireEvent.click(screen.getByRole('button', { name: 'Démarrer l’enregistrement' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/microphone a été refusé/);
  fireEvent.click(screen.getByRole('button', { name: 'Recommencer' }));
  vi.mocked(voiceStatus).mockResolvedValueOnce({ available: false });
  fireEvent.click(screen.getByRole('button', { name: 'Démarrer l’enregistrement' }));
  await waitFor(() =>
    expect(screen.getByRole('alert').textContent).toMatch(
      /modèle de transcription local est indisponible/,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(screen.getByDisplayValue('Avant après')).toBeTruthy();
});
