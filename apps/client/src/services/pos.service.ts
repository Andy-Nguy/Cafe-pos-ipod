import type {
  ICashPaymentDto,
  ICloseShiftDto,
  ICreateOrderDto,
  IOpenShiftDto,
  IOrderDetail,
  IPaginatedResponse,
  IPaymentCompletionResult,
  IPosMenuResponse,
  IQrConfirmDto,
  IQrInitiateResponse,
  IShiftInfo,
  OrderStatusEnum,
} from '@ipos/shared';
import { apiClient } from './api.service';

export interface IQueryOrdersParams {
  status?: OrderStatusEnum;
  page?: number;
  limit?: number;
}

export const posApi = {
  async getMenu(): Promise<IPosMenuResponse> {
    const { data } = await apiClient.get<IPosMenuResponse>('/pos/menu');
    return data;
  },

  async getCurrentShift(): Promise<IShiftInfo | null> {
    const { data } = await apiClient.get<IShiftInfo | null>('/shifts/current');
    return data ?? null;
  },

  async openShift(dto: IOpenShiftDto): Promise<IShiftInfo> {
    const { data } = await apiClient.post<IShiftInfo>('/shifts/open', dto);
    return data;
  },

  async closeShift(shiftId: number, dto: ICloseShiftDto): Promise<IShiftInfo> {
    const { data } = await apiClient.post<IShiftInfo>(
      `/shifts/${shiftId}/close`,
      dto
    );
    return data;
  },

  async listOrders(
    params?: IQueryOrdersParams
  ): Promise<IPaginatedResponse<IOrderDetail>> {
    const { data } = await apiClient.get<IPaginatedResponse<IOrderDetail>>(
      '/orders',
      { params }
    );
    return data;
  },

  async getOrder(orderId: number): Promise<IOrderDetail> {
    const { data } = await apiClient.get<IOrderDetail>(`/orders/${orderId}`);
    return data;
  },

  async createOrder(dto: ICreateOrderDto): Promise<IOrderDetail> {
    const { data } = await apiClient.post<IOrderDetail>('/orders', dto);
    return data;
  },

  async updateOrder(
    orderId: number,
    dto: ICreateOrderDto
  ): Promise<IOrderDetail> {
    const { data } = await apiClient.patch<IOrderDetail>(
      `/orders/${orderId}`,
      dto
    );
    return data;
  },

  async cancelOrder(orderId: number): Promise<IOrderDetail> {
    const { data } = await apiClient.patch<IOrderDetail>(
      `/orders/${orderId}/cancel`,
      {}
    );
    return data;
  },

  async payByCash(
    orderId: number,
    dto: ICashPaymentDto
  ): Promise<IPaymentCompletionResult> {
    const { data } = await apiClient.post<IPaymentCompletionResult>(
      `/orders/${orderId}/payments/cash`,
      dto
    );
    return data;
  },

  async initiateQrPayment(orderId: number): Promise<IQrInitiateResponse> {
    const { data } = await apiClient.post<IQrInitiateResponse>(
      `/orders/${orderId}/payments/qr/initiate`,
      {}
    );
    return data;
  },

  async confirmQrPayment(
    orderId: number,
    dto: IQrConfirmDto
  ): Promise<IPaymentCompletionResult> {
    const { data } = await apiClient.post<IPaymentCompletionResult>(
      `/orders/${orderId}/payments/qr/confirm`,
      dto
    );
    return data;
  },
};
