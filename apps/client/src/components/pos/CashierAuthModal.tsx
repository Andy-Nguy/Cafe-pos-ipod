import { useState, type FormEvent } from 'react';
import type { IUserProfile } from '@ipos/shared';
import { Modal } from 'antd';
import { useAuth } from '../../contexts/AuthContext';
import { getApiErrorMessage } from '../../services/api.service';
import {
  AlertCircleIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  UserCheckIcon,
  XIcon,
} from '../common/LucideIcons';

const REMEMBERED_EMAIL_KEY = 'nova_pos_employee_id';

export type CashierAuthModalMode = 'lock' | 'switch';

export interface CashierAuthModalProps {
  open: boolean;
  mode: CashierAuthModalMode;
  subtitle?: string;
  currentEmail?: string;
  onClose: () => void;
  onAuthenticated: (user: IUserProfile) => void;
}

interface CashierAuthFormBodyProps {
  mode: CashierAuthModalMode;
  subtitle?: string;
  currentEmail?: string;
  onClose: () => void;
  onAuthenticated: (user: IUserProfile) => void;
}

function readRememberedEmail(): string {
  try {
    return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

function persistRememberedEmail(email: string, remember: boolean): void {
  try {
    if (remember && email.trim()) {
      window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
    } else {
      window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function CashierAuthFormBody({
  mode,
  subtitle,
  currentEmail,
  onClose,
  onAuthenticated,
}: CashierAuthFormBodyProps) {
  const { login } = useAuth();
  const initialEmail =
    mode === 'lock'
      ? currentEmail ?? readRememberedEmail()
      : readRememberedEmail() || currentEmail || '';

  const [email, setEmail] = useState<string>(initialEmail);
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberEmail, setRememberEmail] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isLockedMode = mode === 'lock';
  const title = isLockedMode
    ? 'Session Locked — Re-authenticate'
    : 'Switch Cashier Account';
  const resolvedSubtitle =
    subtitle ||
    (isLockedMode
      ? 'Xác thực lại tài khoản thu ngân để mở khóa quầy thanh toán'
      : 'Đăng nhập tài khoản thu ngân hoặc quản lý cho ca hiện tại');

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ Email nhân viên và Mật khẩu.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const authenticatedUser = await login(trimmedEmail, password);
      persistRememberedEmail(trimmedEmail, rememberEmail);
      onAuthenticated(authenticatedUser);
    } catch (error) {
      setErrorMsg(
        getApiErrorMessage(
          error,
          'Thông tin đăng nhập không chính xác hoặc tài khoản đã bị khóa.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="bg-surface rounded-md overflow-hidden border border-border-default">
      <div className="p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-border-default">
          <div className="flex items-start gap-gutter-sm">
            <div className="w-9 h-9 rounded-[8px] bg-primary-95 text-primary flex items-center justify-center shrink-0 mt-0.5">
              {isLockedMode ? (
                <LockIcon className="w-4 h-4" aria-hidden="true" />
              ) : (
                <UserCheckIcon className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 className="m-0 font-section text-section-heading text-on-surface">
                {title}
              </h2>
              <p className="m-0 font-caption text-caption text-secondary-text">
                {resolvedSubtitle}
              </p>
            </div>
          </div>
          {!isLockedMode && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ xác thực"
              className="p-1.5 rounded-[8px] bg-surface-bg border border-border-default text-on-surface hover:bg-secondary-surface transition-colors cursor-pointer"
            >
              <XIcon className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-gutter-sm" noValidate>
          <label className="flex flex-col gap-1">
            <span className="font-label text-caption text-on-surface">
              Email nhân viên
            </span>
            <input
              id="cashier-auth-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setErrorMsg(null);
              }}
              placeholder="VD: cashier@cafepos.vn"
              className="w-full rounded-[8px] bg-surface-bg border border-border-default px-3 py-2 font-body text-caption text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-caption text-on-surface">
              Mật khẩu
            </span>
            <div className="relative">
              <input
                id="cashier-auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Nhập mật khẩu tài khoản POS"
                className="w-full rounded-[8px] bg-surface-bg border border-border-default px-3 py-2 pr-10 font-body text-caption text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label="Hiện hoặc ẩn mật khẩu"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-secondary-text hover:text-on-surface cursor-pointer"
              >
                {showPassword ? (
                  <EyeOffIcon className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <EyeIcon className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </label>

          <label className="inline-flex items-center gap-2 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberEmail}
              onChange={(event) => setRememberEmail(event.target.checked)}
              className="rounded border-border-default text-primary focus:ring-primary"
            />
            <span className="font-caption text-caption text-on-surface">
              Ghi nhớ Email nhân viên
            </span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 p-gutter-sm rounded-[8px] bg-primary-95 border border-danger/40 text-on-surface font-caption text-caption"
            >
              <AlertCircleIcon
                className="w-4 h-4 text-danger shrink-0"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center gap-gutter-sm pt-gutter-sm border-t border-border-default">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-2.5 px-gutter-md rounded-[8px] bg-primary text-on-primary font-label text-caption hover:bg-sidebar-active disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-state-change cursor-pointer"
            >
              {isSubmitting
                ? 'Đang xác thực...'
                : isLockedMode
                  ? 'Unlock POS'
                  : 'Login & Switch Cashier'}
            </button>
            {!isLockedMode && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="py-2.5 px-gutter-md rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-caption hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Real Backend authentication modal for locking/re-authenticating or switching
 * active POS cashiers during checkout (SCR-04).
 */
export function CashierAuthModal({
  open,
  mode,
  subtitle,
  currentEmail,
  onClose,
  onAuthenticated,
}: CashierAuthModalProps) {
  const isLockedMode = mode === 'lock';

  return (
    <Modal
      open={open}
      onCancel={isLockedMode ? undefined : onClose}
      mask={{ closable: !isLockedMode }}
      keyboard={!isLockedMode}
      footer={null}
      closable={false}
      width={460}
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      {open && (
        <CashierAuthFormBody
          key={`${mode}-${currentEmail ?? ''}`}
          mode={mode}
          subtitle={subtitle}
          currentEmail={currentEmail}
          onClose={onClose}
          onAuthenticated={onAuthenticated}
        />
      )}
    </Modal>
  );
}
