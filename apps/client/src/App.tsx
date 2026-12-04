import { useEffect, useState } from 'react';
import { Badge, Card, Space, Tag, Typography } from 'antd';
import { RoleCodeEnum } from '@ipos/shared';

interface HealthResponse {
  status: string;
  timestamp: string;
  services: {
    postgres: string;
    supabaseAuth: string;
  };
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: HealthResponse) => setHealth(data))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <Card className="w-full max-w-lg shadow-sm">
        <Space direction="vertical" size="middle" className="w-full">
          <div>
            <Typography.Title level={3} style={{ margin: 0 }}>
              Cafe POS — Foundation Ready
            </Typography.Title>
            <Typography.Text type="secondary">
              Nx Monorepo · NestJS · Supabase · React + Ant Design + TailwindCSS
            </Typography.Text>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="font-medium text-slate-700 mb-2">
              Trạng thái kết nối Backend & Supabase
            </div>
            {health ? (
              <Space direction="vertical" size="small">
                <div>
                  API:{' '}
                  <Badge
                    status={health.status === 'ok' ? 'success' : 'warning'}
                    text={health.status.toUpperCase()}
                  />
                </div>
                <div>
                  PostgreSQL:{' '}
                  <Tag color={health.services.postgres === 'up' ? 'green' : 'red'}>
                    {health.services.postgres}
                  </Tag>
                </div>
                <div>
                  Supabase Auth:{' '}
                  <Tag color={health.services.supabaseAuth === 'up' ? 'green' : 'red'}>
                    {health.services.supabaseAuth}
                  </Tag>
                </div>
              </Space>
            ) : (
              <Typography.Text type="secondary">
                {error
                  ? `Chưa kết nối được API (${error}) — Hãy kiểm tra .env và chạy npm run dev:api`
                  : 'Đang kiểm tra kết nối...'}
              </Typography.Text>
            )}
          </div>

          <Typography.Text type="secondary" className="text-xs">
            Shared library active · Default system roles:{' '}
            {Object.values(RoleCodeEnum).join(', ')}
          </Typography.Text>
        </Space>
      </Card>
    </div>
  );
}

export default App;
