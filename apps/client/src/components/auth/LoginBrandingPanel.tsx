import { CoffeeIcon } from '../common/LucideIcons';

const DEFAULT_HERO_IMAGE_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrDCzT28QAtnvXncc9EK2PTjyoSj2ViNLdWSIhS9uJvWtSBneyupX_4aab8ybBXVXELZSMFbP8u5yEpI0jjYUbbcaUAjey4PiP0h5Mu6BwY0f5dGwg636jqbNKDef1GCxBGlWnsXgcu27e1wcH0y34UBliyL5cRdGWuCL7Eb4lswVafdkQUBcEpAJm7xRIWGUy5K_QWRzzemVnmOWvN_U8yREAiYwCWh7NdyILWD96pim1j0GBc';

export interface LoginBrandingPanelProps {
  isOnline?: boolean;
  branchLabel?: string;
  version?: string;
  heroImageUrl?: string;
}

/**
 * Left 45% branding panel for the SCR-00 split-screen login experience.
 * Displays warm café photography with a dark-brown gradient overlay, NOVA POS emblem,
 * live status pill, editorial tagline, and bottom glassmorphic branch/version bar.
 */
export function LoginBrandingPanel({
  isOnline = true,
  branchLabel = 'Quầy 01 · Chi nhánh Lê Lợi',
  version = 'NOVA POS v2.4.0',
  heroImageUrl = DEFAULT_HERO_IMAGE_URL,
}: LoginBrandingPanelProps) {
  return (
    <aside className="relative w-full lg:w-[45%] bg-dark-brown text-on-dark-brown p-section flex flex-col justify-between gap-gutter-xl overflow-hidden border-b lg:border-b-0 lg:border-r border-sidebar-active">
      {/* Cinematic Background Photography & Warm Coffee-Brown Gradient */}
      <img
        src={heroImageUrl}
        alt="NOVA POS Warm Café Counter"
        className="block absolute inset-0 w-full h-full object-cover object-center scale-105"
      />
      <div
        className="block absolute inset-0 bg-gradient-to-b from-dark-brown/90 via-dark-brown/65 to-dark-brown/95"
        aria-hidden="true"
      />

      {/* Top Brand Mark & Editorial Tagline */}
      <div className="relative z-10 flex flex-col gap-gutter-xl">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <div className="w-12 h-12 rounded-lg bg-primary/90 backdrop-blur-sm border border-soft-beige/20 flex items-center justify-center shadow-md shrink-0">
              <span className="font-page text-page-heading text-on-primary">
                N
              </span>
            </div>
            <div className="flex flex-col">
              <span
                data-design-text-token="section-heading"
                className="font-section text-section-heading text-on-dark-brown tracking-wide"
              >
                NOVA POS
              </span>
              <span
                data-design-text-token="caption"
                className="font-caption text-caption text-soft-beige"
              >
                Point of Sale &amp; Café Management
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-dark-brown/60 backdrop-blur-md border border-soft-beige/20 font-label text-label-sm text-soft-beige">
            <span
              className={
                isOnline
                  ? 'w-2 h-2 rounded-full bg-success shrink-0'
                  : 'w-2 h-2 rounded-full bg-danger shrink-0'
              }
              aria-hidden="true"
            />
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </span>
        </div>

        <div className="flex flex-col gap-gutter-sm pt-gutter-xl max-w-md">
          <p
            data-design-text-token="page-heading"
            className="font-page text-page-heading text-on-dark-brown tracking-tight text-balance"
          >
            Manage your café. Simplify your day.
          </p>
          <p
            data-design-text-token="body-md"
            className="font-body text-body-md text-soft-beige leading-relaxed"
          >
            Unified ordering, barista workflow, and shift settlement crafted for
            specialty coffee counters.
          </p>
        </div>
      </div>

      {/* Bottom Glassmorphic Status Bar & Software Version */}
      <div className="relative z-10 pt-gutter-md">
        <div className="px-gutter-md py-gutter-sm rounded-lg bg-dark-brown/70 backdrop-blur-md border border-soft-beige/20 flex items-center justify-between gap-gutter-md shadow-sm">
          <div className="flex items-center gap-gutter-sm">
            <CoffeeIcon
              className="w-4 h-4 text-soft-beige shrink-0"
              aria-hidden="true"
            />
            <span
              data-design-text-token="caption"
              className="font-caption text-caption text-soft-beige"
            >
              {branchLabel}
            </span>
          </div>
          <span
            data-design-text-token="label-sm"
            className="font-label text-label-sm text-soft-beige tabular-nums"
          >
            {version}
          </span>
        </div>
      </div>
    </aside>
  );
}
