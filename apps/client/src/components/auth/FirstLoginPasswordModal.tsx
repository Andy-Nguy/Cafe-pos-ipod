import { Alert, Button, Form, Input, Modal } from 'antd';

export interface ChangePasswordFormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface ChangePasswordFormBodyProps {
  passwordError: string | null;
  isUpdatingPassword: boolean;
  isLoggingOut: boolean;
  onSubmit: (values: ChangePasswordFormValues) => Promise<void>;
  onLogout: (resetForm: () => void) => Promise<void>;
}

function ChangePasswordFormBody({
  passwordError,
  isUpdatingPassword,
  isLoggingOut,
  onSubmit,
  onLogout,
}: ChangePasswordFormBodyProps) {
  const [changePasswordForm] = Form.useForm<ChangePasswordFormValues>();

  return (
    <>
      <p className="mb-4 text-body-md text-secondary-text">
        Tài khoản của bạn yêu cầu đổi mật khẩu trước khi tiếp tục sử dụng hệ
        thống.
      </p>

      {passwordError && (
        <div className="mb-4">
          <Alert type="error" showIcon title={passwordError} />
        </div>
      )}

      <Form
        form={changePasswordForm}
        layout="vertical"
        requiredMark={false}
        onFinish={onSubmit}
      >
        <Form.Item
          label="Mật khẩu hiện tại"
          name="currentPassword"
          rules={[
            { required: true, message: 'Vui lòng nhập mật khẩu hiện tại' },
          ]}
        >
          <Input.Password placeholder="Nhập mật khẩu hiện tại" />
        </Form.Item>

        <Form.Item
          label="Mật khẩu mới"
          name="newPassword"
          rules={[
            { required: true, message: 'Vui lòng nhập mật khẩu mới' },
            { min: 8, message: 'Mật khẩu mới phải có ít nhất 8 ký tự' },
            { max: 128, message: 'Mật khẩu mới không vượt quá 128 ký tự' },
          ]}
        >
          <Input.Password placeholder="Tối thiểu 8 ký tự" />
        </Form.Item>

        <Form.Item
          label="Xác nhận mật khẩu mới"
          name="confirmPassword"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: 'Vui lòng xác nhận mật khẩu mới' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('newPassword') === value) {
                  return Promise.resolve();
                }
                return Promise.reject(
                  new Error('Mật khẩu xác nhận không khớp')
                );
              },
            }),
          ]}
        >
          <Input.Password placeholder="Nhập lại mật khẩu mới" />
        </Form.Item>

        <Form.Item className="mb-0 mt-5">
          <div className="flex flex-col gap-2.5">
            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={isUpdatingPassword}
              disabled={isLoggingOut}
              className="!rounded-[8px] !bg-primary !font-semibold hover:!bg-sidebar-active"
            >
              Cập nhật mật khẩu
            </Button>
            <Button
              type="default"
              block
              size="large"
              loading={isLoggingOut}
              disabled={isUpdatingPassword}
              onClick={() => {
                void onLogout(() => changePasswordForm.resetFields());
              }}
              className="!rounded-[8px] !border-border-default !text-secondary-text hover:!border-primary hover:!text-primary"
            >
              Đăng xuất
            </Button>
          </div>
        </Form.Item>
      </Form>
    </>
  );
}

export interface FirstLoginPasswordModalProps {
  open: boolean;
  passwordError: string | null;
  isUpdatingPassword: boolean;
  isLoggingOut: boolean;
  onSubmit: (values: ChangePasswordFormValues) => Promise<void>;
  onLogout: (resetForm: () => void) => Promise<void>;
}

/**
 * Blocking modal enforcing first-login password rotation when user.mustChangePassword is true.
 */
export function FirstLoginPasswordModal({
  open,
  passwordError,
  isUpdatingPassword,
  isLoggingOut,
  onSubmit,
  onLogout,
}: FirstLoginPasswordModalProps) {
  return (
    <Modal
      open={open}
      title="Đổi mật khẩu lần đầu"
      closable={false}
      mask={{ closable: false }}
      keyboard={false}
      footer={null}
      destroyOnHidden
    >
      <ChangePasswordFormBody
        passwordError={passwordError}
        isUpdatingPassword={isUpdatingPassword}
        isLoggingOut={isLoggingOut}
        onSubmit={onSubmit}
        onLogout={onLogout}
      />
    </Modal>
  );
}
