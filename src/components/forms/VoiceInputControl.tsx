import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { useLocale } from '../../i18n';
import { ApiError } from '../../services/api';
import { captureVoice, transcribeVoice, voiceStatus, type VoiceTarget } from '../../services/voice';
import type { Language } from '../../types';
import { Button, Field, Modal } from '../ui';
import './voice-input.css';

type Phase = 'ready' | 'starting' | 'recording' | 'processing' | 'preview' | 'error';

export function VoiceInputControl({
  target,
  field,
  conditionValue,
  onInsert,
}: {
  target: VoiceTarget;
  field: string;
  conditionValue?: string;
  onInsert: (text: string) => boolean;
}) {
  const { l, lang } = useLocale();
  const label = l('إدخال صوتي', 'Saisie vocale');
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('ready');
  const [language, setLanguage] = useState<Language>(lang);
  const [elapsed, setElapsed] = useState(0);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [tooLong, setTooLong] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const clock = useRef<number | undefined>(undefined);
  const stopCapture = useRef<(() => Promise<Blob>) | null>(null);
  const startingButton = useRef<HTMLButtonElement>(null);

  function release() {
    operation.current?.abort();
    operation.current = null;
    stopCapture.current = null;
    window.clearInterval(clock.current);
  }

  useEffect(() => () => release(), []);

  function close(restoreFocus = true) {
    release();
    setOpen(false);
    setText('');
    if (restoreFocus) requestAnimationFrame(() => startingButton.current?.focus());
  }

  function fail(cause: unknown, signal: AbortSignal) {
    if (signal.aborted) return;
    setError(
      cause instanceof ApiError
        ? cause.code
        : cause instanceof DOMException
          ? cause.name
          : cause instanceof Error
            ? cause.message
            : '',
    );
    setPhase('error');
  }

  async function stop() {
    const capture = stopCapture.current;
    const signal = operation.current?.signal;
    if (!capture || !signal || signal.aborted) return;
    stopCapture.current = null;
    window.clearInterval(clock.current);
    setPhase('processing');
    try {
      const audio = await capture();
      const result = await transcribeVoice(target, field, language, audio, signal, conditionValue);
      if (signal.aborted) return;
      setText(result.text);
      setMismatch(result.language_mismatch);
      setPhase('preview');
    } catch (cause) {
      fail(cause, signal);
    }
  }

  async function start() {
    release();
    const controller = new AbortController();
    operation.current = controller;
    const { signal } = controller;
    setPhase('starting');
    setElapsed(0);
    setText('');
    setTooLong(false);
    try {
      const status = await voiceStatus(signal);
      if (!status.available || !status.max_seconds) throw Error('VOICE_MODEL_UNAVAILABLE');
      const limit = status.max_seconds;
      const recorder = await captureVoice(limit, signal);
      if (signal.aborted) return;
      stopCapture.current = recorder.stop;
      setPhase('recording');
      const started = performance.now();
      clock.current = window.setInterval(() => {
        const seconds = Math.min(limit, Math.floor((performance.now() - started) / 1000));
        setElapsed(seconds);
        if (seconds >= limit) void stop();
      }, 100);
    } catch (cause) {
      fail(cause, signal);
    }
  }

  const messages: Record<string, string> = {
    NotAllowedError: l('لم يُسمح باستعمال الميكروفون.', 'L’accès au microphone a été refusé.'),
    NotFoundError: l('لم يتم العثور على ميكروفون.', 'Aucun microphone n’a été détecté.'),
    NotReadableError: l('تعذّر تشغيل الميكروفون.', 'Impossible d’utiliser le microphone.'),
    VOICE_MIC_UNAVAILABLE: l(
      'الميكروفون غير متاح في هذا المتصفح.',
      'Le microphone est indisponible dans ce navigateur.',
    ),
    VOICE_MODEL_UNAVAILABLE: l(
      'نموذج التفريغ المحلي غير متاح. يمكنك المتابعة بالكتابة.',
      'Le modèle de transcription local est indisponible. Vous pouvez continuer à écrire.',
    ),
    VOICE_NO_SPEECH: l(
      'لم يتم التعرّف على كلام. جرّب تسجيلًا آخر.',
      'Aucune parole reconnue. Essayez un nouvel enregistrement.',
    ),
    VOICE_AUDIO_TOO_LONG: l(
      'مدة التسجيل أطول من الحد المسموح.',
      'L’enregistrement dépasse la durée autorisée.',
    ),
    VOICE_AUDIO_FORMAT: l(
      'صيغة التسجيل غير مدعومة.',
      'Le format de l’enregistrement est incompatible.',
    ),
    VOICE_TIMEOUT: l('انتهت مهلة التفريغ الصوتي.', 'Le délai de transcription a expiré.'),
    VOICE_BUSY: l(
      'خدمة التفريغ قيد الاستخدام. حاول مجددًا.',
      'La transcription est occupée. Réessayez dans un instant.',
    ),
    VOICE_CANCELLED: l('أُلغي تفريغ التسجيل.', 'La transcription a été annulée.'),
    SESSION_REQUIRED: l('انتهت جلسة العمل.', 'La session a expiré.'),
  };
  return (
    <>
      <button
        ref={startingButton}
        type="button"
        className="voice-input-trigger"
        aria-label={label}
        aria-haspopup="dialog"
        title={label}
        onClick={() => {
          setLanguage(lang);
          setPhase('ready');
          setOpen(true);
        }}
      >
        <Mic size={16} aria-hidden="true" />
      </button>
      <Modal open={open} onClose={close} title={label}>
        <div className="voice-dialog">
          <Field label={l('لغة التفريغ', 'Langue de transcription')}>
            <select
              value={language}
              disabled={
                phase === 'starting' ||
                phase === 'recording' ||
                phase === 'processing' ||
                phase === 'preview'
              }
              onChange={(event) => setLanguage(event.target.value === 'ar' ? 'ar' : 'fr')}
            >
              <option value="ar">العربية</option>
              <option value="fr">Français</option>
            </select>
          </Field>
          {phase === 'starting' && (
            <p role="status">{l('جارٍ تشغيل الميكروفون…', 'Ouverture du microphone…')}</p>
          )}
          {phase === 'recording' && (
            <div className="voice-recording">
              <Mic size={16} aria-hidden="true" />
              <span role="status">{l('جار التسجيل…', 'Enregistrement en cours…')}</span>
              <time dir="ltr">
                {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
              </time>
            </div>
          )}
          {phase === 'processing' && (
            <p role="status">{l('جار تحويل الصوت إلى نص…', 'Transcription en cours…')}</p>
          )}
          {phase === 'error' && (
            <p role="alert">
              {messages[error] ??
                l(
                  'تعذّرت عملية التفريغ. تحقّق من الاتصال المحلي وصلاحيات الاستمارة.',
                  'La transcription a échoué. Vérifiez la connexion locale et les droits du formulaire.',
                )}
            </p>
          )}
          {phase === 'preview' && (
            <>
              {mismatch && (
                <p role="status">
                  {l(
                    'قد لا يطابق النص اللغة المحددة. راجعه قبل الإدراج.',
                    'Le texte peut différer de la langue choisie. Vérifiez-le avant de l’insérer.',
                  )}
                </p>
              )}
              <Field label={l('راجع النص أو صحّحه', 'Relire ou corriger le texte')}>
                <textarea
                  rows={5}
                  dir="auto"
                  lang={language}
                  value={text}
                  maxLength={16000}
                onChange={(event) => { setText(event.target.value); setTooLong(false); }}
                />
              </Field>
              {tooLong && <p role="alert">{l('اختصر النص ليتّسع في الحقل.', 'Raccourcissez le texte pour qu’il tienne dans le champ.')}</p>}
            </>
          )}
          <div className="voice-dialog-actions">
            <Button type="button" variant="secondary" onClick={() => close()}>
              {l('إلغاء', 'Annuler')}
            </Button>
            {phase === 'ready' && (
              <Button type="button" onClick={() => void start()}>
                {l('بدء التسجيل', 'Démarrer l’enregistrement')}
              </Button>
            )}
            {(phase === 'error' || phase === 'preview') && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  release();
                  setText('');
                  setPhase('ready');
                }}
              >
                {l('إعادة التسجيل', 'Recommencer')}
              </Button>
            )}
            {phase === 'recording' && (
              <Button type="button" onClick={() => void stop()}>
                <Square size={14} />
                {l('إيقاف التسجيل', 'Arrêter l’enregistrement')}
              </Button>
            )}
            {phase === 'preview' && (
              <Button
                type="button"
                disabled={!text.trim()}
                onClick={() => {
                if (onInsert(text.trim())) close(false);
                else setTooLong(true);
                }}
              >
                {l('إدراج النص', 'Insérer le texte')}
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
