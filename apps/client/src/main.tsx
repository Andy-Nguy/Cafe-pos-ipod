import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App as AntdApp, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider
      locale={viVN}
      theme={{
        token: {
          colorPrimary: '#8B5E3C',
          colorInfo: '#4F7B9B',
          colorSuccess: '#3D8B68',
          colorWarning: '#9B6E29',
          colorError: '#D9534F',
          colorBgLayout: '#F7F5F0',
          colorBgContainer: '#FFFFFF',
          colorBorder: '#E8DFD4',
          colorText: '#29251F',
          colorTextSecondary: '#5C5248',
          fontFamily:
            '"Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          borderRadius: 8,
        },
      }}
    >
      <AntdApp>
        <App />
      </AntdApp>
    </ConfigProvider>
  </StrictMode>
);
