import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { brand } from '../../config/brand';
import { useLocale } from '../../i18n';
import { useAppStore } from '../../stores/app';
import { ApiError } from '../../services/api';
import { Button, Field } from '../../components/ui';
import { LanguageSwitch } from '../../components/layout/Shell';
import { InstitutionalLogo } from '../../components/layout/InstitutionalLogo';
import { saveReturnPath } from './entryContext';
import './login-minimal.css';

export function Login() {
  const { l } = useLocale();
  const location = useLocation();
  const { signIn, simpleDemoLogin, identityMode } = useAppStore();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    saveReturnPath((location.state as { returnTo?: unknown } | null)?.returnTo);
  }, [location.state]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!simpleDemoLogin || busy || !name.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      await signIn(name.trim(), null, password);
      setPassword('');
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === 'INVALID_IDENTITY'
        ? l('الاسم أو كلمة المرور غير صحيحين.', 'Nom ou mot de passe incorrect.')
        : l('تعذر الاتصال. أعد المحاولة.', 'Connexion impossible. Réessayez.'));
      setBusy(false);
    }
  }

  return <div className="minimal-login" dir={undefined}>
    <header>
      <Link to="/" className="minimal-login-brand"><img src={brand.logo} alt="" /><span>مسار · MASAR</span></Link>
      <InstitutionalLogo className="minimal-login-ministry" />
      <LanguageSwitch />
    </header>
    <main>
      <form onSubmit={(event) => void submit(event)}>
        <h1>{l('تسجيل الدخول', 'Connexion')}</h1>
        <p>{l('ادخل إلى مساحة عملك.', 'Accédez à votre espace de travail.')}</p>
        <Field required label={l('الاسم الكامل', 'Nom complet')}>
          <input autoComplete="username" dir="auto" required maxLength={150} value={name}
            onChange={(event) => setName(event.target.value)} disabled={busy} />
        </Field>
        <div className="minimal-login-field">
          <label htmlFor="login-password">{l('كلمة المرور', 'Mot de passe')} <span aria-hidden="true">*</span></label>
          <div className="minimal-login-password">
            <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password"
              required maxLength={64} value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />
            <button type="button" onClick={() => setShowPassword((value) => !value)}
              aria-pressed={showPassword}
              aria-label={showPassword ? l('إخفاء كلمة المرور', 'Masquer le mot de passe') : l('إظهار كلمة المرور', 'Afficher le mot de passe')}>
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
        </div>
        {error && <p role="alert" className="minimal-login-error">{error}</p>}
        {(!simpleDemoLogin || identityMode !== 'demo') &&
          <p role="alert" className="minimal-login-error">{l('الدخول التجريبي المحلي غير متاح.', 'Connexion de démonstration locale indisponible.')}</p>}
        <Button type="submit" disabled={!simpleDemoLogin || identityMode !== 'demo' || busy || !name.trim() || !password}>
          {busy ? l('جاري الاتصال…', 'Connexion…') : l('دخول', 'Se connecter')}
        </Button>
      </form>
    </main>
    <footer>{l('بيانات اصطناعية للتجربة فقط', 'Données synthétiques de démonstration uniquement')}</footer>
  </div>;
}
