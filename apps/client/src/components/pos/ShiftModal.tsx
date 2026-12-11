import { useState } from 'react';
import { Alert, Button, Form, Input, InputNumber, Modal } from 'antd';
import { getApiErrorMessage } from '../../services/api.service';

export interface ShiftModalProps {
  open: boolean;
  mode: 'open' | 'close';
  onClose: () => void;
  onSubmit: (cashAmount: number, note: string | null) => Promise<void>;
}

interface ShiftFormValues {
  cashAmount: number;
  note?: string;
}

function ShiftModalBody({
  mode,
  onClose,
  onSubmit,
}: Omit<ShiftModalProps, 'open'>) {
  const [form] = Form.useForm<ShiftFormValues>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isOpening = mode === 'open';

  async function handleFinish(values: ShiftFormValues): Promise<void> {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await onSubmit(values.cashAmount ?? 0, values.note?.trim() || null);
      onClose();
    } catch (error) {
      setErrorMsg(
        getApiErrorMessage(
          error,
          isOpening ? 'Không thể mở ca làm việc' : 'Không thể đóng ca làm việc'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{ cashAmount: isOpening ? 1000000 : 0 }}
      requiredMark={false}
      onFinish={handleFinish}
    >
      {errorMsg && (
        <div className="mb-3">
          <Alert type="error" showIcon title={errorMsg} />
        </div>
      )}

      <Form.Item
        label={
          isOpening
            ? 'Tiền mặt đầu ca trong két (VNĐ)'
            : 'Tiền mặt kiểm kê cuối ca (VNĐ)'
        }
        name="cashAmount"
        rules={[
          { required: true, message: 'Vui lòng nhập số tiền mặt' },
          { type: 'number', min: 0, message: 'Số tiền không được âm' },
        ]}
      >
        <InputNumber<number>
          min={0}
          step={50000}
          className="!w-full"
          formatter={(val) =>
            val !== undefined && val !== null
              ? `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
              : ''
          }
          parser={(val) => Number((val ?? '').replace(/\./g, '')) || 0}
        />
      </Form.Item>

      <Form.Item label="Ghi chú ca" name="note">
        <Input.TextArea
          rows={2}
          maxLength={500}
          placeholder={
            isOpening
              ? 'Ví dụ: Ca chiều quầy 01'
              : 'Ví dụ: Bàn giao đủ tiền két cuối ca'
          }
        />
      </Form.Item>

      <div className="flex justify-end gap-2 pt-2">
        <Button onClick={onClose} disabled={isSubmitting}>
          Hủy
        </Button>
        <Button
          type="primary"
          htmlType="submit"
          loading={isSubmitting}
          className="!bg-primary hover:!bg-sidebar-active"
        >
          {isOpening ? 'Mở ca bán hàng' : 'Xác nhận đóng ca'}
        </Button>
      </div>
    </Form>
  );
}

/**
 * Modal for opening or closing the active POS shift (UC-05 Precondition & E5).
 */
export function ShiftModal({
  open,
  mode,
  onClose,
  onSubmit,
}: ShiftModalProps) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={mode === 'open' ? 'Mở ca làm việc' : 'Đóng ca làm việc'}
      footer={null}
      destroyOnHidden
    >
      <ShiftModalBody mode={mode} onClose={onClose} onSubmit={onSubmit} />
    </Modal>
  );
}
