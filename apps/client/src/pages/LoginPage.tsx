import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  FirstLoginPasswordModal,
  type ChangePasswordFormValues,
} from '../components/auth/FirstLoginPasswordModal';
import { LoginBrandingPanel } from '../components/auth/LoginBrandingPanel';
import {
  AlertCircleIcon,
  EyeIcon,
  EyeOffIcon,
  IdCardIcon,
  LockIcon,
  LogInIcon,
  ShieldCheckIcon,
} from '../components/common/LucideIcons';
import { useAuth } from '../contexts/AuthContext';
import { getApiErrorMessage } from '../services/api.service';
import { authApi } from '../services/auth.service';

const REMEMBERED_EMPLOYEE_ID_KEY = 'nova_pos_employee_id';
const DEMO_PRESET_PASSWORD = 'ChangeMe123!';

interface DemoEmployeeAccount {
  id: string;
  name: string;
  role: 'Admin' | 'Cashier' | 'Staff';
  destination: string;
  route: string;
}

const EMPLOYEE_DIRECTORY: Readonly<Record<string, DemoEmployeeAccount>> = {
  'admin@cafepos.vn': {
    id: 'admin@cafepos.vn',
    name: 'Lê Hoàng Nam',
    role: 'Admin',
    destination: 'Admin Dashboard',
    route: '/admin/users',
  },
  'NV-0042': {
    id: 'NV-0042',
    name: 'Nguyễn Phương Anh',
    role: 'Cashier',
    destination: 'POS Order Screen',
    route: '/pos',
  },
  'NV-0058': {
    id: 'NV-0058',
    name: 'Trần Minh Tuấn',
    role: 'Staff',
    destination: 'Authorized Workspace',
    route: '/',
  },
};

const DEMO_ROLE_PRESETS: ReadonlyArray<{
  label: string;
  employeeId: keyof typeof EMPLOYEE_DIRECTORY;
}> = [
  { label: 'Admin', employeeId: 'admin@cafepos.vn' },
  { label: 'Cashier', employeeId: 'NV-0042' },
  { label: 'Staff', employeeId: 'NV-0058' },
];

interface LocationStateWithFrom {
  from?: {
    pathname?: string;
    search?: string;
  };
}

function resolveDestinationPath(state: unknown): string {
  const from = (state as LocationStateWithFrom | null)?.from;
  if (
    !from?.pathname ||
    from.pathname === '/login' ||
    from.pathname === '/403'
  ) {
    return '/';
  }
  return `${from.pathname}${from.search ?? ''}`;
}

function readRememberedEmployeeId(): string {
  try {
    return window.localStorage.getItem(REMEMBERED_EMPLOYEE_ID_KEY) ?? '';
  } catch {
    return '';
  }
}

function persistRememberedEmployeeId(
  employeeId: string,
  shouldRemember: boolean
): void {
  try {
    if (shouldRemember) {
      window.localStorage.setItem(REMEMBERED_EMPLOYEE_ID_KEY, employeeId);
    } else {
      window.localStorage.removeItem(REMEMBERED_EMPLOYEE_ID_KEY);
    }
  } catch {
    // Ignore storage failures in restricted browser environments.
  }
}

/**
 * SCR-00 · NOVA POS split-screen login page.
 * Preserves the exact Stitch split-screen UI/UX and RBAC demo presets while
 * authenticating email accounts against the NestJS backend and enforcing
 * first-login password rotation when required.
 */
export function LoginPage() {
  const { user, isAuthenticated, isLoading, login, logout, setSession } =
    useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const employeeIdInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const demoAuthTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [employeeId, setEmployeeId] = useState<string>(readRememberedEmployeeId);
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isHandlingLogin, setIsHandlingLogin] = useState<boolean>(false);
  const [pendingPasswordChange, setPendingPasswordChange] =
    useState<boolean>(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState<boolean>(false);
  const [isModalLoggingOut, setIsModalLoggingOut] = useState<boolean>(false);

  const fromPath = resolveDestinationPath(location.state);
  const requiresPasswordChange =
    pendingPasswordChange || Boolean(user?.mustChangePassword);

  useEffect(() => {
    let ignore = false;

    async function checkApiHealth(): Promise<void> {
      try {
        const health = await authApi.getHealth();
        if (!ignore) {
          setIsOnline(health.status === 'ok');
        }
      } catch {
        if (!ignore) {
          setIsOnline(false);
        }
      }
    }

    void checkApiHealth();

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (demoAuthTimerRef.current !== null) {
        clearTimeout(demoAuthTimerRef.current);
      }
    };
  }, []);

  if (
    isAuthenticated &&
    !isLoading &&
    !requiresPasswordChange &&
    !isHandlingLogin
  ) {
    return <Navigate to={fromPath} replace />;
  }

  function hideBanners(): void {
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  function showError(msg: string): void {
    setSuccessMessage(null);
    setErrorMessage(msg);
  }

  function showSuccess(msg: string): void {
    setErrorMessage(null);
    setSuccessMessage(msg);
  }

  function handleFillDemoRole(presetId: string): void {
    setEmployeeId(presetId);
    setPassword(DEMO_PRESET_PASSWORD);
    hideBanners();
  }

  function handleForgotPassword(): void {
    showSuccess(
      'Password reset instructions can be issued by your Store Administrator (QTV).'
    );
  }

  async function handleSignIn(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    hideBanners();

    const trimmedIdentifier = employeeId.trim();
    const rawPassword = password.trim();

    if (!trimmedIdentifier) {
      showError('Please enter your Employee ID.');
      employeeIdInputRef.current?.focus();
      return;
    }

    if (!rawPassword || rawPassword.length < 6) {
      showError('Please enter a valid password (minimum 6 characters).');
      passwordInputRef.current?.focus();
      return;
    }

    // Real backend authentication when an email address is provided
    if (trimmedIdentifier.includes('@')) {
      setIsSubmitting(true);
      setIsHandlingLogin(true);

      try {
        const loggedInUser = await login(trimmedIdentifier, password);

        persistRememberedEmployeeId(trimmedIdentifier, rememberMe);
        setPassword('');

        if (loggedInUser.mustChangePassword) {
          setPasswordError(null);
          setPendingPasswordChange(true);
          setIsHandlingLogin(false);
          return;
        }

        const primaryRole =
          loggedInUser.roles?.[0]?.displayName ?? 'Nhân viên';
        showSuccess(
          `Authenticated as ${loggedInUser.fullName} (${primaryRole}) — Redirecting to workspace.`
        );
        setIsHandlingLogin(false);
        navigate(fromPath, { replace: true });
      } catch (error) {
        setIsHandlingLogin(false);
        showError(
          getApiErrorMessage(error, 'Đăng nhập thất bại, vui lòng thử lại')
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Demo RBAC Employee ID flow (SCR-00 preset accounts)
    if (demoAuthTimerRef.current !== null) {
      clearTimeout(demoAuthTimerRef.current);
    }

    const normalizedId = trimmedIdentifier.toUpperCase();
    setIsSubmitting(true);

    demoAuthTimerRef.current = setTimeout(() => {
      demoAuthTimerRef.current = null;
      const account = EMPLOYEE_DIRECTORY[normalizedId];
      setIsSubmitting(false);

      if (!account) {
        showError(
          'Authentication failed. Employee ID not recognized (try admin@cafepos.vn, NV-0042, or NV-0058).'
        );
        return;
      }

      persistRememberedEmployeeId(account.id, rememberMe);
      setPassword('');
      showSuccess(
        `Authenticated as ${account.name} (${account.role}) — Redirecting to ${account.destination}.`
      );
    }, 450);
  }

  async function handleChangePasswordSubmit(
    values: ChangePasswordFormValues
  ): Promise<void> {
    setPasswordError(null);
    setIsUpdatingPassword(true);

    try {
      const response = await authApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setSession(response.accessToken, response.user);
      setPendingPasswordChange(false);
      navigate(fromPath, { replace: true });
    } catch (error) {
      setPasswordError(
        getApiErrorMessage(error, 'Không thể đổi mật khẩu, vui lòng thử lại')
      );
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  async function handleModalLogout(resetForm: () => void): Promise<void> {
    setIsModalLoggingOut(true);
    try {
      await logout();
    } catch {
      // Failed logout API must not trap the user inside the forced password modal
    } finally {
      setPendingPasswordChange(false);
      setPasswordError(null);
      resetForm();
      setIsModalLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-surface-bg text-on-surface font-body antialiased selection:bg-primary-90 selection:text-on-surface">
      {/* LEFT BRANDING PANEL (45% Desktop · Cinematic Café Photography + Glassmorphism) */}
      <LoginBrandingPanel isOnline={isOnline} />

      {/* RIGHT LOGIN PANEL (55% Desktop · Generous Whitespace + Soft Shadow Card) */}
      <main className="w-full lg:w-[55%] bg-surface-bg p-section flex-1 flex items-center justify-center">
        <div className="w-full max-w-md bg-surface border border-border-default rounded-lg p-section shadow-md flex flex-col gap-gutter-lg">
          {/* Card Header */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h1
                data-design-text-token="page-heading"
                className="font-page text-page-heading text-on-surface tracking-tight whitespace-nowrap m-0"
              >
                Welcome Back
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-primary-95 text-primary font-label text-label-sm whitespace-nowrap shrink-0">
                SCR-00
              </span>
            </div>
            <p
              data-design-text-token="body-md"
              className="font-body text-body-md text-secondary-text m-0"
            >
              Sign in to access your workspace.
            </p>
          </div>

          {/* Quick Role Presets for RBAC Testing */}
          <div className="flex flex-col gap-1.5">
            <span className="font-caption text-label-sm text-secondary-text">
              Demo RBAC Accounts:
            </span>
            <div className="grid grid-cols-3 gap-gutter-xs">
              {DEMO_ROLE_PRESETS.map((preset) => (
                <button
                  key={preset.employeeId}
                  type="button"
                  onClick={() => handleFillDemoRole(preset.employeeId)}
                  className="py-2 px-2 rounded-md bg-secondary-surface border border-border-default text-on-surface font-label text-label-sm hover:bg-soft-beige transition-colors duration-state-change cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Login Form */}
          <form
            id="login-form"
            noValidate
            onSubmit={handleSignIn}
            className="flex flex-col gap-gutter-md"
          >
            {/* Employee ID */}
            <label htmlFor="employee-id" className="flex flex-col gap-1.5">
              <span
                data-design-text-token="label-lg"
                className="font-label text-caption text-on-surface"
              >
                Employee ID
              </span>
              <div className="relative">
                <IdCardIcon
                  className="w-4 h-4 text-secondary-text absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={employeeIdInputRef}
                  id="employee-id"
                  name="employeeId"
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. NV-0042"
                  value={employeeId}
                  onChange={(event) => setEmployeeId(event.target.value)}
                  className="w-full rounded-md bg-surface-bg border border-border-default pl-10 pr-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-muted-text outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </label>

            {/* Password with Show/Hide */}
            <label
              htmlFor="employee-password"
              className="flex flex-col gap-1.5"
            >
              <span
                data-design-text-token="label-lg"
                className="font-label text-caption text-on-surface"
              >
                Password
              </span>
              <div className="relative">
                <LockIcon
                  className="w-4 h-4 text-secondary-text absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={passwordInputRef}
                  id="employee-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-md bg-surface-bg border border-border-default pl-10 pr-10 py-2.5 font-body text-body-md text-on-surface placeholder:text-muted-text outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <button
                  type="button"
                  id="toggle-pw-btn"
                  aria-label="Show or hide password"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-secondary-text hover:text-on-surface cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOffIcon className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <EyeIcon className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </label>

            {/* Remember Me & Forgot Password */}
            <div className="flex items-center justify-between gap-gutter-sm">
              <label
                htmlFor="remember-me"
                className="inline-flex items-center gap-2 cursor-pointer"
              >
                <input
                  id="remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  className="h-4 w-4 rounded-sm border-border-default accent-primary text-primary focus:ring-primary cursor-pointer"
                />
                <span
                  data-design-text-token="caption"
                  className="font-caption text-caption text-on-surface"
                >
                  Remember Me
                </span>
              </label>
              <button
                type="button"
                onClick={handleForgotPassword}
                className="font-label text-caption text-primary hover:underline cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>

            {/* Inline Error Message */}
            {errorMessage && (
              <div
                id="auth-error-banner"
                role="alert"
                className="flex items-start gap-2 p-gutter-sm rounded-md bg-primary-95 border border-border-default text-on-surface font-caption text-caption"
              >
                <AlertCircleIcon
                  className="w-4 h-4 text-primary shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span id="auth-error-message">{errorMessage}</span>
              </div>
            )}

            {/* Inline Success / RBAC Redirect Message */}
            {successMessage && (
              <div
                id="auth-success-banner"
                role="status"
                className="flex items-start gap-2 p-gutter-sm rounded-md bg-secondary-surface border border-border-default text-on-surface font-caption text-caption"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full bg-success shrink-0 mt-1"
                  aria-hidden="true"
                />
                <span id="auth-success-message">{successMessage}</span>
              </div>
            )}

            {/* Sign In Primary Button */}
            <button
              id="btn-sign-in"
              type="submit"
              disabled={isSubmitting}
              data-component-id="button-primary"
              data-component-type="button"
              data-component-variant="primary"
              className={
                isSubmitting
                  ? 'w-full py-3 px-gutter-lg rounded-[8px] bg-surface-bg text-secondary-text border border-border-default font-label text-label-lg cursor-not-allowed inline-flex items-center justify-center gap-2 transition-colors duration-state-change'
                  : 'w-full py-3 px-gutter-lg rounded-[8px] bg-primary text-on-primary font-label text-label-lg hover:bg-sidebar-active shadow-sm transition-colors duration-state-change inline-flex items-center justify-center gap-2 cursor-pointer'
              }
            >
              <LogInIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span id="btn-signin-label">
                {isSubmitting ? 'Signing in...' : 'Sign In'}
              </span>
            </button>
          </form>

          {/* Authorized Employees Only Security Message */}
          <div className="pt-gutter-md border-t border-border-default flex items-center justify-center gap-2 text-secondary-text">
            <ShieldCheckIcon
              className="w-4 h-4 text-primary shrink-0"
              aria-hidden="true"
            />
            <span
              data-design-text-token="caption"
              className="font-caption text-caption text-secondary-text"
            >
              Authorized Employees Only · Session Encrypted
            </span>
          </div>
        </div>
      </main>

      <FirstLoginPasswordModal
        open={requiresPasswordChange}
        passwordError={passwordError}
        isUpdatingPassword={isUpdatingPassword}
        isLoggingOut={isModalLoggingOut}
        onSubmit={handleChangePasswordSubmit}
        onLogout={handleModalLogout}
      />
    </div>
  );
}
