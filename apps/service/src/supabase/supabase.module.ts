import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_ADMIN_CLIENT = 'SUPABASE_ADMIN_CLIENT';
export const SUPABASE_AUTH_CLIENT = 'SUPABASE_AUTH_CLIENT';

@Global()
@Module({
  providers: [
    {
      // Admin client: dùng service_role key để tạo/sửa/khóa tài khoản trên auth.users
      provide: SUPABASE_ADMIN_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): SupabaseClient =>
        createClient(
          config.getOrThrow<string>('SUPABASE_URL'),
          config.getOrThrow<string>('SUPABASE_SERVICE_KEY'),
          {
            auth: {
              autoRefreshToken: false,
              persistSession: false,
            },
          }
        ),
    },
    {
      // Auth client: dùng anon key chỉ để verify email/password khi user login (không ghi đè session)
      provide: SUPABASE_AUTH_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): SupabaseClient =>
        createClient(
          config.getOrThrow<string>('SUPABASE_URL'),
          config.getOrThrow<string>('SUPABASE_ANON_KEY'),
          {
            auth: {
              autoRefreshToken: false,
              persistSession: false,
            },
          }
        ),
    },
  ],
  exports: [SUPABASE_ADMIN_CLIENT, SUPABASE_AUTH_CLIENT],
})
export class SupabaseModule {}
